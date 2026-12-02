BEGIN;
-- ONE VAULT P01: legacy treatment projection can be hydrated locally from
-- persisted relations while the old medication row still has NULL.
-- Accept only an equivalent representation of the actual scoped relations.
-- The original request/operation/revision, other fields, ACL, epoch, writer,
-- postimage, transaction and receipt stay unchanged.
-- The existing function is owned by the isolated NOLOGIN worker. The
-- deployment role is an authorized SET ROLE member, not its inherited owner.
-- Temporary schema CREATE is transactional and revoked before commit.
DO $$ BEGIN
 IF has_schema_privilege('vault_macro02_worker','vault_macro02_private','CREATE') THEN
  RAISE EXCEPTION 'P01_UNEXPECTED_WORKER_CREATE';
 END IF;
END $$;
GRANT CREATE ON SCHEMA vault_macro02_private TO vault_macro02_worker;
SET LOCAL ROLE vault_macro02_worker;
DO $migration$
DECLARE
 f text:=pg_get_functiondef('vault_macro02_private.commit_metadata_r5(jsonb)'::regprocedure);
 declaration text:='tid uuid; receipt jsonb;';
 needle text:=$old$   IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'M02_R5_PREIMAGE_CAS'; END IF;$old$;
 replacement text:=$new$   -- ONE_VAULT_LEGACY_TREATMENT_CAS_P01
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
 IF strpos(f,'ONE_VAULT_LEGACY_TREATMENT_CAS_P01')>0 THEN
  IF strpos(f,replacement)=0 OR strpos(f,'legacy_links jsonb;')=0 THEN RAISE EXCEPTION 'P01_PATCH_DRIFT'; END IF;
  RETURN;
 END IF;
 IF length(f)-length(replace(f,needle,''))<>length(needle)
    OR length(f)-length(replace(f,declaration,''))<>length(declaration) THEN
  RAISE EXCEPTION 'P01_WRITER_PREIMAGE_DRIFT';
 END IF;
 EXECUTE replace(replace(f,declaration,declaration||' legacy_links jsonb;'),needle,replacement);
END $migration$;
RESET ROLE;
REVOKE CREATE ON SCHEMA vault_macro02_private FROM vault_macro02_worker;
DO $$ BEGIN
 IF has_schema_privilege('vault_macro02_worker','vault_macro02_private','CREATE')
 OR NOT (SELECT pg_get_userbyid(proowner)='vault_macro02_worker' AND prosecdef AND
    NOT has_function_privilege('anon',oid,'EXECUTE') AND
    has_function_privilege('authenticated',oid,'EXECUTE') AND
    strpos(pg_get_functiondef(oid),'ONE_VAULT_LEGACY_TREATMENT_CAS_P01')>0
    FROM pg_proc WHERE oid='vault_macro02_private.commit_metadata_r5(jsonb)'::regprocedure)
 THEN RAISE EXCEPTION 'P01_ACL_OR_BODY'; END IF;
END $$;
COMMIT;
