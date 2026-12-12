#!/usr/bin/env bash
set -euo pipefail
out=artifacts/xxi/rx04-cas
mkdir -p "$out"
test "$(psql -X -At -c 'SELECT current_database()')" = vault_rx04_atomic_lab
test "$(psql -X -At -c "SELECT current_setting('vault.rx04_lab',true)")" = on
# Capture the exact same preimage in both sessions before the first update.
# The contender must block on the document lock, then refuse the stale image.
for actor in a b; do
 cat > "$out/$actor.sql" <<'SQL'
\set ON_ERROR_STOP on
\set VERBOSITY verbose
SET statement_timeout='20s';
SET ROLE rx04_cas_lab_actor;
SELECT set_config('vault.rx04_account',public.lab_id(2)::text,false),set_config('vault.rx04_person',public.lab_id(1)::text,false);
BEGIN;
SELECT to_jsonb(d)::text AS before FROM public.documents d WHERE id=public.lab_id(71) \gset
\echo PREIMAGE_CAPTURED
SQL
done
cat >> "$out/a.sql" <<'SQL'
SELECT pg_sleep(3);
SELECT rx04_cas_lab.update_document(:'before'::jsonb,:'before'::jsonb||'{"title":"Winner","updated_at":"2026-12-02T00:00:00Z"}');
\echo FIRST_LOCK_HELD
SELECT pg_sleep(5);
COMMIT;
SQL
cat >> "$out/b.sql" <<'SQL'
SELECT pg_sleep(5);
SELECT rx04_cas_lab.update_document(:'before'::jsonb,:'before'::jsonb||'{"title":"Loser","updated_at":"2026-12-03T00:00:00Z"}');
COMMIT;
SQL
PGAPPNAME=rx04-cas-a psql -X -f "$out/a.sql" > "$out/a.log" 2>&1 &
a=$!
trap 'kill "$a" "$b" 2>/dev/null || true' EXIT
for _ in $(seq 1 100); do
 grep -q PREIMAGE_CAPTURED "$out/a.log" && break
 kill -0 "$a"
 sleep .05
done
grep -q PREIMAGE_CAPTURED "$out/a.log"
PGAPPNAME=rx04-cas-b psql -X -f "$out/b.sql" > "$out/b.log" 2>&1 &
b=$!
for _ in $(seq 1 40); do
 grep -q PREIMAGE_CAPTURED "$out/b.log" && break
 kill -0 "$b"
 sleep .05
done
grep -q PREIMAGE_CAPTURED "$out/b.log"
observed=0
for _ in $(seq 1 180); do
 if test "$(psql -X -At -c "SELECT count(*) FROM pg_stat_activity WHERE application_name='rx04-cas-b' AND wait_event_type='Lock'")" = 1;then observed=1;break;fi
 kill -0 "$b" 2>/dev/null || break
 sleep .05
done
wait "$a"
result=0
wait "$b" || result=$?
test "$observed" = 1
test "$result" -ne 0
grep -q '40001.*RX04_CAS_STALE_PREIMAGE' "$out/b.log"
test "$(psql -X -At -c 'SELECT title FROM public.documents WHERE id=public.lab_id(71)')" = Winner
echo RX04_DOCUMENT_CAS_CONCURRENT_PG17_PASS | tee "$out/concurrent.log"
