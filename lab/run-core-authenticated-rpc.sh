#!/usr/bin/env bash
set -euo pipefail
# Runs only inside CI: disposable PostgreSQL 17.6, no network to production.
p=scripts/macro02-activation-lab
name="macro02-active-pg17-${GITHUB_RUN_ID:-$$}-${GITHUB_RUN_ATTEMPT:-1}"
out=$(mktemp -d)
image=postgres@sha256:f3bd19c606e442c3d7bdfa8002e03fe260a1023351e0ea4598032022b68dd6e3
if docker container inspect "$name" >/dev/null 2>&1; then echo 'STOP: lab name already exists'; rm -rf -- "$out"; exit 2; fi
cid=''
network="core-auth-${GITHUB_RUN_ID:-$}-${GITHUB_RUN_ATTEMPT:-1}"
rest=""
docker network create --internal "$network" >/dev/null
cleanup(){
 local rc=$?
 trap - EXIT
 if [[ -n "$cid" ]]; then
  if (( rc != 0 )); then
   echo '=== PostgreSQL container state and logs (synthetic lab only) ===' >&2
   docker inspect --format '{{json .State}}' "$cid" >&2 || true
   docker logs --tail 200 "$cid" >&2 || true
  fi
  docker rm -f "$cid" >/dev/null 2>&1 || true
 fi
 if [[ -n "$rest" ]]; then docker rm -f "$rest" >/dev/null 2>&1 || true; fi
 docker network rm "$network" >/dev/null 2>&1 || true
 rm -rf -- "$out"
 exit "$rc"
}
trap cleanup EXIT
node "$p/active-fixtures-r7.cjs" "$out"
# Avoid the image entrypoint's implicit init lifecycle. Keep the container on
# failure until diagnostics have been emitted. Same immutable PG17.6 image.
docker pull "$image"
cid=$(docker run -d --name "$name" --network "$network" --network-alias db --user postgres --entrypoint /bin/bash "$image" -euc '
 export LC_ALL=C
 initdb -D /tmp/m02pg --username=vault_lab_admin --auth-local=trust --auth-host=scram-sha-256 --no-locale --encoding=UTF8
 exec postgres -D /tmp/m02pg -c listen_addresses=\* -c unix_socket_directories=/tmp
')
[[ "$cid" =~ ^[0-9a-f]{64}$ ]]
ready=0
for i in $(seq 1 90); do
 state=$(docker inspect --format '{{.State.Status}}' "$cid")
 if [[ "$state" != running ]]; then echo "PG17_STARTUP_STATE=$state" >&2; exit 1; fi
 if docker exec "$cid" pg_isready -h /tmp -U vault_lab_admin -d postgres >/dev/null 2>&1; then ready=1; break; fi
 sleep 1
done
if [[ "$ready" != 1 ]]; then echo 'PG17_READINESS_TIMEOUT' >&2; exit 1; fi
psql_admin(){ docker exec -i "$cid" psql -X -h /tmp -v ON_ERROR_STOP=1 -U vault_lab_admin -d postgres "$@"; }
psql_lab(){ docker exec -i "$cid" psql -X -h /tmp -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
psql_admin -Atqc 'SHOW server_version_num' | grep -x '170006'
psql_admin < "$p/active-fixture-r7.sql"
# M03 is cumulative and verifies the original visual CAS authority by exact hash.
# Restore the historical A0 guard and execute the original migrations unchanged.
psql_lab < "$p/cas-r04-m03-fixture.sql"
psql_lab < supabase/migrations/20261126161012_vault_stb11_visual_cas_r03.sql
psql_lab < supabase/migrations/20261127152804_vault_stb11_visual_cas_r04.sql
for m in supabase/migrations/20261126184838_vault_evolution_macro02_r6_expand_inactive.sql supabase/migrations/20261126184907_vault_evolution_macro02_r6_writers_inactive.sql supabase/migrations/20261126212304_vault_evolution_macro02_r2_dormant_capability_receipts.sql; do psql_lab -1 < "$m"; done
psql_lab < "$out/seed.sql"
psql_lab < "$p/migration-03-r6-candidate.sql"
echo MACRO02_MIGRATION03_REAL_PG17_APPLIED_ISOLATED
psql_lab < "$p/active-enrollment-r7-tests.sql"

# Only the synthetic auth shim changes: accept modern PostgREST JWT claim GUC.
psql_admin <<'SQL'
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),
 nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
$$;
CREATE ROLE authenticator NOINHERIT LOGIN PASSWORD 'core_fixture_only_no_production';
GRANT authenticated,anon TO authenticator;
SQL
# Allow only the disposable bridge CIDR and the restricted authenticator role.
subnet=$(docker network inspect -f '{{(index .IPAM.Config 0).Subnet}}' "$network")
[[ "$subnet" =~ ^[0-9.]+/[0-9]+$ ]]
printf 'host postgres authenticator %s scram-sha-256\n' "$subnet" | docker exec -i "$cid" sh -c 'cat >> /tmp/m02pg/pg_hba.conf'
psql_admin -Atqc 'SELECT pg_reload_conf()' | grep -x t
export CORE_JWT_SECRET="$(openssl rand -hex 40)"
rest=$(docker run -d --name "$network-rest" --network "$network" \
 -e PGRST_DB_URI=postgres://authenticator:core_fixture_only_no_production@db:5432/postgres \
 -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET="$CORE_JWT_SECRET" \
 postgrest/postgrest@sha256:729bf65c733b73f5b52777f0e4b853f22ed73aa67a22d38269d289779b0a8401)
# No published port; reach the isolated container via the runner's private bridge.
ip=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$rest")
[[ "$ip" =~ ^(172\.(1[6-9]|2[0-9]|3[01])\.|10\.|192\.168\.)[0-9.]+$ ]]
export CORE_REST_URL="http://$ip:3000"
ready=0
for i in $(seq 1 60); do
 if curl --max-time 2 -fsS "$CORE_REST_URL/" >/dev/null; then ready=1; break; fi
 sleep 1
done
if [[ "$ready" != 1 ]]; then docker logs --tail 80 "$rest"; exit 1; fi
node lab/core-authenticated-rpc.cjs "$out"
# Verify persisted postimages independently of the HTTP driver.
psql_lab <<'SQL'
DO $$ BEGIN
 IF (SELECT estoque_quantidade FROM public.medicamentos WHERE id='00000000-0000-4000-8000-000000000204')<>13 OR
 (SELECT count(*) FROM public.renovacoes WHERE id='00000000-0000-4000-8000-000000000205')<>1 OR
 (SELECT count(*) FROM public.retiradas WHERE id='00000000-0000-4000-8000-000000000206')<>1 OR
 (SELECT count(*) FROM vault_macro02_private.compound_commits_r6)<>4 THEN RAISE EXCEPTION 'CORE_AUTH_POSTIMAGE'; END IF;
END $$;
SQL
echo CORE_AUTHENTICATED_RPC_PERSISTENCE_PASS
