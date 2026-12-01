#!/usr/bin/env bash
set -euo pipefail
out=/tmp/cas-evidence
auth="SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);"
# Capture one immutable observed revision before both contenders begin.
head=$(psql -X -At -v ON_ERROR_STOP=1 -c "$auth SELECT public.vault_hc_canonical_snapshot('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000005')->'head';" | tail -1)
test "$(echo "$head" | jq -r .revision)" = 5
cat > /tmp/cas-a.sql <<SQL
\\set ON_ERROR_STOP on
$auth
BEGIN;
SELECT public.vault_hc_canonical_write(public.lab_q(11,'update','$head'::jsonb,public.lab_row(74)));
\\echo FIRST_CAS_LOCK_HELD
SELECT pg_sleep(4);
COMMIT;
SQL
cat > /tmp/cas-b.sql <<SQL
\\set ON_ERROR_STOP on
\\set VERBOSITY verbose
$auth
SELECT public.vault_hc_canonical_write(public.lab_q(12,'update','$head'::jsonb,public.lab_row(75)));
SQL
psql -X -f /tmp/cas-a.sql > "$out/concurrent-a.txt" 2>&1 &
a=$!
for _ in $(seq 1 100); do
  grep -q FIRST_CAS_LOCK_HELD "$out/concurrent-a.txt" && break
  kill -0 "$a" || { cat "$out/concurrent-a.txt"; exit 1; }
  sleep .1
done
grep -q FIRST_CAS_LOCK_HELD "$out/concurrent-a.txt"
set +e
psql -X -f /tmp/cas-b.sql > "$out/concurrent-b.txt" 2>&1
b=$?
set -e
wait "$a"
test "$b" -ne 0
grep -q '40001.*HC stale preimage' "$out/concurrent-b.txt"
psql -X -v ON_ERROR_STOP=1 -c "DO \$\$ BEGIN IF (SELECT valor_numerico FROM public.registros_saude WHERE id='00000000-0000-0000-0000-000000000005')<>74 OR (SELECT max(revision) FROM hc_review_lab.fact_versions)<>6 OR (SELECT count(*) FROM hc_review_lab.write_receipts)<>6 THEN RAISE EXCEPTION 'Concurrent CAS invariant failed';END IF;END \$\$;" | tee "$out/concurrent-verify.txt"
echo 'CAS concurrent PASS' | tee -a "$out/concurrent-verify.txt"
