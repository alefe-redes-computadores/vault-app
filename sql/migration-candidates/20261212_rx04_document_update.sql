-- Independent review required before deployment. FK protection precedes RPC.
BEGIN;
DO $guard$
DECLARE x record; actual text; target regclass; old_definition text; new_definition text;
BEGIN
 LOCK TABLE public.documents,public.medicamentos,public.renovacoes,public.exames,public.consultas,public.cirurgias,public.fornecimento_documentos IN ACCESS EXCLUSIVE MODE;
 IF (SELECT count(*) FROM pg_constraint WHERE contype='f' AND confrelid='public.documents'::regclass)<>6 THEN RAISE EXCEPTION 'RX04_FK_INVENTORY_DRIFT'; END IF;
 FOR x IN SELECT * FROM (VALUES
 ('medicamentos','medicamentos_document_id_fkey','FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL'),
 ('renovacoes','renovacoes_document_id_fkey','FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL'),
 ('exames','exames_document_id_fkey','FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL'),
 ('consultas','consultas_document_id_fkey','FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL'),
 ('cirurgias','cirurgias_document_id_fkey','FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL'),
 ('fornecimento_documentos','fornecimento_documentos_document_id_user_id_person_id_fkey','FOREIGN KEY (document_id, user_id, person_id) REFERENCES documents(id, user_id, person_id) ON DELETE CASCADE')
 ) AS items(table_name,constraint_name,definition) LOOP
  target:=to_regclass('public.'||x.table_name);
  old_definition:=x.definition;
  new_definition:=regexp_replace(old_definition,' ON DELETE (SET NULL|CASCADE)$','') ||
    CASE WHEN x.table_name='fornecimento_documentos' THEN ' DEFERRABLE INITIALLY DEFERRED' ELSE '' END;
  SELECT pg_get_constraintdef(oid) INTO actual FROM pg_constraint WHERE conrelid=target AND conname=x.constraint_name AND contype='f' AND confrelid='public.documents'::regclass AND convalidated;
  IF actual=new_definition THEN CONTINUE; END IF;
  IF actual IS DISTINCT FROM old_definition THEN RAISE EXCEPTION 'RX04_FK_PREIMAGE_DRIFT: %',x.constraint_name; END IF;
  EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I, ADD CONSTRAINT %I %s',x.table_name,x.constraint_name,x.constraint_name,new_definition);
 END LOOP;
 IF (SELECT count(*) FROM pg_constraint WHERE contype='f' AND confrelid='public.documents'::regclass AND confdeltype='a' AND convalidated AND NOT condeferrable)<>5
 OR NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.fornecimento_documentos'::regclass AND conname='fornecimento_documentos_document_id_user_id_person_id_fkey' AND confrelid='public.documents'::regclass AND confdeltype='a' AND convalidated AND condeferrable AND condeferred)
 THEN RAISE EXCEPTION 'RX04_FK_POSTIMAGE'; END IF;
END $guard$;
CREATE FUNCTION public.vault_rx04_update_document(p_before jsonb,p_after jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $fn$
DECLARE
 b public.documents%ROWTYPE;
 a public.documents%ROWTYPE;
 actual public.documents%ROWTYPE;
 required text[]:=ARRAY['id','user_id','person_id','category_id','type','title','description','metadata','attachments','is_favorite','vault_id','hospital_id','medico_id','entidade_tipo','entidade_id','created_at','updated_at'];
BEGIN
 IF jsonb_typeof(p_before) IS DISTINCT FROM 'object' OR jsonb_typeof(p_after) IS DISTINCT FROM 'object'
 OR NOT (p_before ?& required) OR NOT (p_after ?& required)
 OR (SELECT count(*) FROM jsonb_object_keys(p_before))<>17 OR (SELECT count(*) FROM jsonb_object_keys(p_after))<>17
 THEN RAISE EXCEPTION 'RX04_CAS_COMPLETE_IMAGES_REQUIRED' USING ERRCODE='22023'; END IF;
 b:=jsonb_populate_record(NULL::public.documents,p_before);
 a:=jsonb_populate_record(NULL::public.documents,p_after);
 IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM b.user_id THEN RAISE EXCEPTION 'RX04_ACCOUNT' USING ERRCODE='42501'; END IF;
 IF b.id IS NULL OR b.user_id IS NULL OR b.person_id IS NULL OR b.title IS NULL OR a.title IS NULL
 OR ROW(b.id,b.user_id,b.person_id,b.created_at) IS DISTINCT FROM ROW(a.id,a.user_id,a.person_id,a.created_at)
 OR b.updated_at IS NULL OR a.updated_at IS NULL OR a.updated_at<=b.updated_at
 THEN RAISE EXCEPTION 'RX04_CAS_IDENTITY_OR_REVISION' USING ERRCODE='22023'; END IF;
 -- Typed images normalize timestamptz and JSONB; NULL remains distinct
 -- from empty object/array. The locked row is the only remote preimage.
 SELECT * INTO actual FROM public.documents d WHERE d.id=b.id AND d.user_id=b.user_id AND d.person_id=b.person_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'RX04_CAS_SCOPE_OR_ABSENT' USING ERRCODE='42501'; END IF;
 -- Exact present postimage can recover a lost response without a rewrite.
 -- This is a current-image observation, not an immutable historical receipt.
 IF to_jsonb(actual)=to_jsonb(a) THEN RETURN to_jsonb(actual); END IF;
 IF to_jsonb(actual) IS DISTINCT FROM to_jsonb(b) THEN RAISE EXCEPTION 'RX04_CAS_STALE_PREIMAGE' USING ERRCODE='40001'; END IF;
 UPDATE public.documents d SET category_id=a.category_id,type=a.type,title=a.title,description=a.description,
 metadata=a.metadata,attachments=a.attachments,is_favorite=a.is_favorite,vault_id=a.vault_id,hospital_id=a.hospital_id,
 medico_id=a.medico_id,entidade_tipo=a.entidade_tipo,entidade_id=a.entidade_id,updated_at=a.updated_at
 WHERE d.id=b.id AND d.user_id=b.user_id AND d.person_id=b.person_id RETURNING * INTO actual;
 IF NOT FOUND OR to_jsonb(actual) IS DISTINCT FROM to_jsonb(a) THEN RAISE EXCEPTION 'RX04_CAS_POSTIMAGE' USING ERRCODE='40001'; END IF;
 RETURN to_jsonb(actual);
END $fn$;
REVOKE ALL ON FUNCTION public.vault_rx04_update_document(jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vault_rx04_update_document(jsonb,jsonb) TO authenticated;
-- Serialize identity changes with FK assignment. A label or favorite edit
-- does not alter the evidence used by a prescription link.
CREATE FUNCTION public.vault_rx04_identity_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
BEGIN
 IF ROW(OLD.id,OLD.user_id,OLD.person_id,OLD.created_at) IS DISTINCT FROM
    ROW(NEW.id,NEW.user_id,NEW.person_id,NEW.created_at) THEN
   RAISE EXCEPTION 'RX04_IMMUTABLE_OWNER' USING ERRCODE='23514';
 END IF;
 IF ROW(OLD.category_id,OLD.type,OLD.entidade_tipo,OLD.entidade_id,OLD.vault_id,
        OLD.metadata->>'medicamento_id',OLD.metadata->>'dosage',OLD.metadata->>'prescription_date')
 IS DISTINCT FROM
    ROW(NEW.category_id,NEW.type,NEW.entidade_tipo,NEW.entidade_id,NEW.vault_id,
        NEW.metadata->>'medicamento_id',NEW.metadata->>'dosage',NEW.metadata->>'prescription_date')
 OR (OLD.type='receita' AND EXISTS(
   SELECT value->>'url' FROM jsonb_array_elements(CASE WHEN jsonb_typeof(OLD.attachments)='array' THEN OLD.attachments ELSE '[]'::jsonb END)
   EXCEPT SELECT value->>'url' FROM jsonb_array_elements(CASE WHEN jsonb_typeof(NEW.attachments)='array' THEN NEW.attachments ELSE '[]'::jsonb END)
 )) THEN
  PERFORM 1 FROM public.documents WHERE id=OLD.id FOR UPDATE;
  IF EXISTS(SELECT FROM public.medicamentos WHERE document_id=OLD.id)
   OR EXISTS(SELECT FROM public.renovacoes WHERE document_id=OLD.id)
   OR EXISTS(SELECT FROM public.exames WHERE document_id=OLD.id)
   OR EXISTS(SELECT FROM public.consultas WHERE document_id=OLD.id)
   OR EXISTS(SELECT FROM public.cirurgias WHERE document_id=OLD.id)
   OR EXISTS(SELECT FROM public.fornecimento_documentos WHERE document_id=OLD.id)
  THEN RAISE EXCEPTION 'RX04_LINKED_IDENTITY' USING ERRCODE='23503'; END IF;
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION public.vault_rx04_identity_guard() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER vault_rx04_identity_guard BEFORE UPDATE ON public.documents
 FOR EACH ROW EXECUTE FUNCTION public.vault_rx04_identity_guard();

-- Only the delete trigger can write a receipt. No document content is retained.
CREATE TABLE public.vault_rx04_delete_receipts(
 user_id uuid NOT NULL,person_id uuid NOT NULL REFERENCES public.persons(id) ON DELETE CASCADE,
 document_id uuid NOT NULL, fingerprint bytea NOT NULL,
 PRIMARY KEY(user_id,person_id,document_id,fingerprint));
ALTER TABLE public.vault_rx04_delete_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vault_rx04_delete_receipts FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.vault_rx04_delete_receipts TO authenticated;
CREATE POLICY rx04_owner_read ON public.vault_rx04_delete_receipts FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE FUNCTION public.vault_rx04_deleted() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path=pg_catalog SET timezone='UTC' AS $fn$
BEGIN
 IF OLD.person_id IS NOT NULL AND OLD.user_id=auth.uid() AND EXISTS(
   SELECT FROM public.persons WHERE id=OLD.person_id AND user_id=OLD.user_id) THEN
   INSERT INTO public.vault_rx04_delete_receipts VALUES
   (OLD.user_id,OLD.person_id,OLD.id,sha256(convert_to(to_jsonb(OLD)::text,'UTF8'))) ON CONFLICT DO NOTHING;
 END IF;
 RETURN OLD;
END $fn$;
REVOKE ALL ON FUNCTION public.vault_rx04_deleted() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER vault_rx04_deleted AFTER DELETE ON public.documents FOR EACH ROW EXECUTE FUNCTION public.vault_rx04_deleted();
CREATE FUNCTION public.vault_rx04_delete_document(p_before jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
 SET search_path=pg_catalog SET timezone='UTC' AS $fn$
DECLARE b public.documents%ROWTYPE; actual public.documents%ROWTYPE;
BEGIN
 b:=jsonb_populate_record(NULL::public.documents,p_before);
 IF auth.uid() IS NULL OR b.user_id IS DISTINCT FROM auth.uid() OR b.person_id IS NULL OR b.id IS NULL
 OR b.updated_at IS NULL OR NOT (p_before ?& ARRAY(SELECT jsonb_object_keys(to_jsonb(b))))
 THEN RAISE EXCEPTION 'RX04_DELETE_SCOPE' USING ERRCODE='42501'; END IF;
 SELECT * INTO actual FROM public.documents WHERE id=b.id AND user_id=b.user_id AND person_id=b.person_id FOR UPDATE;
 IF FOUND THEN
   IF to_jsonb(actual) IS DISTINCT FROM to_jsonb(b) THEN RAISE EXCEPTION 'RX04_DELETE_STALE' USING ERRCODE='40001'; END IF;
   DELETE FROM public.documents WHERE id=b.id AND user_id=b.user_id AND person_id=b.person_id;
   IF NOT FOUND THEN RAISE EXCEPTION 'RX04_DELETE_DENIED' USING ERRCODE='42501'; END IF;
 END IF;
 IF NOT EXISTS(SELECT FROM public.vault_rx04_delete_receipts WHERE user_id=b.user_id AND person_id=b.person_id
   AND document_id=b.id AND fingerprint=sha256(convert_to(to_jsonb(b)::text,'UTF8')))
 THEN RAISE EXCEPTION 'RX04_DELETE_UNVERIFIED' USING ERRCODE='40001'; END IF;
 RETURN jsonb_build_object('id',b.id,'user_id',b.user_id,'person_id',b.person_id);
END $fn$;
REVOKE ALL ON FUNCTION public.vault_rx04_delete_document(jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vault_rx04_delete_document(jsonb) TO authenticated;
-- Supabase public-schema default ACLs can grant explicit privileges even
-- after revoking PUBLIC. Assert effective permissions before committing.
DO $acl$
DECLARE role_name text; signature text;
BEGIN
 FOREACH role_name IN ARRAY ARRAY['anon','service_role'] LOOP
  FOREACH signature IN ARRAY ARRAY['public.vault_rx04_update_document(jsonb,jsonb)','public.vault_rx04_delete_document(jsonb)','public.vault_rx04_identity_guard()','public.vault_rx04_deleted()'] LOOP
   IF has_function_privilege(role_name,signature,'EXECUTE') THEN RAISE EXCEPTION 'RX04_UNEXPECTED_EXECUTE'; END IF;
  END LOOP;
  IF has_table_privilege(role_name,'public.vault_rx04_delete_receipts','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN') THEN RAISE EXCEPTION 'RX04_UNEXPECTED_RECEIPT_ACCESS'; END IF;
 END LOOP;
 IF NOT has_function_privilege('authenticated','public.vault_rx04_update_document(jsonb,jsonb)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.vault_rx04_delete_document(jsonb)','EXECUTE')
 OR has_function_privilege('authenticated','public.vault_rx04_identity_guard()','EXECUTE')
 OR has_function_privilege('authenticated','public.vault_rx04_deleted()','EXECUTE')
 OR NOT has_table_privilege('authenticated','public.vault_rx04_delete_receipts','SELECT')
 OR has_table_privilege('authenticated','public.vault_rx04_delete_receipts','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
 THEN RAISE EXCEPTION 'RX04_AUTHENTICATED_ACL'; END IF;
END $acl$;
COMMIT;
