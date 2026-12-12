#!/usr/bin/env bash
set -euo pipefail
out=artifacts/xxi/rx04-cas
test "$(psql -XAtc 'SELECT current_database()')" = vault_rx04_atomic_lab
test "$(psql -XAtc "SELECT current_setting('vault.rx04_lab',true)")" = on
# Exercise the exact private helper against the installed identity trigger.
{
 echo 'CREATE SCHEMA vault_macro02_private;'
 sed -n '/^CREATE OR REPLACE FUNCTION vault_macro02_private.rx04_lock_document/,/^END \$lock\$;/p' scripts/macro02-activation-lab/rx04-current-pointer-r5-candidate.sql
 echo 'REVOKE ALL ON FUNCTION vault_macro02_private.rx04_lock_document(uuid,uuid) FROM PUBLIC;'
} | psql -X -v ON_ERROR_STOP=1
psql -X -v ON_ERROR_STOP=1 > "$out/link.log" 2>&1 <<'SQL' &
BEGIN;
SET LOCAL statement_timeout='20s';
SELECT set_config('vault.rx04_account',public.lab_id(2)::text,true);
SELECT vault_macro02_private.rx04_lock_document(public.lab_id(70),public.lab_id(1));
INSERT INTO public.exames(id,user_id,person_id,document_id) VALUES(public.lab_id(996),public.lab_id(2),public.lab_id(1),public.lab_id(70));
\echo LINK_HELD
SELECT pg_sleep(5);
COMMIT;
SQL
a=$!
for _ in $(seq 1 80); do
 grep -q LINK_HELD "$out/link.log" && break
 kill -0 "$a"
 sleep .05
done
grep -q LINK_HELD "$out/link.log"
PGAPPNAME=rx04-identity psql -X -v ON_ERROR_STOP=1 -v VERBOSITY=verbose > "$out/identity.log" 2>&1 <<'SQL' &
SET statement_timeout='20s';
UPDATE public.documents SET type='changed' WHERE id=public.lab_id(70);
SQL
b=$!
observed=0
for _ in $(seq 1 90); do
 if test "$(psql -XAtc "SELECT count(*) FROM pg_stat_activity WHERE application_name='rx04-identity' AND wait_event_type='Lock'")" = 1; then observed=1; break; fi
 kill -0 "$b" 2>/dev/null || break
 sleep .05
done
wait "$a"
status=0
wait "$b" || status=$?
test "$observed" = 1
test "$status" -ne 0
grep -q '23503.*RX04_LINKED_IDENTITY' "$out/identity.log"
test "$(psql -XAtc "SELECT count(*) FROM public.exames e JOIN public.documents d ON e.document_id=d.id WHERE e.id=public.lab_id(996) AND d.type<>'changed'")" = 1
echo RX04_LINK_IDENTITY_CONCURRENT_PASS
