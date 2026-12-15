#!/usr/bin/env bash
set -euo pipefail
# Runs only inside CI: disposable PostgreSQL 17.6, no network to production.
p=scripts/macro02-activation-lab
name="macro02-active-pg17-${GITHUB_RUN_ID:-$$}-${GITHUB_RUN_ATTEMPT:-1}"
out=$(mktemp -d)
image=postgres@sha256:f3bd19c606e442c3d7bdfa8002e03fe260a1023351e0ea4598032022b68dd6e3
if docker container inspect "$name" >/dev/null 2>&1; then echo 'STOP: lab name already exists'; rm -rf -- "$out"; exit 2; fi
cid=''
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
 rm -rf -- "$out"
 exit "$rc"
}
trap cleanup EXIT
node "$p/active-fixtures-r7.cjs" "$out"
# Avoid the image entrypoint's implicit init lifecycle. Keep the container on
# failure until diagnostics have been emitted. Same immutable PG17.6 image.
docker pull "$image"
cid=$(docker run -d --name "$name" --network none --user postgres --entrypoint /bin/bash "$image" -euc '
 export LC_ALL=C
 initdb -D /tmp/m02pg --username=vault_lab_admin --auth-local=trust --auth-host=reject --no-locale --encoding=UTF8
 exec postgres -D /tmp/m02pg -c listen_addresses= -c unix_socket_directories=/tmp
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
# Commit and discard the original response, then fetch it in a separate session.
# Independent retry and full parent receipt both must match the original request.
# Every scenario owns a separate medication: collect independent failures, never hide them.
failed=0
for k in adjustment acquisition unquantified prescription; do
 echo "PG17_ENVELOPE_BEGIN=$k"
 if psql_lab -qAt < "$out/$k.sql" > /dev/null &&
    psql_lab -qAt < "$out/$k.sql" > "$out/$k.ack.json" &&
    psql_lab -qAt < "$out/$k.ledger.sql" > "$out/$k.ledger.json"; then
  echo "PG17_ENVELOPE_COMMIT_RETRY_RECEIPT_PASS=$k"
 else
  echo "PG17_ENVELOPE_FAIL=$k" >&2; failed=$((failed+1))
 fi
done
if (( failed != 0 )); then echo "PG17_ENVELOPE_FAILURES=$failed" >&2; exit 1; fi
node "$p/active-fixtures-r7.cjs" "$out" verify
if psql_lab -qAt < "$out/rollback.sql" > "$out/rollback.log" 2>&1; then echo 'UNEXPECTED_ROLLBACK_SUCCESS';exit 1;fi
# Require failure at the second writer (late CAS), not a malformed first child.
grep -E 'M02_R5_CREATE_CAS|duplicate key value' "$out/rollback.log" || { cat "$out/rollback.log";exit 1; }
if psql_lab -qAt < "$out/bad-stock.sql" > "$out/bad-stock.log" 2>&1; then echo 'UNEXPECTED_UNKNOWN_STOCK_SUCCESS';exit 1;fi
grep -F 'M02_R7_UNQUANTIFIED_STOCK' "$out/bad-stock.log" || { cat "$out/bad-stock.log";exit 1; }
# Changed committed request intentionally reuses the operation id; must reject.
if psql_lab -qAt < "$out/changed-replay.sql" > "$out/changed-replay.log" 2>&1; then echo 'UNEXPECTED_CHANGED_REPLAY_SUCCESS';exit 1;fi
grep -F 'M02_R6_REPLAY_CHANGED' "$out/changed-replay.log" || { cat "$out/changed-replay.log";exit 1; }
# Separate same-preimage writes must serialize and exactly one must succeed.
set +e
psql_lab -qAt < "$out/race.sql" > "$out/race.log" 2>&1 & a=$!
psql_lab -qAt < "$out/rival.sql" > "$out/rival.log" 2>&1 & b=$!
wait "$a"; ar=$?;wait "$b";br=$?
set -e
if ! { [[ $ar = 0 && $br != 0 ]] || [[ $br = 0 && $ar != 0 ]]; }; then cat "$out/race.log" "$out/rival.log";echo 'M02_R7_RACE';exit 1;fi
if [[ $ar != 0 ]]; then grep -E 'M02_R6_MED_PREIMAGE|M02_R5_PREIMAGE_CAS' "$out/race.log";else grep -E 'M02_R6_MED_PREIMAGE|M02_R5_PREIMAGE_CAS' "$out/rival.log";fi
psql_lab < "$p/active-postimages-r7-tests.sql"
# XXII independent receipt: preserve habitual source and unrelated scheduled withdrawal.
psql_lab -qAt < "$out/independent.sql" > "$out/independent.ack.json"
psql_lab -qAt < "$out/independent.sql" > "$out/independent.replay.json"
cmp "$out/independent.ack.json" "$out/independent.replay.json"
psql_lab <<'SQL'
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.medicamentos WHERE id='00000000-0000-4000-8000-000000001004' AND estoque_quantidade=13 AND tipo_aquisicao='sus' AND farmacia='Synthetic habitual' AND data_retorno_sus='2026-12-26') THEN RAISE EXCEPTION 'XXII_HABITUAL_SUPPLY'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.renovacoes WHERE id='00000000-0000-4000-8000-000000001005' AND tipo_aquisicao='comprado' AND quantidade=3 AND observacoes LIKE '%Fornecimento habitual mantido nesta aquisição independente.%') THEN RAISE EXCEPTION 'XXII_RECEIPT'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.retiradas WHERE id='00000000-0000-4000-8000-000000001006' AND status='agendada' AND data='2026-12-26' AND renovacao_realizada_id IS NULL) THEN RAISE EXCEPTION 'XXII_INDEPENDENT_PLAN'; END IF;
 IF (SELECT count(*) FROM public.renovacoes WHERE medicamento_id='00000000-0000-4000-8000-000000001004')<>1 THEN RAISE EXCEPTION 'XXII_DOUBLE_RECEIPT'; END IF;
END $$;
SQL
echo XXII_INDEPENDENT_SUPPLY_PG17_PASS
# Reproduce the legacy projection conflict using the unmodified liquid envelope,
# then prove compatibility and identical replay after the additive correction.
if psql_lab -qAt < "$out/projected.sql" > "$out/projected-before.log" 2>&1; then echo 'UNEXPECTED_PROJECTION_SUCCESS_BEFORE_MIGRATION';exit 1;fi
grep -F 'M02_R6_MED_PREIMAGE' "$out/projected-before.log"
psql_lab < supabase/migrations/20261205005625_vault_compound_acquisition_treatment_projection.sql
psql_lab -qAt < "$out/projected.sql" > "$out/projected-first.json"
psql_lab -qAt < "$out/projected.sql" > "$out/projected-replay.json"
cmp "$out/projected-first.json" "$out/projected-replay.json"
node - "$out" <<'NODE'
const fs=require('node:fs'), assert=require('node:assert/strict');
const request=JSON.parse(fs.readFileSync(process.argv[2]+'/projected.json'));
const ack=JSON.parse(fs.readFileSync(process.argv[2]+'/projected-first.json'));
assert.deepEqual(ack.request,request);
assert.equal(ack.stock.stock.balance,510);
assert.equal(ack.stock.withdrawal.status,'realizada');
assert.equal(ack.stock.withdrawal.quantidade_retirada,500);
NODE
echo MACRO02_ACQUISITION_PROJECTION_PG17_PASS
# V51: exact scoped legacy count recovery; real database, real writer, no production.
psql_lab < "$p/stock-count-v51.sql"
psql_lab -qAt < "$out/v51-count.sql" > "$out/v51-count-ack.json"
psql_lab -qAt < "$out/v51-acquisition.sql" > "$out/v51-acq-ack.json"
psql_lab -qAt < "$out/v51-count-proof.sql" > "$out/v51-proof.json"
node "$p/active-fixtures-r7.cjs" "$out" v51-prepare
psql_lab -qAt < "$out/v51-dose.sql" > "$out/v51-dose-ack.json"
psql_lab -qAt < "$out/v51-dose.sql" > "$out/v51-dose-retry.json"
node "$p/active-fixtures-r7.cjs" "$out" v51-verify
psql_lab < "$p/stock-count-v51-tests.sql"
# P0 reviewed ordinary update: new canonical operation, real typed CAS,
# distinct equal-state operation, stale rejection and independent receipts.
psql_lab -qAt < "$out/legacy-review.sql" > "$out/legacy-review.ack.json"
psql_lab -qAt < "$out/legacy-review.sql" > "$out/legacy-review.retry.json"
cmp "$out/legacy-review.ack.json" "$out/legacy-review.retry.json"
if psql_lab -qAt < "$out/legacy-review-stale.sql" > "$out/legacy-review-stale.log" 2>&1; then echo 'UNEXPECTED_P0_STALE_SUCCESS';exit 1;fi
grep -F 'M02_R5_PREIMAGE_CAS' "$out/legacy-review-stale.log"
psql_lab -qAt < "$out/legacy-review-same.sql" > "$out/legacy-review-same.ack.json"
psql_lab -qAt < "$out/legacy-review-ledger.sql" > "$out/legacy-review-ledger.json"
node - "$out" <<'NODE'
const fs=require('node:fs'),assert=require('node:assert/strict');
const read=n=>JSON.parse(fs.readFileSync(process.argv[2]+'/'+n,'utf8'));
for(const k of ['legacy-review','legacy-review-same']){
 const request=read(k+'.json'),ack=read(k+'.ack.json');
 assert.deepEqual(ack.request,request);assert.equal(ack.committed,true);
 const row=read('legacy-review-ledger.json').rows.find(r=>r.operation_id===request.operation_id);
 assert.equal(row.status,'committed');assert.deepEqual(row.request,request);assert.deepEqual(row.ack,ack);
}
NODE
psql_lab <<'SQL'
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.medicamentos WHERE id='00000000-0000-4000-8000-000000001104' AND estoque_quantidade=10 AND tratamento_ids=ARRAY['00000000-0000-4000-8000-000000009201']::text[]) THEN RAISE EXCEPTION 'XXII_P0_RELATIONAL_POSTIMAGE'; END IF;
 IF (SELECT count(*) FROM public.medicamento_tratamentos WHERE medicamento_id='00000000-0000-4000-8000-000000001104' AND tratamento_id='00000000-0000-4000-8000-000000009201')<>1 THEN RAISE EXCEPTION 'XXII_P0_RELATIONAL_JOIN'; END IF;
END $$;
SQL
echo XXII_P0_LEGACY_REVIEW_NEW_CAS_PG17_PASS
# Real PostgreSQL CAS for a later reviewed relation; no old intent replay.
psql_lab -qAt < "$out/legacy-review-later.sql" > "$out/legacy-review-later.ack.json"
psql_lab -qAt < "$out/legacy-review-later-ledger.sql" > "$out/legacy-review-later-ledger.json"
node - "$out" <<'NODE'
const fs=require('node:fs'),assert=require('node:assert/strict');
const read=n=>JSON.parse(fs.readFileSync(process.argv[2]+'/'+n,'utf8'));
const request=read('legacy-review-later.json'),ack=read('legacy-review-later.ack.json'),row=read('legacy-review-later-ledger.json').rows[0];
assert.equal(ack.committed,true);assert.deepEqual(ack.request,request);assert.equal(row.status,'committed');assert.deepEqual(row.request,request);assert.deepEqual(row.ack,ack);
NODE
psql_lab <<'SQL'
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.medicamentos WHERE id='00000000-0000-4000-8000-000000001104' AND estoque_quantidade=10 AND tratamento_ids=ARRAY[]::text[]) THEN RAISE EXCEPTION 'XXII_P0_LATER_RELATION_POSTIMAGE'; END IF;
 IF EXISTS(SELECT 1 FROM public.medicamento_tratamentos WHERE medicamento_id='00000000-0000-4000-8000-000000001104') THEN RAISE EXCEPTION 'XXII_P0_LATER_RELATION_JOIN'; END IF;
END $$;
SQL
echo P0_POSTIMAGE_LATER_RELATION_PG17_PASS
psql_lab -qAt < "$out/legacy-orphan.sql" > "$out/legacy-orphan.ack.json"
psql_lab -qAt < "$out/legacy-orphan.sql" > "$out/legacy-orphan.retry.json"
cmp "$out/legacy-orphan.ack.json" "$out/legacy-orphan.retry.json"
node - "$out" <<'NODE'
const fs=require('node:fs'),assert=require('node:assert/strict');
const read=n=>JSON.parse(fs.readFileSync(process.argv[2]+'/'+n,'utf8'));
const request=read('legacy-orphan.json'),ack=read('legacy-orphan.ack.json');
assert.equal(ack.committed,true);assert.deepEqual(ack.request,request);
assert.equal(request.changes[0].before.document_id,null);assert.equal(request.changes[0].after.document_id,null);
NODE
psql_lab <<'SQL'
DO $orphan$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.medicamentos WHERE id='00000000-0000-4000-8000-000000001140' AND document_id IS NULL AND estoque_quantidade=10) THEN RAISE EXCEPTION 'P0_RX04_ORPHAN_POSTIMAGE'; END IF;
 IF EXISTS(SELECT 1 FROM public.renovacoes WHERE document_id='00000000-0000-4000-8000-000000001141') THEN RAISE EXCEPTION 'P0_RX04_ORPHAN_RESTORED'; END IF;
END $orphan$;
SQL
echo P0_RX04_ORPHAN_NEW_CAS_PG17_PASS
for choice in cloud local; do
 psql_lab -qAt < "$out/legacy-date-$choice.sql" > "$out/legacy-date-$choice.ack.json"
 psql_lab -qAt < "$out/legacy-date-$choice.sql" > "$out/legacy-date-$choice.retry.json"
 cmp "$out/legacy-date-$choice.ack.json" "$out/legacy-date-$choice.retry.json"
done
node - "$out" <<'NODE'
const fs=require('node:fs'),assert=require('node:assert/strict');
for(const n of ['legacy-date-cloud','legacy-date-local']){
 const request=JSON.parse(fs.readFileSync(process.argv[2]+'/'+n+'.json','utf8')),ack=JSON.parse(fs.readFileSync(process.argv[2]+'/'+n+'.ack.json','utf8'));
 assert.equal(ack.committed,true);assert.deepEqual(ack.request,request);
}
NODE
psql_lab <<'SQL'
DO $dates$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.medicamentos WHERE id='00000000-0000-4000-8000-000000001150' AND document_id IS NULL AND data_receita='2026-11-20' AND proxima_renovacao='2026-12-20' AND estoque_quantidade=10) THEN RAISE EXCEPTION 'P0_B2426_CLOUD_POSTIMAGE'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.medicamentos WHERE id='00000000-0000-4000-8000-000000001160' AND document_id IS NULL AND data_receita='2026-11-25' AND proxima_renovacao='2026-12-25' AND estoque_quantidade=10) THEN RAISE EXCEPTION 'P0_B2426_LOCAL_POSTIMAGE'; END IF;
END $dates$;
SQL
echo P0_B2426_COMBINED_EXPLICIT_DATE_CAS_PG17_PASS
echo MACRO02_ACTIVE_COMPOUND_PG17_GATE_PASS
