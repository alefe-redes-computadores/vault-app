#!/usr/bin/env bash
set -euo pipefail
cd "$RUNNER_TEMP/candidate"
d="$RUNNER_TEMP/evidence"
root="$GITHUB_WORKSPACE/docs/evolution03-recovery/lab/hc-review"
test "$(git hash-object "$root/prereqs.sql")" = 6737ef9a10536120f457e44d7c0bf7062ca5a339
test "$(git hash-object "$root/schema.sql")" = 562d47ffc5dd82e4234f7e4d26b574856acc5cdd
pg="b2253-pg-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
api="b2253-rest-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
trap 'docker rm -f "$api" "$pg" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$pg" --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres@sha256:f3bd19c606e442c3d7bdfa8002e03fe260a1023351e0ea4598032022b68dd6e3 -c listen_addresses=127.0.0.1 -c port=55432
for i in $(seq 1 60); do if docker exec "$pg" pg_isready -h 127.0.0.1 -p 55432 -U postgres; then break; fi; sleep 1; done
docker exec "$pg" psql -XAt -U postgres -p 55432 -d postgres -c 'SHOW server_version_num' | grep -x 170006
docker exec "$pg" createdb -U postgres -p 55432 vault_macro03_hc_lab
sql(){ docker exec -i -e PGOPTIONS='-c vault.macro03_lab=on' "$pg" psql -X -v ON_ERROR_STOP=1 -U postgres -p 55432 -d vault_macro03_hc_lab "$@"; }
c=scripts/lab/macro03-hc-canonical
p=scripts/lab/macro03-hc-privacy
for f in "$root/prereqs.sql" "$root/schema.sql" "$c/schema.sql" "$c/test.sql" "$p/postgrest-fixture.sql" "$p/erasure.sql"; do sql < "$f"; done | tee "$d/privacy-sql.log"
sql -c 'CREATE ROLE hc_authenticator LOGIN NOINHERIT; GRANT anon, authenticated TO hc_authenticator;'
docker pull postgrest/postgrest:v12.2.3
docker image inspect postgrest/postgrest:v12.2.3 --format '{{index .RepoDigests 0}}' | tee "$d/postgrest-image.txt"
docker pull node:22-bookworm-slim
secret=vault-macro03-postgrest-synthetic-fixture-key-only
start_api(){ docker run -d --name "$api" --network "container:$pg" -e PGRST_DB_URI=postgresql://hc_authenticator@127.0.0.1:55432/vault_macro03_hc_lab -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_SERVER_HOST=127.0.0.1 -e PGRST_SERVER_PORT=3300 -e PGRST_JWT_SECRET="$secret" postgrest/postgrest:v12.2.3; sleep 5; }
start_api
docker run --rm --network "container:$pg" -v "$PWD/$p:/lab:ro" -e VAULT_HC_LAB_POSTGREST_JWT_SECRET="$secret" node:22-bookworm-slim node /lab/postgrest-acl.cjs | tee "$d/privacy-http.log"
docker rm -f "$api"
docker exec "$pg" pg_dump -Fc -U postgres -p 55432 -d vault_macro03_hc_lab > "$RUNNER_TEMP/pre.dump"
grep -qx 'ROLLBACK;' "$p/erasure.sql"
sed 's/^ROLLBACK;$/COMMIT;/' "$p/erasure.sql" > "$RUNNER_TEMP/synthetic-erasure.sql"
sql < "$RUNNER_TEMP/synthetic-erasure.sql" > "$d/erasure.log"
docker exec "$pg" pg_dump -Fc -U postgres -p 55432 -d vault_macro03_hc_lab > "$RUNNER_TEMP/post.dump"
printf '%s\n' 00000000-0000-0000-0000-000000000001 > "$RUNNER_TEMP/external-synthetic-erasure-manifest"
sha256sum "$RUNNER_TEMP/"{pre.dump,post.dump,external-synthetic-erasure-manifest} > "$d/synthetic-backup-digests.txt"
docker exec "$pg" psql -X -v ON_ERROR_STOP=1 -U postgres -p 55432 -d postgres -c 'ALTER DATABASE vault_macro03_hc_lab RENAME TO vault_macro03_hc_erased_lab'
docker exec "$pg" createdb -U postgres -p 55432 vault_macro03_hc_lab
docker exec -i "$pg" pg_restore --exit-on-error -U postgres -p 55432 -d vault_macro03_hc_lab < "$RUNNER_TEMP/pre.dump"
owner="$(cat "$RUNNER_TEMP/external-synthetic-erasure-manifest")"
test "$owner" = 00000000-0000-0000-0000-000000000001
test "$(sql -Atqc "SELECT count(*) FROM public.registros_saude WHERE user_id='$owner'")" = 1
! docker inspect "$api" >/dev/null 2>&1
sql < "$RUNNER_TEMP/synthetic-erasure.sql" > "$d/restore-erasure.log"
test "$(sql -Atqc "SELECT count(*) FROM public.persons WHERE user_id='$owner'")" = 0
start_api
docker run --rm --network "container:$pg" -e PGRST_JWT_SECRET="$secret" node:22-bookworm-slim node -e 'const a=require("node:assert/strict"),{createHmac}=require("node:crypto");const id=n=>"00000000-0000-0000-0000-"+String(n).padStart(12,"0");const enc=x=>Buffer.from(JSON.stringify(x)).toString("base64url");const jwt=n=>{const t=enc({alg:"HS256",typ:"JWT"})+"."+enc({role:"authenticated",sub:id(n),exp:Math.floor(Date.now()/1000)+120});return t+"."+createHmac("sha256",process.env.PGRST_JWT_SECRET).update(t).digest("base64url")};async function req(p,n,b){const r=await fetch("http://127.0.0.1:3300"+p,{headers:{authorization:"Bearer "+jwt(n),"content-type":"application/json"},...(b?{method:"POST",body:JSON.stringify(b)}:{})});return [r.status,await r.json()]};(async()=>{a.deepEqual(await req("/registros_saude?id=eq."+id(5),1),[200,[]]);a.equal((await req("/rpc/vault_hc_canonical_snapshot",1,{p_person:id(2),p_id:id(5)}))[0],403);const [s,x]=await req("/persons?id=eq."+id(4),3);a.equal(s,200);a.equal(x.length,1);console.log("PG17_POSTGREST_RESTORE_QUARANTINE_PASS")})().catch(e=>{console.error(e);process.exitCode=1})' | tee "$d/restore-http.log"
