-- Roll back only the P01 function body, never medication data or receipts.
BEGIN;
DO $$ BEGIN
 IF md5(pg_get_functiondef('vault_macro02_private.commit_metadata_r5(jsonb)'::regprocedure))<>'21d7a0b249d4d2f21f88a26bea57c8ab'
 OR has_schema_privilege('vault_macro02_worker','vault_macro02_private','CREATE')
 THEN RAISE EXCEPTION 'P01_ROLLBACK_DRIFT'; END IF;
END $$;
GRANT CREATE ON SCHEMA vault_macro02_private TO vault_macro02_worker;
SET LOCAL ROLE vault_macro02_worker;
DO $rollback$
DECLARE f text:=pg_get_functiondef('vault_macro02_private.commit_metadata_r5(jsonb)'::regprocedure);
 old_fragment text:=$old$   IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'M02_R5_PREIMAGE_CAS'; END IF;$old$;
 new_fragment text:=$new$   -- ONE_VAULT_LEGACY_TREATMENT_CAS_P01
   IF tbl='medicamentos' AND actual IS NOT NULL
      AND actual->'tratamento_ids'='null'::jsonb
      AND jsonb_typeof(expected->'tratamento_ids')='array' THEN
    SELECT coalesce(jsonb_agg(q.tratamento_id::text ORDER BY q.tratamento_id::text),'[]'::jsonb)
      INTO legacy_links
      FROM (SELECT DISTINCT j.tratamento_id FROM public.medicamento_tratamentos j WHERE j.medicamento_id=rid) q;
    IF jsonb_array_length(legacy_links)=jsonb_array_length(expected->'tratamento_ids')
       AND legacy_links @> (expected->'tratamento_ids')
       AND (expected->'tratamento_ids') @> legacy_links THEN
     actual:=jsonb_set(actual,'{tratamento_ids}',expected->'tratamento_ids');
    END IF;
   END IF;
   IF actual IS DISTINCT FROM expected THEN
    RAISE EXCEPTION 'M02_R5_PREIMAGE_CAS' USING DETAIL=CASE WHEN actual IS NULL THEN 'row_missing' ELSE
     coalesce((SELECT string_agg(k,',' ORDER BY k) FROM jsonb_object_keys(actual||expected) AS keys(k)
       WHERE actual->k IS DISTINCT FROM expected->k),'row_mismatch') END;
   END IF;$new$;
BEGIN
 IF length(f)-length(replace(f,new_fragment,''))<>length(new_fragment) OR strpos(f,'tid uuid; receipt jsonb; legacy_links jsonb;')=0
 THEN RAISE EXCEPTION 'P01_ROLLBACK_BODY_DRIFT'; END IF;
 EXECUTE replace(replace(f,'tid uuid; receipt jsonb; legacy_links jsonb;','tid uuid; receipt jsonb;'),new_fragment,old_fragment);
END $rollback$;
RESET ROLE;
REVOKE CREATE ON SCHEMA vault_macro02_private FROM vault_macro02_worker;
DO $$ BEGIN
 IF md5(pg_get_functiondef('vault_macro02_private.commit_metadata_r5(jsonb)'::regprocedure))<>'b9c495101deea53d2c7ea76b8a778e25'
 OR has_schema_privilege('vault_macro02_worker','vault_macro02_private','CREATE')
 THEN RAISE EXCEPTION 'P01_ROLLBACK_POSTIMAGE'; END IF;
END $$;
COMMIT;
