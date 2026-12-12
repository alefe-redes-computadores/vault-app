\set ON_ERROR_STOP on
DO $$ BEGIN IF current_database()<>'vault_rx04_atomic_lab' OR current_setting('vault.rx04_lab',true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION 'RX04_ISOLATED_LAB_REQUIRED'; END IF; END $$;
SET ROLE rx04_cas_lab_actor;
SELECT set_config('vault.rx04_account',public.lab_id(2)::text,false),set_config('vault.rx04_person',public.lab_id(1)::text,false);
DO $test$
DECLARE b jsonb; a jsonb; actual jsonb; changed jsonb;
BEGIN
 SELECT to_jsonb(d) INTO b FROM public.documents d WHERE id=public.lab_id(70);
 a:=b||'{"title":"Synthetic edit","is_favorite":true,"updated_at":"2026-12-02T00:00:00Z"}'::jsonb;
 actual:=rx04_cas_lab.update_document(b,a);
 IF actual->>'title'<>'Synthetic edit' OR actual->'attachments' IS DISTINCT FROM b->'attachments' OR actual->'metadata' IS DISTINCT FROM b->'metadata' THEN RAISE EXCEPTION 'RX04_CAS_UNEXPECTED_EDIT'; END IF;
 -- Lost response: identical request recovers current exact postimage.
 IF rx04_cas_lab.update_document(b,a) IS DISTINCT FROM actual THEN RAISE EXCEPTION 'RX04_CAS_REPLAY'; END IF;
 BEGIN
  PERFORM rx04_cas_lab.update_document(b,b||'{"title":"Stale alternate","updated_at":"2026-12-03T00:00:00Z"}');
  RAISE EXCEPTION 'RX04_CAS_STALE_ACCEPTED';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN
  PERFORM rx04_cas_lab.update_document(actual- 'attachments',a);
  RAISE EXCEPTION 'RX04_CAS_INCOMPLETE_ACCEPTED';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM rx04_cas_lab.update_document(actual,actual||jsonb_build_object('person_id',public.lab_id(3),'updated_at','2026-12-03T00:00:00Z'));
  RAISE EXCEPTION 'RX04_CAS_MOVED_IDENTITY';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 changed:=rx04_cas_lab.update_document(actual,actual||'{"metadata":{"version":2},"updated_at":"2026-12-03T00:00:00Z"}');
 BEGIN
  PERFORM rx04_cas_lab.update_document(b,a);
  RAISE EXCEPTION 'RX04_CAS_REPLAY_OVERWROTE_LATER_EDIT';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 IF (SELECT to_jsonb(d) FROM public.documents d WHERE id=public.lab_id(70)) IS DISTINCT FROM changed THEN RAISE EXCEPTION 'RX04_CAS_LATER_EDIT_LOST'; END IF;
 PERFORM set_config('vault.rx04_account',public.lab_id(4)::text,false);
 PERFORM set_config('vault.rx04_person',public.lab_id(3)::text,false);
 BEGIN
  PERFORM rx04_cas_lab.update_document(b,a);
  RAISE EXCEPTION 'RX04_CAS_FOREIGN_ACCOUNT';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('vault.rx04_account',public.lab_id(2)::text,false);
 BEGIN
  PERFORM rx04_cas_lab.update_document(b,a);
  RAISE EXCEPTION 'RX04_CAS_FOREIGN_PERSON';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
RESET ROLE;
\echo RX04_DOCUMENT_CAS_IMAGES_REPLAY_RLS_LAB_PASS
