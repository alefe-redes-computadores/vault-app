-- LAB ONLY. Do not apply to production. The existing R5 worker, row policy,
-- epoch lock, immutable receipt and exact CAS/postimage remain authoritative.
-- This is a narrowly scoped candidate, not a new writer or an activation.
BEGIN;
DO $route$
DECLARE
 f text:=pg_get_functiondef('vault_macro02_private.metadata_route_r4(jsonb)'::regprocedure);
 needle text:=$old$   IF a IS NULL OR b IS NULL OR a-ARRAY['data_retorno_sus','updated_at'] IS DISTINCT FROM b-ARRAY['data_retorno_sus','updated_at'] THEN RETURN false; END IF;$old$;
 replacement text:=$new$   -- RX04_CURRENT_POINTER_LAB
   IF a IS NULL OR b IS NULL THEN RETURN false; END IF;
   IF a->'document_id' IS DISTINCT FROM b->'document_id' THEN
    IF primary_kind<>'prescription-edit' OR rx_count<>1
       OR vault_macro02_private.metadata_pure_rx_r4(rx->'before') IS DISTINCT FROM true
       OR vault_macro02_private.metadata_pure_rx_r4(rx->'after') IS DISTINCT FROM true
       OR (a->'document_id'<>'null'::jsonb AND NOT vault_macro02_private.metadata_uuid_r4(a->'document_id'))
       OR a->'document_id' IS DISTINCT FROM rx->'before'->'document_id'
       OR b->'document_id' IS DISTINCT FROM rx->'after'->'document_id'
       OR a->'data_receita' IS DISTINCT FROM rx->'before'->'data'
       OR rx->'before'->'data' IS DISTINCT FROM rx->'after'->'data'
       OR b->'id' IS DISTINCT FROM rx->'after'->'medicamento_id'
       OR b->'person_id' IS DISTINCT FROM rx->'after'->'person_id'
       OR b->'user_id' IS DISTINCT FROM rx->'after'->'user_id'
       OR (b->'document_id'='null'::jsonb AND rx->'after'->'anexo_url' IS DISTINCT FROM 'null'::jsonb)
       OR (b->'document_id'<>'null'::jsonb AND NOT vault_macro02_private.metadata_uuid_r4(b->'document_id'))
       OR a-ARRAY['document_id','updated_at'] IS DISTINCT FROM b-ARRAY['document_id','updated_at']
    THEN RETURN false; END IF;
   ELSIF a-ARRAY['data_retorno_sus','updated_at'] IS DISTINCT FROM b-ARRAY['data_retorno_sus','updated_at'] THEN RETURN false;
   END IF;$new$;
BEGIN
 IF strpos(f,'RX04_CURRENT_POINTER_LAB')>0 THEN
  IF strpos(f,replacement)=0 THEN RAISE EXCEPTION 'RX04_ROUTE_DRIFT'; END IF;
  RETURN;
 END IF;
 IF length(f)-length(replace(f,needle,''))<>length(needle) THEN RAISE EXCEPTION 'RX04_ROUTE_PREIMAGE_DRIFT'; END IF;
 EXECUTE replace(f,needle,replacement);
END $route$;
DO $$ BEGIN
 IF has_schema_privilege('vault_macro02_worker','vault_macro02_private','CREATE') THEN RAISE EXCEPTION 'RX04_UNEXPECTED_WORKER_CREATE'; END IF;
END $$;
-- Existing worker has SELECT(id,user_id,person_id) and account-restricted
-- RLS on documents. Extend only the columns needed to validate this exact
-- relation; no document insert/update/delete or new public RPC privilege.
GRANT SELECT(category_id,type,entidade_tipo,entidade_id,metadata,attachments) ON public.documents TO vault_macro02_worker;
-- FOR SHARE conflicts with a non-key document update. The worker has no
-- UPDATE privilege, so limit row locking to this private, non-writing helper.
CREATE OR REPLACE FUNCTION vault_macro02_private.rx04_lock_document(doc uuid,person uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $lock$
BEGIN
 PERFORM 1 FROM public.documents d WHERE d.id=doc AND d.person_id=person
  AND d.user_id=auth.uid() FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'RX04_CURRENT_DOCUMENT_RELATION'; END IF;
END $lock$;
REVOKE ALL ON FUNCTION vault_macro02_private.rx04_lock_document(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION vault_macro02_private.rx04_lock_document(uuid,uuid) TO vault_macro02_worker;
GRANT CREATE ON SCHEMA vault_macro02_private TO vault_macro02_worker;
SET LOCAL ROLE vault_macro02_worker;
DO $writer$
DECLARE
 f text:=pg_get_functiondef('vault_macro02_private.commit_metadata_r5(jsonb)'::regprocedure);
 needle text:=$old$ -- Dependency order: delete children first; create parents first. Ordinary$old$;
 replacement text:=$new$ -- RX04_CURRENT_POINTER_LAB: existing receipt replay above is deliberately
 -- unaffected by later document edits. A new mixed edit must prove the exact
 -- new prescription relation, not merely document presence in the account.
 PERFORM vault_macro02_private.rx04_lock_document((m->'after'->>'document_id')::uuid,(m->'after'->>'person_id')::uuid)
 FROM jsonb_array_elements(p_intent->'changes') m
 WHERE m->>'kind'='medication-metadata'
 AND m->'before'->'document_id' IS DISTINCT FROM m->'after'->'document_id'
 AND m->'after'->>'document_id' IS NOT NULL
 ORDER BY m->'after'->>'document_id';
 IF EXISTS(
  SELECT 1 FROM jsonb_array_elements(p_intent->'changes') m
   CROSS JOIN jsonb_array_elements(p_intent->'changes') rx
   WHERE m->>'kind'='medication-metadata' AND rx->>'kind'='prescription-edit'
    AND m->'before'->'document_id' IS DISTINCT FROM m->'after'->'document_id'
    AND m->'after'->>'document_id' IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM public.documents d
     WHERE d.id=(m->'after'->>'document_id')::uuid
      AND d.user_id=uid AND d.person_id=(m->'after'->>'person_id')::uuid
      AND d.category_id='saude' AND d.type='receita'
      AND d.entidade_tipo='medicamento' AND d.entidade_id=m->'after'->>'id'
      AND d.metadata->>'medicamento_id'=m->'after'->>'id'
      AND d.metadata->>'dosage'=m->'after'->>'dosagem'
      AND d.metadata->>'prescription_date'=rx->'after'->>'data'
      AND (rx->'after'->>'anexo_url' IS NULL OR EXISTS(
       SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(d.attachments)='array' THEN d.attachments ELSE '[]'::jsonb END) AS rx04_attachment(value)
       WHERE rx04_attachment.value->>'url'=rx->'after'->>'anexo_url'))
    )
 ) THEN RAISE EXCEPTION 'RX04_CURRENT_DOCUMENT_RELATION'; END IF;
 -- A shared old pointer is ambiguous, including an unattached same-day
 -- receipt. Preserve both facts rather than choosing one implicitly.
 IF EXISTS(
  SELECT 1 FROM jsonb_array_elements(p_intent->'changes') m
  CROSS JOIN jsonb_array_elements(p_intent->'changes') rx
  WHERE m->>'kind'='medication-metadata' AND rx->>'kind'='prescription-edit'
   AND m->'before'->'document_id' IS DISTINCT FROM m->'after'->'document_id'
   AND EXISTS(SELECT 1 FROM public.renovacoes other
    WHERE other.user_id=uid AND other.person_id=(rx->'before'->>'person_id')::uuid
     AND other.medicamento_id=(rx->'before'->>'medicamento_id')::uuid AND other.id<>(rx->'before'->>'id')::uuid
     AND ((rx->'before'->>'document_id' IS NOT NULL AND other.document_id=(rx->'before'->>'document_id')::uuid)
       OR (rx->'before'->>'document_id' IS NULL AND other.document_id IS NULL AND other.data=(rx->'before'->>'data')::date)))
 ) THEN RAISE EXCEPTION 'RX04_CURRENT_DOCUMENT_AMBIGUOUS'; END IF;
 -- Dependency order: delete children first; create parents first. Ordinary$new$;
BEGIN
 IF strpos(f,'RX04_CURRENT_POINTER_LAB')>0 THEN
  IF strpos(f,replacement)=0 THEN RAISE EXCEPTION 'RX04_WRITER_DRIFT'; END IF;
  RETURN;
 END IF;
 IF length(f)-length(replace(f,needle,''))<>length(needle) THEN RAISE EXCEPTION 'RX04_WRITER_PREIMAGE_DRIFT'; END IF;
 EXECUTE replace(f,needle,replacement);
END $writer$;
RESET ROLE;
REVOKE CREATE ON SCHEMA vault_macro02_private FROM vault_macro02_worker;
DO $$ BEGIN
 IF has_schema_privilege('vault_macro02_worker','vault_macro02_private','CREATE')
 OR has_any_column_privilege('vault_macro02_worker','public.documents','INSERT,UPDATE')
 OR has_table_privilege('vault_macro02_worker','public.documents','DELETE,TRUNCATE')
 OR NOT (SELECT pg_get_userbyid(proowner)='vault_macro02_worker' AND prosecdef
    AND NOT has_function_privilege('anon',oid,'EXECUTE')
    AND has_function_privilege('authenticated',oid,'EXECUTE')
    AND strpos(pg_get_functiondef(oid),'RX04_CURRENT_POINTER_LAB')>0
    FROM pg_proc WHERE oid='vault_macro02_private.commit_metadata_r5(jsonb)'::regprocedure)
 THEN RAISE EXCEPTION 'RX04_ACL_OR_BODY'; END IF;
END $$;
-- Compatibility marker for this isolated candidate only. It is not a grant
-- to write and must not be installed in production before the concurrency
-- and deployment gates. No SECURITY DEFINER or access to clinical rows.
CREATE OR REPLACE FUNCTION public.vault_macro02_rx04_contract_v1() RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE jsonb_build_object('contract','rx04-current-pointer-v1','account_id',auth.uid()) END
$$;
REVOKE ALL ON FUNCTION public.vault_macro02_rx04_contract_v1() FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.vault_macro02_rx04_contract_v1() TO authenticated;
COMMIT;
