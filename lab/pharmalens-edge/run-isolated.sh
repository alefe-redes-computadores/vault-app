#!/usr/bin/env bash
set -euo pipefail
# Only a fresh, local disposable cluster. Never accepts a remote database URL.
test -f lab/pharmalens-edge/worker.mjs
command -v postgrest >/dev/null
test -z "${PGHOSTADDR:-}" && test -z "${PGSERVICE:-}" && test -z "${PGSERVICEFILE:-}"
work="$(mktemp -d)"
cleanup() {
  if [ -n "${rest_pid:-}" ]; then kill "$rest_pid" 2>/dev/null || true; fi
  pg_ctl -D "$work/db" -m fast -w stop >/dev/null 2>&1 || true
  rm -rf -- "$work"
}
trap cleanup EXIT
initdb --auth=trust -U edge_owner -D "$work/db" > "$work/init.log"
pg_ctl -D "$work/db" -l "$work/db.log" -o "-h 127.0.0.1 -p 55448 -k $work" -w start >/dev/null
export PGDATABASE=vault_edge_synthetic_lab PGHOST=127.0.0.1 PGPORT=55448 PGUSER=edge_owner
export PGOPTIONS='-c vault.edge_synthetic_lab=on'
createdb "$PGDATABASE"
psql -X -v ON_ERROR_STOP=1 -f lab/pharmalens-edge/pg-fixture.sql -f lab/pharmalens-edge/authority.lab.sql > "$work/schema.log"
psql -X -v ON_ERROR_STOP=1 -c "insert into vault_edge_lab.settings(write_enabled,read_enabled,provider,proof_digest,account_bytes,global_bytes,retained_limit,account_calls,global_calls,cleanup_calls) values (true,true,'r2',sha256(convert_to('synthetic-lab-proof','UTF8')),100,1000,524288,100,500,100)" >/dev/null
export EDGE_TEST_JWT_SECRET=synthetic-edge-only-this-lab-jwt-hs256
export PGRST_JWT_SECRET="$EDGE_TEST_JWT_SECRET" PGRST_DB_URI=postgresql://edge_authenticator@127.0.0.1:55448/vault_edge_synthetic_lab
export PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_SERVER_HOST=127.0.0.1 PGRST_SERVER_PORT=3309
export EDGE_TEST_POSTGREST=http://127.0.0.1:3309/rpc/vault_edge_lab_authority
postgrest > "$work/rest.log" 2>&1 &
rest_pid=$!
for _ in $(seq 1 30); do
  if curl -s -o /dev/null http://127.0.0.1:3309/; then break; fi
  sleep .2
done
kill -0 "$rest_pid"
pg_ctl --version
postgrest --version
case "${1:-lab/pharmalens-edge/miniflare.test.mjs}" in
  lab/pharmalens-edge/miniflare.test.mjs|lab/pharmalens-edge/sweeper.test.mjs|lab/pharmalens-edge/terminal.test.mjs) node "${1:-lab/pharmalens-edge/miniflare.test.mjs}" ;;
  *) echo "Unknown isolated test" >&2; exit 2 ;;
esac
