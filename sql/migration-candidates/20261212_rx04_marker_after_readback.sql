-- RX04 terminal marker. APPLY ONLY after the protected release migration is recorded,
-- full production catalog readback is verified and the independent productive gate accepts
-- exact deployed function bodies, role/ACL and storage retention. Not a standalone activation.
BEGIN;
SET LOCAL search_path=public,pg_catalog;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
DO $marker_gate$
DECLARE rid oid; sig text;
BEGIN
 IF to_regprocedure('public.vault_macro02_rx04_contract_v1()') IS NOT NULL THEN RAISE EXCEPTION 'RX04_MARKER_ALREADY_EXISTS'; END IF;
 SELECT oid INTO STRICT rid FROM pg_roles WHERE rolname='vault_rx04_document_writer' AND NOT rolcanlogin AND NOT rolinherit AND NOT rolbypassrls AND NOT rolsuper;
 IF pg_has_role('authenticated',rid,'MEMBER') OR pg_has_role('anon',rid,'MEMBER') OR pg_has_role('authenticator',rid,'MEMBER')
 OR has_schema_privilege(rid,'vault_rx04_private','CREATE') OR has_schema_privilege(rid,'public','CREATE') OR has_schema_privilege(rid,'vault_macro02_private','CREATE')
 OR to_regclass('public.vault_rx04_delete_receipts') IS NULL
 OR has_table_privilege(rid,'public.vault_rx04_delete_receipts','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
 OR NOT EXISTS(SELECT FROM pg_class WHERE oid='public.vault_rx04_delete_receipts'::regclass AND relrowsecurity)
 OR (SELECT count(*) FROM pg_constraint WHERE contype='f' AND confrelid='public.documents'::regclass AND confdeltype='a' AND convalidated AND NOT condeferrable)<>5
 OR NOT EXISTS(SELECT FROM pg_constraint WHERE conrelid='public.fornecimento_documentos'::regclass AND conname='fornecimento_documentos_document_id_user_id_person_id_fkey' AND confrelid='public.documents'::regclass AND confdeltype='a' AND convalidated AND condeferrable AND condeferred)
 OR NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid='public.documents'::regclass AND tgname='rx04_transition_write_fence' AND tgenabled='O')
 OR NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid='public.documents'::regclass AND tgname='vault_rx04_identity_guard' AND tgenabled='O')
 OR NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid='public.documents'::regclass AND tgname='vault_rx04_deleted' AND tgenabled='O')
 OR (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname IN ('rx04_retain_legacy_delete','rx04_retain_legacy_update') AND permissive='RESTRICTIVE')<>2
 OR strpos(pg_get_functiondef('vault_macro02_private.metadata_route_r4(jsonb)'::regprocedure),'RX04_CURRENT_POINTER_LAB')=0
 OR strpos(pg_get_functiondef('vault_macro02_private.commit_metadata_r5(jsonb)'::regprocedure),'RX04_CURRENT_POINTER_LAB')=0
 OR NOT EXISTS(SELECT FROM pg_proc WHERE oid='vault_macro02_private.commit_metadata_r5(jsonb)'::regprocedure AND pg_get_userbyid(proowner)='vault_macro02_worker' AND prosecdef)
 OR has_schema_privilege('vault_macro02_worker','vault_macro02_private','CREATE')
 OR has_any_column_privilege('vault_macro02_worker','public.documents','INSERT,UPDATE')
 OR has_table_privilege('vault_macro02_worker','public.documents','DELETE,TRUNCATE')
 THEN RAISE EXCEPTION 'RX04_MARKER_PRECONDITION'; END IF;
 FOREACH sig IN ARRAY ARRAY['vault_rx04_update_document(jsonb,jsonb)','vault_rx04_delete_document(jsonb)'] LOOP
 IF NOT EXISTS(SELECT FROM pg_proc WHERE oid=('vault_rx04_private.'||sig)::regprocedure AND proowner=rid AND prosecdef)
 OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=('public.'||sig)::regprocedure AND NOT prosecdef)
 OR NOT has_function_privilege('authenticated','public.'||sig,'EXECUTE')
 OR has_function_privilege('anon','public.'||sig,'EXECUTE') OR has_function_privilege('service_role','public.'||sig,'EXECUTE')
 OR has_function_privilege('anon','vault_rx04_private.'||sig,'EXECUTE') OR has_function_privilege('service_role','vault_rx04_private.'||sig,'EXECUTE')
 THEN RAISE EXCEPTION 'RX04_MARKER_RPC_BOUNDARY'; END IF;
 END LOOP;
END $marker_gate$;
CREATE FUNCTION public.vault_macro02_rx04_contract_v1() RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE jsonb_build_object('contract','rx04-current-pointer-v1','account_id',auth.uid()) END
$$;
REVOKE ALL ON FUNCTION public.vault_macro02_rx04_contract_v1() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vault_macro02_rx04_contract_v1() TO authenticated;
DO $acl$
BEGIN
 IF NOT has_function_privilege('authenticated','public.vault_macro02_rx04_contract_v1()','EXECUTE') OR has_function_privilege('anon','public.vault_macro02_rx04_contract_v1()','EXECUTE') OR has_function_privilege('service_role','public.vault_macro02_rx04_contract_v1()','EXECUTE') THEN RAISE EXCEPTION 'RX04_MARKER_ACL'; END IF;
END $acl$;
COMMIT;
