-- RX04 release envelope, pending productive prerequisites. Original certified bodies retained from e32d8d29.
-- NO marker in this transaction. No storage.objects DML. No production data snapshots are embedded.
BEGIN;
SET LOCAL search_path=public,pg_catalog;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';
DO $preflight$
DECLARE item record;
BEGIN
 IF to_regrole('vault_rx04_document_writer') IS NOT NULL OR to_regnamespace('vault_rx04_private') IS NOT NULL
 OR to_regclass('public.vault_rx04_delete_receipts') IS NOT NULL OR to_regprocedure('public.vault_macro02_rx04_contract_v1()') IS NOT NULL
 THEN RAISE EXCEPTION 'RX04_ACTIVATION_PREEXISTING'; END IF;
 FOR item IN SELECT * FROM (VALUES
 ('vault_macro02_private.actor_uid()','0c84d0976068569a89e9f1a0d06d4044'),
 ('vault_macro02_private.cutover_lock_r5(uuid,boolean,boolean)','84e4e93b51d92ef7d9fa4352955af6b4'),
 ('vault_macro02_private.cutover_guard_r3()','eac80362e0d50a726e4282eb93cc84a6'),
 ('vault_macro02_private.metadata_route_r4(jsonb)','5fa221855dca3e63e482e282b1826050'),
 ('vault_macro02_private.commit_metadata_r5(jsonb)','21d7a0b249d4d2f21f88a26bea57c8ab')
 ) AS entries(sig,fingerprint) LOOP
 IF md5(pg_get_functiondef(to_regprocedure(item.sig))) IS DISTINCT FROM item.fingerprint THEN RAISE EXCEPTION 'RX04_PREIMAGE_DRIFT: %',item.sig; END IF;
 END LOOP;
 IF (SELECT md5(string_agg(concat_ws('|',policyname,cmd,permissive,roles::text,qual,with_check),E'\n' ORDER BY policyname)) FROM pg_policies WHERE schemaname='storage' AND tablename='objects') IS DISTINCT FROM 'ab3379032ca4ca0934ef2d12f809d012'
 OR (SELECT md5(string_agg(concat_ws('|',policyname,cmd,permissive,roles::text,qual,with_check),E'\n' ORDER BY policyname)) FROM pg_policies WHERE schemaname='public' AND tablename='documents') IS DISTINCT FROM '6d52688cc30e0d4d4ee9f1929b5a9d63'
 THEN RAISE EXCEPTION 'RX04_POLICY_PREIMAGE_DRIFT'; END IF;
 IF has_schema_privilege('authenticated','public','CREATE') OR has_schema_privilege('anon','public','CREATE') THEN RAISE EXCEPTION 'RX04_PUBLIC_CREATE_DRIFT'; END IF;
END $preflight$;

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

-- BEGIN MIXED VERSION OVERLAY
-- RX04 protected mixed-version fence: no new business writer; the reviewed CAS bodies run under a restricted NOLOGIN role.
CREATE ROLE vault_rx04_document_writer NOLOGIN NOINHERIT NOBYPASSRLS;
GRANT vault_rx04_document_writer TO postgres;
CREATE SCHEMA vault_rx04_private;
REVOKE ALL ON SCHEMA vault_rx04_private FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA vault_rx04_private TO authenticated,vault_rx04_document_writer;
GRANT USAGE ON SCHEMA public,vault_macro02_private TO vault_rx04_document_writer;
GRANT EXECUTE ON FUNCTION vault_macro02_private.actor_uid(),vault_macro02_private.cutover_lock_r5(uuid,boolean,boolean) TO vault_rx04_document_writer;
GRANT SELECT ON public.documents TO vault_rx04_document_writer;
GRANT UPDATE(category_id,type,title,description,metadata,attachments,is_favorite,vault_id,hospital_id,medico_id,entidade_tipo,entidade_id,updated_at) ON public.documents TO vault_rx04_document_writer;
GRANT DELETE ON public.documents TO vault_rx04_document_writer;
GRANT SELECT(id,user_id) ON public.persons TO vault_rx04_document_writer;
GRANT SELECT ON public.vault_rx04_delete_receipts TO vault_rx04_document_writer;
CREATE POLICY rx04_writer_scope ON public.documents AS RESTRICTIVE FOR ALL TO vault_rx04_document_writer
USING(user_id=vault_macro02_private.actor_uid() AND EXISTS(SELECT FROM public.persons p WHERE p.id=person_id AND p.user_id=vault_macro02_private.actor_uid()))
WITH CHECK(user_id=vault_macro02_private.actor_uid() AND EXISTS(SELECT FROM public.persons p WHERE p.id=person_id AND p.user_id=vault_macro02_private.actor_uid()));
CREATE POLICY rx04_writer_receipt_read ON public.vault_rx04_delete_receipts FOR SELECT TO vault_rx04_document_writer USING(user_id=vault_macro02_private.actor_uid());
DO $move$
DECLARE sig text; f text;
BEGIN
 FOREACH sig IN ARRAY ARRAY['vault_rx04_update_document(jsonb,jsonb)','vault_rx04_delete_document(jsonb)'] LOOP
  f:=pg_get_functiondef(('public.'||sig)::regprocedure);
  IF position('SECURITY DEFINER' in f)>0 OR position('auth.uid()' in f)=0 THEN RAISE EXCEPTION 'RX04_FUNCTION_PREIMAGE'; END IF;
  EXECUTE 'ALTER FUNCTION public.'||sig||' SET SCHEMA vault_rx04_private';
  f:=pg_get_functiondef(('vault_rx04_private.'||sig)::regprocedure);
  EXECUTE replace(f,'auth.uid()','vault_macro02_private.actor_uid()');
  EXECUTE 'ALTER FUNCTION vault_rx04_private.'||sig||' SECURITY DEFINER';
  EXECUTE 'REVOKE ALL ON FUNCTION vault_rx04_private.'||sig||' FROM PUBLIC,anon,authenticated,service_role';
  EXECUTE 'GRANT EXECUTE ON FUNCTION vault_rx04_private.'||sig||' TO authenticated';
 END LOOP;
END $move$;
GRANT CREATE ON SCHEMA vault_rx04_private TO vault_rx04_document_writer;
ALTER FUNCTION vault_rx04_private.vault_rx04_update_document(jsonb,jsonb) OWNER TO vault_rx04_document_writer;
ALTER FUNCTION vault_rx04_private.vault_rx04_delete_document(jsonb) OWNER TO vault_rx04_document_writer;
REVOKE CREATE ON SCHEMA vault_rx04_private FROM vault_rx04_document_writer;
CREATE FUNCTION public.vault_rx04_update_document(p_before jsonb,p_after jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS 'SELECT vault_rx04_private.vault_rx04_update_document($1,$2)';
CREATE FUNCTION public.vault_rx04_delete_document(p_before jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS 'SELECT vault_rx04_private.vault_rx04_delete_document($1)';
REVOKE ALL ON FUNCTION public.vault_rx04_update_document(jsonb,jsonb),public.vault_rx04_delete_document(jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vault_rx04_update_document(jsonb,jsonb),public.vault_rx04_delete_document(jsonb) TO authenticated;
CREATE FUNCTION vault_rx04_private.document_write_fence() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fence$
BEGIN IF current_user IN ('authenticated','anon') THEN RAISE EXCEPTION 'RX04_TRANSITION_LEGACY_WRITE' USING ERRCODE='42501'; END IF; RETURN NULL; END $fence$;
REVOKE ALL ON FUNCTION vault_rx04_private.document_write_fence() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER rx04_transition_write_fence BEFORE UPDATE OR DELETE ON public.documents FOR EACH STATEMENT EXECUTE FUNCTION vault_rx04_private.document_write_fence();

-- Deny physical removal/overwrite from legacy clients without denying INSERT/SELECT or changing avatar/private bucket policies.
CREATE POLICY rx04_retain_legacy_delete ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated,anon USING(bucket_id NOT IN ('vault-attachments','saude','documents'));
CREATE POLICY rx04_retain_legacy_update ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated,anon USING(bucket_id NOT IN ('vault-attachments','saude','documents')) WITH CHECK(bucket_id NOT IN ('vault-attachments','saude','documents'));

-- END MIXED VERSION OVERLAY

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
-- Verify actual effective authority; marker remains absent.
DO $postflight$
DECLARE role_id oid; sig text;
BEGIN
 SELECT oid INTO STRICT role_id FROM pg_roles WHERE rolname='vault_rx04_document_writer' AND NOT rolcanlogin AND NOT rolinherit AND NOT rolbypassrls AND NOT rolsuper AND NOT rolcreaterole AND NOT rolcreatedb;
 IF pg_has_role('authenticated',role_id,'MEMBER') OR pg_has_role('anon',role_id,'MEMBER') OR pg_has_role('authenticator',role_id,'MEMBER')
 OR has_schema_privilege(role_id,'vault_rx04_private','CREATE') OR has_schema_privilege(role_id,'public','CREATE') OR has_schema_privilege(role_id,'vault_macro02_private','CREATE')
 OR has_table_privilege(role_id,'public.vault_rx04_delete_receipts','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
 OR has_any_column_privilege(role_id,'public.documents','INSERT') OR has_table_privilege(role_id,'public.documents','TRUNCATE')
 THEN RAISE EXCEPTION 'RX04_ROLE_BOUNDARY'; END IF;
 FOREACH sig IN ARRAY ARRAY['vault_rx04_update_document(jsonb,jsonb)','vault_rx04_delete_document(jsonb)'] LOOP
 IF NOT EXISTS(SELECT FROM pg_proc WHERE oid=('vault_rx04_private.'||sig)::regprocedure AND proowner=role_id AND prosecdef)
 OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=('public.'||sig)::regprocedure AND NOT prosecdef)
 OR NOT has_function_privilege('authenticated','public.'||sig,'EXECUTE')
 OR has_function_privilege('anon','public.'||sig,'EXECUTE') OR has_function_privilege('service_role','public.'||sig,'EXECUTE')
 OR has_function_privilege('anon','vault_rx04_private.'||sig,'EXECUTE') OR has_function_privilege('service_role','vault_rx04_private.'||sig,'EXECUTE')
 THEN RAISE EXCEPTION 'RX04_RPC_BOUNDARY'; END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname IN ('rx04_retain_legacy_delete','rx04_retain_legacy_update') AND permissive='RESTRICTIVE')<>2
 OR NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid='public.documents'::regclass AND tgname='rx04_transition_write_fence' AND tgenabled='O')
 OR to_regprocedure('public.vault_macro02_rx04_contract_v1()') IS NOT NULL
 THEN RAISE EXCEPTION 'RX04_TRANSITION_POSTIMAGE'; END IF;
END $postflight$;
COMMIT;
