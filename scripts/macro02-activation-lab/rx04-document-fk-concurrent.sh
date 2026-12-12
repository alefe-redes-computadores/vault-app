#!/usr/bin/env bash
set -euo pipefail
out=artifacts/xxi/rx04-fk
mkdir -p "$out"
test "$(psql -X -At -c 'SELECT current_database()')" = vault_rx04_atomic_lab
test "$(psql -X -At -c "SELECT current_setting('vault.rx04_lab',true)")" = on
# Use the established two-session CAS laboratory pattern, confirm contender
# actually waited on a lock and received SQLSTATE 23503. No production calls.
race() {
 local label=$1 first=$2 second=$3
 cat > "$out/$label-a.sql" <<SQL
\set ON_ERROR_STOP on
BEGIN;
$first;
\echo FIRST_LOCK_HELD
SELECT pg_sleep(4);
COMMIT;
SQL
 cat > "$out/$label-b.sql" <<SQL
\set ON_ERROR_STOP on
\set VERBOSITY verbose
SET statement_timeout='15s';
$second;
SQL
 PGAPPNAME=rx04-first psql -X -f "$out/$label-a.sql" > "$out/$label-a.log" 2>&1 &
 local a=$!
 for _ in $(seq 1 100); do
  grep -q FIRST_LOCK_HELD "$out/$label-a.log" && break
  kill -0 "$a" || { cat "$out/$label-a.log";return 1; }
  sleep .05
 done
 grep -q FIRST_LOCK_HELD "$out/$label-a.log"
 PGAPPNAME=rx04-contender psql -X -f "$out/$label-b.sql" > "$out/$label-b.log" 2>&1 &
 local b=$! observed=0
 for _ in $(seq 1 50); do
  if test "$(psql -X -At -c "SELECT count(*) FROM pg_stat_activity WHERE application_name='rx04-contender' AND wait_event_type='Lock'")" = 1;then observed=1;break;fi
  kill -0 "$b" 2>/dev/null || break
  sleep .05
 done
 wait "$a"
 local result=0
 wait "$b" || result=$?
 test "$observed" = 1
 test "$result" -ne 0
 grep -q '23503' "$out/$label-b.log"
 echo "PASS $label: observed lock contention and FK rejection" | tee -a "$out/concurrent.log"
}
race link-first "INSERT INTO medicamentos VALUES(lab_id(60),lab_id(2),lab_id(1),lab_id(17))" "DELETE FROM documents WHERE id=lab_id(17)"
race delete-first "DELETE FROM documents WHERE id=lab_id(18)" "INSERT INTO medicamentos VALUES(lab_id(61),lab_id(2),lab_id(1),lab_id(18))"
# A standalone DELETE and an explicit COMMIT must fail even when the
# supply reference check is deferred. Do not rely on SET CONSTRAINTS tests.
set +e
psql -X -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -c "DELETE FROM documents WHERE id=lab_id(15)" > "$out/supply-autocommit.log" 2>&1
auto=$?
psql -X -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -c 'BEGIN' -c "DELETE FROM documents WHERE id=lab_id(15)" -c 'COMMIT' > "$out/supply-commit.log" 2>&1
explicit=$?
set -e
test "$auto" -ne 0 && test "$explicit" -ne 0
grep -q '23503' "$out/supply-autocommit.log"
grep -q '23503' "$out/supply-commit.log"
echo 'PASS deferred supply standalone and explicit commit reject linked deletion' | tee -a "$out/concurrent.log"
psql -X -v ON_ERROR_STOP=1 <<'SQL' | tee -a "$out/concurrent.log"
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM documents WHERE id=lab_id(15)) OR NOT EXISTS(SELECT 1 FROM fornecimento_documentos WHERE id=lab_id(52) AND document_id=lab_id(15)) THEN RAISE EXCEPTION 'RX04_SUPPLY_COMMIT_ROLLBACK';END IF;
 IF NOT EXISTS(SELECT 1 FROM documents WHERE id=lab_id(17)) OR NOT EXISTS(SELECT 1 FROM medicamentos WHERE id=lab_id(60) AND document_id=lab_id(17)) OR EXISTS(SELECT 1 FROM documents WHERE id=lab_id(18)) OR EXISTS(SELECT 1 FROM medicamentos WHERE id=lab_id(61)) THEN RAISE EXCEPTION 'RX04_CONCURRENT_POSTIMAGE';END IF;
 -- The supply chain removes its children later in this statement.
 -- The one deferred FK must permit the complete valid commit.
 DELETE FROM persons WHERE id=lab_id(1);
 IF EXISTS(SELECT 1 FROM documents WHERE person_id=lab_id(1)) OR EXISTS(SELECT 1 FROM medicamentos WHERE person_id=lab_id(1)) OR EXISTS(SELECT 1 FROM renovacoes WHERE person_id=lab_id(1)) OR EXISTS(SELECT 1 FROM exames WHERE person_id=lab_id(1)) OR EXISTS(SELECT 1 FROM consultas WHERE person_id=lab_id(1)) OR EXISTS(SELECT 1 FROM cirurgias WHERE person_id=lab_id(1)) OR EXISTS(SELECT 1 FROM fornecimento_documentos WHERE person_id=lab_id(1)) OR NOT EXISTS(SELECT 1 FROM documents WHERE id=lab_id(30)) THEN RAISE EXCEPTION 'RX04_PERSON_CASCADE_OR_ISOLATION';END IF;
END $$;
\echo RX04_DOCUMENT_FK_CONCURRENT_PG17_PASS
SQL
