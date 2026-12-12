\set ON_ERROR_STOP on
DO $$ BEGIN IF current_database()<>'vault_rx04_atomic_lab' OR current_setting('vault.rx04_lab',true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION 'RX04_ISOLATED_LAB_REQUIRED'; END IF; END $$;
CREATE ROLE authenticated NOLOGIN;
GRANT authenticated TO rx04_cas_lab_actor;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT current_setting('vault.rx04_account')::uuid $$;
GRANT USAGE ON SCHEMA auth TO authenticated;
\ir ../../sql/migration-candidates/20261212_rx04_document_update.sql
BEGIN;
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
 PERFORM set_config('vault.rx04_account',public.lab_id(999)::text,true);
 BEGIN
  PERFORM public.vault_rx04_update_document(b,a);
  RAISE EXCEPTION 'foreign replay accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
ROLLBACK;
