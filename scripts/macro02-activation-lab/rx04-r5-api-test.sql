\set ON_ERROR_STOP on
DO $$ BEGIN IF current_database()<>'vault_rx04_atomic_lab' OR current_setting('vault.rx04_lab',true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION 'RX04_ISOLATED_LAB_REQUIRED'; END IF; END $$;
CREATE ROLE authenticated NOLOGIN;
DO $roles$ BEGIN
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $roles$;
-- Reproduce the deployed public-schema explicit default ACLs (PG17).
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated,service_role;
GRANT authenticated TO rx04_cas_lab_actor;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT current_setting('vault.rx04_account')::uuid $$;
GRANT USAGE ON SCHEMA auth TO authenticated;
\ir ../../sql/migration-candidates/20261212_rx04_document_update.sql
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon,authenticated,service_role;
BEGIN;
DO $test_acl$
BEGIN
 IF has_function_privilege('anon','public.vault_rx04_update_document(jsonb,jsonb)','EXECUTE')
 OR has_function_privilege('service_role','public.vault_rx04_delete_document(jsonb)','EXECUTE')
 OR has_function_privilege('authenticated','public.vault_rx04_deleted()','EXECUTE')
 OR has_function_privilege('authenticated','public.vault_rx04_identity_guard()','EXECUTE')
 OR has_table_privilege('anon','public.vault_rx04_delete_receipts','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
 OR has_table_privilege('service_role','public.vault_rx04_delete_receipts','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
 OR has_table_privilege('authenticated','public.vault_rx04_delete_receipts','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
 OR NOT has_table_privilege('authenticated','public.vault_rx04_delete_receipts','SELECT')
 THEN RAISE EXCEPTION 'RX04_DEFAULT_ACL_REGRESSION'; END IF;
END $test_acl$;
GRANT DELETE ON public.documents TO rx04_cas_lab_actor;
CREATE POLICY rx04_lab_delete ON public.documents FOR DELETE TO rx04_cas_lab_actor
 USING (user_id=auth.uid() AND person_id::text=current_setting('vault.rx04_person',true));
INSERT INTO public.exames(id,user_id,person_id,document_id) VALUES(public.lab_id(995),public.lab_id(2),public.lab_id(1),public.lab_id(70));
SET LOCAL ROLE rx04_cas_lab_actor;
SELECT set_config('vault.rx04_account',public.lab_id(2)::text,true),set_config('vault.rx04_person',public.lab_id(1)::text,true);
DO $test$
DECLARE b jsonb; a jsonb;
BEGIN
 SELECT to_jsonb(d) INTO STRICT b FROM public.documents d WHERE id=public.lab_id(70);
 a:=b||jsonb_build_object('title','R5 synthetic edit','updated_at',(b->>'updated_at')::timestamptz+interval '1 second');
 IF public.vault_rx04_update_document(b,a) IS DISTINCT FROM a THEN RAISE EXCEPTION 'wrong ACK'; END IF;
 IF public.vault_rx04_update_document(b,a) IS DISTINCT FROM a THEN RAISE EXCEPTION 'wrong replay'; END IF;
 BEGIN
  PERFORM public.vault_rx04_update_document(b,a||'{"title":"conflict"}'::jsonb);
  RAISE EXCEPTION 'stale edit accepted';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN
  PERFORM public.vault_rx04_delete_document(b);
  RAISE EXCEPTION 'stale deletion accepted';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN
  UPDATE public.documents SET type='changed' WHERE id=public.lab_id(70);
  RAISE EXCEPTION 'linked identity changed';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 BEGIN
  PERFORM public.vault_rx04_delete_document(a);
  RAISE EXCEPTION 'linked deletion accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 PERFORM set_config('vault.rx04_account',public.lab_id(999)::text,true);
 BEGIN
  PERFORM public.vault_rx04_update_document(b,a);
  RAISE EXCEPTION 'foreign replay accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
RESET ROLE;
DELETE FROM public.exames WHERE id=public.lab_id(995);
SET LOCAL ROLE rx04_cas_lab_actor;
SELECT set_config('vault.rx04_account',public.lab_id(2)::text,true);
DO $test$
DECLARE b jsonb; ack jsonb;
BEGIN
 SELECT to_jsonb(d) INTO STRICT b FROM public.documents d WHERE id=public.lab_id(70);
 ack:=public.vault_rx04_delete_document(b);
 IF ack->>'id' IS DISTINCT FROM b->>'id' OR public.vault_rx04_delete_document(b) IS DISTINCT FROM ack THEN RAISE EXCEPTION 'delete replay failed'; END IF;
 BEGIN
  PERFORM public.vault_rx04_delete_document(b||'{"title":"other"}'::jsonb);
  RAISE EXCEPTION 'false receipt';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
END $test$;
ROLLBACK;
