\set ON_ERROR_STOP on
-- Synthetic performance-only copy inside the already network-isolated PG17 lab.
-- Never populate, modify, index or relax the canonical ledger.
BEGIN;
CREATE TEMP TABLE xviii_receipt_bench (LIKE vault_macro02_private.dose_commits INCLUDING INDEXES INCLUDING DEFAULTS INCLUDING CONSTRAINTS);
INSERT INTO pg_temp.xviii_receipt_bench SELECT * FROM vault_macro02_private.dose_commits WHERE operation_id='00000000-0000-4000-8000-000000000831';
DO $$ BEGIN IF (SELECT count(*) FROM pg_temp.xviii_receipt_bench)<>1 THEN RAISE EXCEPTION 'XVIII_TARGET_FIXTURE'; END IF; END $$;
-- Same account/person/medication, many historical operations; all are explicitly
-- noncanonical synthetic query-shape copies with unique IDs and other cycles.
INSERT INTO pg_temp.xviii_receipt_bench(user_id,person_id,medication_id,operation_id,sequence,predecessor,request,ack,committed_at,epoch)
SELECT r.user_id,r.person_id,r.medication_id,md5('xviii-synthetic-op-'||g)::uuid,g+100,NULL,
 r.request || jsonb_build_object('operationId',md5('xviii-synthetic-op-'||g)::uuid,'version',CASE WHEN g%20=0 THEN 2 ELSE 1 END,'mode',CASE WHEN g%20=0 THEN 'count' ELSE 'adjustment' END,'stockAfter',(r.request->'stockAfter')||jsonb_build_object('basis',md5('xviii-synthetic-cycle-'||g)::uuid)),
 r.ack, r.committed_at-(g||' seconds')::interval,r.epoch
FROM pg_temp.xviii_receipt_bench r CROSS JOIN generate_series(1,30000) g
WHERE r.operation_id='00000000-0000-4000-8000-000000000831';
ANALYZE pg_temp.xviii_receipt_bench;
CREATE FUNCTION pg_temp.xviii_lookup(uid uuid,p_epoch uuid,p_person uuid,p_medication uuid,p_basis uuid) RETURNS jsonb LANGUAGE plpgsql STABLE AS $body$
DECLARE result jsonb;
BEGIN
SELECT coalesce(jsonb_agg(jsonb_build_object('operation_id',l.operation_id,'status','committed','request',l.request,'ack',l.ack)),'[]'::jsonb)
 INTO result FROM pg_temp.xviii_receipt_bench l
 WHERE l.user_id=uid AND l.epoch=p_epoch AND l.person_id=p_person AND l.medication_id=p_medication
   AND l.request->>'version'='2' AND l.request->>'mode' IN ('count','acquisition')
   AND l.request->'stockAfter'->>'basis'=p_basis::text
   AND l.request->'stockBefore'->>'basis' IS DISTINCT FROM p_basis::text
   AND l.request->'stockAfter'->>'user_id'=uid::text
   AND l.request->'stockAfter'->>'person_id'=p_person::text
   AND l.request->'stockAfter'->>'medicationId'=p_medication::text;
RETURN result;
END $body$;
CREATE TEMP TABLE xviii_latency(mode text,ms double precision);
CREATE TEMP TABLE xviii_expected(proof jsonb);
INSERT INTO xviii_expected SELECT pg_temp.xviii_lookup('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000804','00000000-0000-4000-8000-000000000830');
DO $$ BEGIN IF (SELECT jsonb_array_length(proof) FROM xviii_expected)<>1 OR (SELECT proof->0->>'operation_id' FROM xviii_expected)<>'00000000-0000-4000-8000-000000000831' THEN RAISE EXCEPTION 'XVIII_BASELINE_PROOF'; END IF; END $$;
CREATE FUNCTION pg_temp.xviii_measure(label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE start_at timestamptz; r jsonb; expected jsonb;
BEGIN
 SELECT proof INTO expected FROM xviii_expected;
 FOR i IN 1..29 LOOP
  start_at:=clock_timestamp();
  r:=pg_temp.xviii_lookup('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000804','00000000-0000-4000-8000-000000000830');
  IF i>5 THEN INSERT INTO xviii_latency VALUES(label,extract(epoch FROM clock_timestamp()-start_at)*1000); END IF;
  IF r IS DISTINCT FROM expected THEN RAISE EXCEPTION 'XVIII_PROOF_CHANGED'; END IF;
 END LOOP;
END $$;
\echo XVIII_EXISTING_INDEXES
SELECT indexname,indexdef FROM pg_indexes WHERE tablename='xviii_receipt_bench' ORDER BY indexname;

\echo XVIII_PLAN_BASELINE_LITERAL
EXPLAIN (ANALYZE,BUFFERS) SELECT coalesce(jsonb_agg(jsonb_build_object('operation_id',l.operation_id,'status','committed','request',l.request,'ack',l.ack)),'[]'::jsonb)
 FROM pg_temp.xviii_receipt_bench l
 WHERE l.user_id='00000000-0000-4000-8000-000000000001'::uuid AND l.epoch='00000000-0000-4000-8000-000000000003'::uuid AND l.person_id='00000000-0000-4000-8000-000000000002'::uuid AND l.medication_id='00000000-0000-4000-8000-000000000804'::uuid
   AND l.request->>'version'='2' AND l.request->>'mode' IN ('count','acquisition')
   AND l.request->'stockAfter'->>'basis'='00000000-0000-4000-8000-000000000830'::uuid::text
   AND l.request->'stockBefore'->>'basis' IS DISTINCT FROM '00000000-0000-4000-8000-000000000830'::uuid::text
   AND l.request->'stockAfter'->>'user_id'='00000000-0000-4000-8000-000000000001'::uuid::text
   AND l.request->'stockAfter'->>'person_id'='00000000-0000-4000-8000-000000000002'::uuid::text
   AND l.request->'stockAfter'->>'medicationId'='00000000-0000-4000-8000-000000000804'::uuid::text;
SET LOCAL plan_cache_mode=force_generic_plan;
PREPARE xviii_generic_BASELINE(uuid,uuid,uuid,uuid,uuid) AS SELECT coalesce(jsonb_agg(jsonb_build_object('operation_id',l.operation_id,'status','committed','request',l.request,'ack',l.ack)),'[]'::jsonb)
 FROM pg_temp.xviii_receipt_bench l
 WHERE l.user_id=$1 AND l.epoch=$2 AND l.person_id=$3 AND l.medication_id=$4
   AND l.request->>'version'='2' AND l.request->>'mode' IN ('count','acquisition')
   AND l.request->'stockAfter'->>'basis'=$5::text
   AND l.request->'stockBefore'->>'basis' IS DISTINCT FROM $5::text
   AND l.request->'stockAfter'->>'user_id'=$1::text
   AND l.request->'stockAfter'->>'person_id'=$3::text
   AND l.request->'stockAfter'->>'medicationId'=$4::text;
\echo XVIII_PLAN_BASELINE_GENERIC
EXPLAIN (ANALYZE,BUFFERS) EXECUTE xviii_generic_BASELINE('00000000-0000-4000-8000-000000000001'::uuid,'00000000-0000-4000-8000-000000000003'::uuid,'00000000-0000-4000-8000-000000000002'::uuid,'00000000-0000-4000-8000-000000000804'::uuid,'00000000-0000-4000-8000-000000000830'::uuid);
DEALLOCATE xviii_generic_BASELINE;
SET LOCAL plan_cache_mode=auto;
SELECT pg_temp.xviii_measure('baseline');
CREATE INDEX xviii_count_lookup_candidate ON pg_temp.xviii_receipt_bench(user_id,epoch,person_id,medication_id,((request->'stockAfter'->>'basis'))) WHERE request->>'version'='2' AND request->>'mode' IN ('count','acquisition');
ANALYZE pg_temp.xviii_receipt_bench;

\echo XVIII_PLAN_CANDIDATE_LITERAL
EXPLAIN (ANALYZE,BUFFERS) SELECT coalesce(jsonb_agg(jsonb_build_object('operation_id',l.operation_id,'status','committed','request',l.request,'ack',l.ack)),'[]'::jsonb)
 FROM pg_temp.xviii_receipt_bench l
 WHERE l.user_id='00000000-0000-4000-8000-000000000001'::uuid AND l.epoch='00000000-0000-4000-8000-000000000003'::uuid AND l.person_id='00000000-0000-4000-8000-000000000002'::uuid AND l.medication_id='00000000-0000-4000-8000-000000000804'::uuid
   AND l.request->>'version'='2' AND l.request->>'mode' IN ('count','acquisition')
   AND l.request->'stockAfter'->>'basis'='00000000-0000-4000-8000-000000000830'::uuid::text
   AND l.request->'stockBefore'->>'basis' IS DISTINCT FROM '00000000-0000-4000-8000-000000000830'::uuid::text
   AND l.request->'stockAfter'->>'user_id'='00000000-0000-4000-8000-000000000001'::uuid::text
   AND l.request->'stockAfter'->>'person_id'='00000000-0000-4000-8000-000000000002'::uuid::text
   AND l.request->'stockAfter'->>'medicationId'='00000000-0000-4000-8000-000000000804'::uuid::text;
SET LOCAL plan_cache_mode=force_generic_plan;
PREPARE xviii_generic_CANDIDATE(uuid,uuid,uuid,uuid,uuid) AS SELECT coalesce(jsonb_agg(jsonb_build_object('operation_id',l.operation_id,'status','committed','request',l.request,'ack',l.ack)),'[]'::jsonb)
 FROM pg_temp.xviii_receipt_bench l
 WHERE l.user_id=$1 AND l.epoch=$2 AND l.person_id=$3 AND l.medication_id=$4
   AND l.request->>'version'='2' AND l.request->>'mode' IN ('count','acquisition')
   AND l.request->'stockAfter'->>'basis'=$5::text
   AND l.request->'stockBefore'->>'basis' IS DISTINCT FROM $5::text
   AND l.request->'stockAfter'->>'user_id'=$1::text
   AND l.request->'stockAfter'->>'person_id'=$3::text
   AND l.request->'stockAfter'->>'medicationId'=$4::text;
\echo XVIII_PLAN_CANDIDATE_GENERIC
EXPLAIN (ANALYZE,BUFFERS) EXECUTE xviii_generic_CANDIDATE('00000000-0000-4000-8000-000000000001'::uuid,'00000000-0000-4000-8000-000000000003'::uuid,'00000000-0000-4000-8000-000000000002'::uuid,'00000000-0000-4000-8000-000000000804'::uuid,'00000000-0000-4000-8000-000000000830'::uuid);
DEALLOCATE xviii_generic_CANDIDATE;
SET LOCAL plan_cache_mode=auto;
CREATE FUNCTION pg_temp.xviii_lookup_fresh(uid uuid,p_epoch uuid,p_person uuid,p_medication uuid,p_basis uuid) RETURNS jsonb LANGUAGE plpgsql STABLE AS $body$
DECLARE result jsonb;
BEGIN
SELECT coalesce(jsonb_agg(jsonb_build_object('operation_id',l.operation_id,'status','committed','request',l.request,'ack',l.ack)),'[]'::jsonb)
 INTO result FROM pg_temp.xviii_receipt_bench l
 WHERE l.user_id=uid AND l.epoch=p_epoch AND l.person_id=p_person AND l.medication_id=p_medication
   AND l.request->>'version'='2' AND l.request->>'mode' IN ('count','acquisition')
   AND l.request->'stockAfter'->>'basis'=p_basis::text
   AND l.request->'stockBefore'->>'basis' IS DISTINCT FROM p_basis::text
   AND l.request->'stockAfter'->>'user_id'=uid::text
   AND l.request->'stockAfter'->>'person_id'=p_person::text
   AND l.request->'stockAfter'->>'medicationId'=p_medication::text;
RETURN result;
END $body$;
CREATE FUNCTION pg_temp.xviii_measure_fresh(label text) RETURNS void LANGUAGE plpgsql AS $fresh$
DECLARE start_at timestamptz; r jsonb; expected jsonb;
BEGIN
 SELECT proof INTO expected FROM xviii_expected;
 FOR i IN 1..29 LOOP
  start_at:=clock_timestamp();
  r:=pg_temp.xviii_lookup_fresh('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000804','00000000-0000-4000-8000-000000000830');
  IF i>5 THEN INSERT INTO xviii_latency VALUES(label,extract(epoch FROM clock_timestamp()-start_at)*1000); END IF;
  IF r IS DISTINCT FROM expected THEN RAISE EXCEPTION 'XVIII_PROOF_CHANGED'; END IF;
 END LOOP;
END $fresh$;
SELECT pg_temp.xviii_measure_fresh('candidate_fresh_plpgsql');
SELECT pg_temp.xviii_measure('candidate_reused_plpgsql');
SELECT 'XVIII_PG_LOOKUP_BENCHMARK='||jsonb_build_object('mode',mode,'n',count(*),'p50_ms',round(percentile_disc(.5) WITHIN GROUP(ORDER BY ms)::numeric,3),'p95_ms',round(percentile_disc(.95) WITHIN GROUP(ORDER BY ms)::numeric,3),'samples_ms',jsonb_agg(round(ms::numeric,3)))::text FROM xviii_latency GROUP BY mode ORDER BY mode;
SELECT 'XVIII_PG_CANDIDATE_INDEX_BYTES='||pg_relation_size('pg_temp.xviii_count_lookup_candidate')::text;
SELECT 'XVIII_PG_SYNTHETIC_LEDGER_ROWS='||count(*) FROM pg_temp.xviii_receipt_bench;
\echo XVIII_PG_LOOKUP_PROOF_EQUAL_PASS
ROLLBACK;
