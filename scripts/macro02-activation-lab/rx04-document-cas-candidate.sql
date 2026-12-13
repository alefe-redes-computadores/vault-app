\set ON_ERROR_STOP on
-- LAB ONLY: extend existing six-FK synthetic fixture with exact ACK column
-- names/types/nullability read from information_schema on 2026-12-12.
-- No production rows, API endpoint, migration, or client compatibility marker.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'vault_rx04_atomic_lab' OR current_setting('vault.rx04_lab',true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION 'RX04_ISOLATED_LAB_REQUIRED'; END IF;
END $$;
ALTER TABLE public.documents
 ADD COLUMN category_id text, ADD COLUMN type text,
 ADD COLUMN title text NOT NULL DEFAULT 'Synthetic',
 ADD COLUMN description text, ADD COLUMN metadata jsonb, ADD COLUMN attachments jsonb,
 ADD COLUMN is_favorite boolean, ADD COLUMN vault_id uuid, ADD COLUMN hospital_id uuid,
 ADD COLUMN medico_id uuid, ADD COLUMN created_at timestamptz, ADD COLUMN updated_at timestamptz,
 ADD COLUMN entidade_tipo text, ADD COLUMN entidade_id text;
ALTER TABLE public.documents ALTER COLUMN title DROP DEFAULT;
INSERT INTO public.persons VALUES(public.lab_id(1),public.lab_id(2));
INSERT INTO public.documents(id,user_id,person_id,title,category_id,type,metadata,attachments,is_favorite,created_at,updated_at,entidade_tipo,entidade_id)
VALUES(public.lab_id(70),public.lab_id(2),public.lab_id(1),'Synthetic original','prescriptions','receipt','{"version":1}','[{"url":"synthetic://original"}]',false,'2026-12-01T00:00:00Z','2026-12-01T00:00:00Z','medicamento','synthetic'),
(public.lab_id(71),public.lab_id(2),public.lab_id(1),'Synthetic race','prescriptions','receipt','{}','[]',false,'2026-12-01T00:00:00Z','2026-12-01T00:00:00Z','medicamento','synthetic');
-- Synthetic role/context is a laboratory substitute, NOT a production auth
-- implementation. The function itself uses invoker permissions and RLS.
CREATE ROLE rx04_cas_lab_actor NOLOGIN;
CREATE SCHEMA rx04_cas_lab;
REVOKE ALL ON SCHEMA rx04_cas_lab FROM PUBLIC;
GRANT USAGE ON SCHEMA rx04_cas_lab TO rx04_cas_lab_actor;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY rx04_lab_select ON public.documents FOR SELECT TO rx04_cas_lab_actor
 USING (user_id::text=current_setting('vault.rx04_account',true) AND person_id::text=current_setting('vault.rx04_person',true));
CREATE POLICY rx04_lab_update ON public.documents FOR UPDATE TO rx04_cas_lab_actor
 USING (user_id::text=current_setting('vault.rx04_account',true) AND person_id::text=current_setting('vault.rx04_person',true))
 WITH CHECK (user_id::text=current_setting('vault.rx04_account',true) AND person_id::text=current_setting('vault.rx04_person',true));
GRANT SELECT ON public.documents TO rx04_cas_lab_actor;
GRANT UPDATE(category_id,type,title,description,metadata,attachments,is_favorite,vault_id,hospital_id,medico_id,entidade_tipo,entidade_id,updated_at) ON public.documents TO rx04_cas_lab_actor;
CREATE FUNCTION rx04_cas_lab.update_document(p_before jsonb,p_after jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $fn$
DECLARE
 b public.documents%ROWTYPE;
 a public.documents%ROWTYPE;
 actual public.documents%ROWTYPE;
 required text[]:=ARRAY['id','user_id','person_id','category_id','type','title','description','metadata','attachments','is_favorite','vault_id','hospital_id','medico_id','entidade_tipo','entidade_id','created_at','updated_at'];
BEGIN
 IF current_database()<>'vault_rx04_atomic_lab' OR current_setting('vault.rx04_lab',true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION 'RX04_ISOLATED_LAB_REQUIRED'; END IF;
 IF jsonb_typeof(p_before) IS DISTINCT FROM 'object' OR jsonb_typeof(p_after) IS DISTINCT FROM 'object'
 OR NOT (p_before ?& required) OR NOT (p_after ?& required)
 OR (SELECT count(*) FROM jsonb_object_keys(p_before))<>17 OR (SELECT count(*) FROM jsonb_object_keys(p_after))<>17
 THEN RAISE EXCEPTION 'RX04_CAS_COMPLETE_IMAGES_REQUIRED' USING ERRCODE='22023'; END IF;
 b:=jsonb_populate_record(NULL::public.documents,p_before);
 a:=jsonb_populate_record(NULL::public.documents,p_after);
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
REVOKE ALL ON FUNCTION rx04_cas_lab.update_document(jsonb,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rx04_cas_lab.update_document(jsonb,jsonb) TO rx04_cas_lab_actor;
COMMIT;
