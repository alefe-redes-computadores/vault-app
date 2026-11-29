-- Macro02 R8: narrow Legacy reconciliation; no dose/stock/document writer,
-- no activation, no change to R3/R4/R5/R6 authorities or registered migrations.
BEGIN;
CREATE TABLE vault_macro02_private.legacy_evidence_r8 (
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 person_id uuid NOT NULL REFERENCES public.persons(id) ON DELETE CASCADE,
 medication_id uuid NOT NULL,
 kind text NOT NULL CHECK (kind IN ('document','dose')),
 record_id uuid NOT NULL,
 reference_id uuid,
 classification text NOT NULL,
 remote_preimage jsonb NOT NULL CHECK (jsonb_typeof(remote_preimage)='object'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(user_id,kind,record_id),
 CHECK ((kind='document' AND reference_id IS NOT NULL AND classification='legacy_document_reference_unavailable') OR
        (kind='dose' AND reference_id IS NULL AND classification='legacy_fact_observed_no_ack_stock_unknown'))
);
ALTER TABLE vault_macro02_private.legacy_evidence_r8 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON vault_macro02_private.legacy_evidence_r8 FROM PUBLIC,anon,authenticated,service_role;

-- The only definer writer is append-only evidence. It does not write any
-- clinical table. The source is an authenticated client observation, NOT
-- a verified deletion, writer ACK, stock receipt or prescription.
CREATE FUNCTION vault_macro02_private.archive_legacy_evidence_r8(p_item jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=auth.uid(); k text; expected jsonb; rid uuid; pid uuid; mid uuid; ref uuid;
        r public.renovacoes%ROWTYPE; d public.dose_logs%ROWTYPE;
        saved vault_macro02_private.legacy_evidence_r8%ROWTYPE; classification_name text;
BEGIN
 IF uid IS NULL OR jsonb_typeof(p_item) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'M02_R8_SCOPE'; END IF;
 k:=p_item->>'kind';expected:=p_item->'expected';
 IF k IS NULL OR k NOT IN ('document','dose') OR jsonb_typeof(expected) IS DISTINCT FROM 'object'
    OR (p_item-ARRAY['kind','expected','reference_id'])<>'{}'::jsonb
    OR expected->>'user_id' IS DISTINCT FROM uid::text THEN RAISE EXCEPTION 'M02_R8_SCOPE'; END IF;
 rid:=(expected->>'id')::uuid;pid:=(expected->>'person_id')::uuid;mid:=(expected->>'medicamento_id')::uuid;
 IF rid IS NULL OR pid IS NULL OR mid IS NULL THEN RAISE EXCEPTION 'M02_R8_SCOPE'; END IF;
 -- Same account-level fence lock as all existing clinical writers. A worker
 -- flag is never supplied by the client. Frozen/Premium accounts reject this.
 PERFORM vault_macro02_private.cutover_lock_r5(uid,true,false);
 IF NOT EXISTS(SELECT 1 FROM public.persons p WHERE p.id=pid AND p.user_id=uid)
 OR EXISTS(SELECT 1 FROM public.medicamentos m WHERE m.id=mid AND (m.user_id<>uid OR m.person_id IS DISTINCT FROM pid))
 THEN RAISE EXCEPTION 'M02_R8_SCOPE'; END IF;
 IF k='document' THEN
  ref:=(p_item->>'reference_id')::uuid;
  IF ref IS NULL THEN RAISE EXCEPTION 'M02_R8_DOCUMENT_REFERENCE'; END IF;
  SELECT * INTO r FROM public.renovacoes WHERE id=rid AND user_id=uid AND person_id=pid AND medicamento_id=mid FOR UPDATE;
  IF NOT FOUND OR NOT (expected ?& ARRAY(SELECT jsonb_object_keys(to_jsonb(r))) AND to_jsonb(r) ?& ARRAY(SELECT jsonb_object_keys(expected))) THEN RAISE EXCEPTION 'M02_R8_DOCUMENT_UNRESOLVED'; END IF;
  expected:=to_jsonb(jsonb_populate_record(NULL::public.renovacoes,expected));
  IF to_jsonb(r) IS DISTINCT FROM expected OR r.document_id IS NOT NULL OR r.updated_at IS NULL OR r.data IS NULL
    OR EXISTS(SELECT 1 FROM public.documents x WHERE x.id=ref)
    OR EXISTS(SELECT 1 FROM public.medicamentos x WHERE x.document_id=ref)
    OR EXISTS(SELECT 1 FROM public.renovacoes x WHERE x.document_id=ref)
    OR EXISTS(SELECT 1 FROM public.fornecimento_documentos x WHERE x.document_id=ref)
    OR EXISTS(SELECT 1 FROM public.consultas x WHERE x.document_id=ref)
    OR EXISTS(SELECT 1 FROM public.exames x WHERE x.document_id=ref)
    OR EXISTS(SELECT 1 FROM public.cirurgias x WHERE x.document_id=ref)
    OR EXISTS(SELECT 1 FROM public.a1_prescription_links x WHERE (x.renovacao_anterior_id=rid OR x.renovacao_atual_id=rid) AND x.deleted_at IS NULL)
    OR EXISTS(SELECT 1 FROM public.retiradas x WHERE (x.renovacao_origem_id=rid OR x.renovacao_realizada_id=rid) AND coalesce(x.status::text,'') NOT IN ('realizada','cancelada'))
  THEN RAISE EXCEPTION 'M02_R8_DOCUMENT_UNRESOLVED'; END IF;
  -- Preserve the previous detached-medication contract. Missing medication is
  -- not a license to hide an operational inbound reference.
  IF NOT EXISTS(SELECT 1 FROM public.medicamentos x WHERE x.id=mid AND x.user_id=uid AND x.person_id=pid)
  AND (EXISTS(SELECT 1 FROM public.dose_logs x WHERE x.medicamento_id=mid)
    OR EXISTS(SELECT 1 FROM public.fornecimento_itens x WHERE x.medicamento_id=mid)
    OR EXISTS(SELECT 1 FROM public.retiradas x WHERE x.medicamento_id=mid OR x.renovacao_origem_id=rid OR x.renovacao_realizada_id=rid)
    OR EXISTS(SELECT 1 FROM public.a1_prescription_links x WHERE x.medicamento_id=mid OR x.renovacao_anterior_id=rid OR x.renovacao_atual_id=rid))
  THEN RAISE EXCEPTION 'M02_R8_DOCUMENT_UNRESOLVED'; END IF;
  classification_name:='legacy_document_reference_unavailable';
 ELSE
  IF p_item ? 'reference_id' AND p_item->'reference_id'<>'null'::jsonb THEN RAISE EXCEPTION 'M02_R8_SCOPE'; END IF;
  SELECT * INTO d FROM public.dose_logs WHERE id=rid AND user_id=uid AND person_id=pid AND medicamento_id=mid FOR UPDATE;
  IF NOT FOUND OR NOT (expected ?& ARRAY(SELECT jsonb_object_keys(to_jsonb(d))) AND to_jsonb(d) ?& ARRAY(SELECT jsonb_object_keys(expected))) THEN RAISE EXCEPTION 'M02_R8_DOSE_UNRESOLVED'; END IF;
  expected:=to_jsonb(jsonb_populate_record(NULL::public.dose_logs,expected));
  IF to_jsonb(d) IS DISTINCT FROM expected OR d.synced IS NOT NULL OR d.estoque_movimento IS NOT NULL
    OR d.updated_at IS NULL OR d.created_at IS NULL OR d.data IS NULL OR d.horario IS NULL
    OR ((d.tomado_em IS NULL)=(d.ignorado_em IS NULL))
    OR NOT EXISTS(SELECT 1 FROM public.medicamentos x WHERE x.id=mid AND x.user_id=uid AND x.person_id=pid AND x.estoque_ciclo_id IS NULL AND x.macro02_stock_managed=false)
    OR EXISTS(SELECT 1 FROM public.dose_logs x WHERE x.user_id=uid AND x.person_id=pid AND x.medicamento_id=mid AND x.data=d.data AND x.horario=d.horario AND x.id<>rid)
    OR EXISTS(SELECT 1 FROM vault_macro02_private.dose_commits c WHERE c.user_id=uid AND
       (position('"'||rid::text||'"' in c.request::text)>0 OR position('"'||rid::text||'"' in c.ack::text)>0))
  THEN RAISE EXCEPTION 'M02_R8_DOSE_UNRESOLVED'; END IF;
  classification_name:='legacy_fact_observed_no_ack_stock_unknown';
 END IF;
 -- A historical audit entry is potential evidence, not permission to replace
 -- it with this observation. Fail closed if one exists for the identity.
 IF EXISTS(SELECT 1 FROM public.sync_audit_log a WHERE a.user_id=uid AND
  (position('"'||rid::text||'"' in a.payload::text)>0 OR (ref IS NOT NULL AND position('"'||ref::text||'"' in a.payload::text)>0)))
 THEN RAISE EXCEPTION 'M02_R8_AUDIT_REVIEW'; END IF;
 INSERT INTO vault_macro02_private.legacy_evidence_r8(user_id,person_id,medication_id,kind,record_id,reference_id,classification,remote_preimage)
 VALUES(uid,pid,mid,k,rid,ref,classification_name,expected) ON CONFLICT(user_id,kind,record_id) DO NOTHING;
 SELECT * INTO saved FROM vault_macro02_private.legacy_evidence_r8 WHERE user_id=uid AND kind=k AND record_id=rid;
 IF NOT FOUND OR saved.person_id IS DISTINCT FROM pid OR saved.medication_id IS DISTINCT FROM mid
  OR saved.reference_id IS DISTINCT FROM ref OR saved.remote_preimage IS DISTINCT FROM expected
  OR saved.classification IS DISTINCT FROM classification_name
 THEN RAISE EXCEPTION 'M02_R8_ARCHIVE_CONFLICT'; END IF;
END $$;
REVOKE ALL ON FUNCTION vault_macro02_private.archive_legacy_evidence_r8(jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION vault_macro02_private.archive_legacy_evidence_r8(jsonb) TO authenticated;

-- RLS/ordinary authenticated UPDATE remains the medication writer. The
-- batch can fill an omitted catalog envelope only, under exact whole-row CAS.
-- No upsert, no timestamp bump, no stock or relation side effect is accepted.
CREATE FUNCTION public.vault_macro02_reconcile_legacy_r8(p_items jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE uid uuid:=auth.uid(); item jsonb; expected jsonb; snapshot jsonb; target jsonb;
        mid uuid; pid uuid; m public.medicamentos%ROWTYPE; n integer;
BEGIN
 IF uid IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'M02_R8_SCOPE'; END IF;
 n:=jsonb_array_length(p_items);
 IF n<1 OR n>1000 THEN RAISE EXCEPTION 'M02_R8_BATCH_SIZE'; END IF;
 IF (SELECT count(DISTINCT ((x->>'kind'),(x->'expected'->>'id'))) FROM jsonb_array_elements(p_items) x)<>n
 THEN RAISE EXCEPTION 'M02_R8_DUPLICATE'; END IF;
 PERFORM vault_macro02_private.cutover_lock_r5(uid,true,false);
 FOR item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'M02_R8_SCOPE'; END IF;
  IF item->>'kind' IN ('document','dose') THEN
   PERFORM vault_macro02_private.archive_legacy_evidence_r8(item);
  ELSIF item->>'kind'='catalog' THEN
   expected:=item->'expected';snapshot:=item->'snapshot';
   IF expected->>'user_id' IS DISTINCT FROM uid::text THEN RAISE EXCEPTION 'M02_R8_SCOPE'; END IF;
   IF (item-ARRAY['kind','expected','snapshot'])<>'{}'::jsonb OR jsonb_typeof(expected) IS DISTINCT FROM 'object'
    OR expected->'catalog_snapshot' IS DISTINCT FROM 'null'::jsonb
    OR jsonb_typeof(snapshot) IS DISTINCT FROM 'object'
    OR snapshot->'schema' IS DISTINCT FROM '1'::jsonb OR coalesce(length(snapshot->>'lookup_key'),0)=0
    OR coalesce(jsonb_typeof(snapshot->'catalog_signature'),'') NOT IN ('null','string')
    OR coalesce(jsonb_typeof(snapshot->'resolved_at'),'')<>'string'
    OR coalesce(jsonb_typeof(snapshot->'quality'),'')<>'number'
    OR coalesce(snapshot->>'match_kind','') NOT IN ('exact','pharmaceutical_equivalence')
    OR jsonb_typeof(snapshot->'reference') IS DISTINCT FROM 'object'
   THEN RAISE EXCEPTION 'M02_R8_CATALOG_SHAPE'; END IF;
   IF NOT isfinite((snapshot->>'resolved_at')::timestamptz) THEN RAISE EXCEPTION 'M02_R8_CATALOG_SHAPE'; END IF;
   mid:=(expected->>'id')::uuid;pid:=(expected->>'person_id')::uuid;
   IF mid IS NULL OR pid IS NULL OR NOT EXISTS(SELECT 1 FROM public.persons x WHERE x.id=pid AND x.user_id=uid)
   THEN RAISE EXCEPTION 'M02_R8_SCOPE'; END IF;
   SELECT * INTO m FROM public.medicamentos WHERE id=mid AND user_id=uid AND person_id=pid FOR UPDATE;
   IF NOT FOUND OR m.updated_at IS NULL OR NOT (expected ?& ARRAY(SELECT jsonb_object_keys(to_jsonb(m))) AND to_jsonb(m) ?& ARRAY(SELECT jsonb_object_keys(expected))) THEN RAISE EXCEPTION 'M02_R8_CATALOG_CONFLICT'; END IF;
   expected:=to_jsonb(jsonb_populate_record(NULL::public.medicamentos,expected));
   target:=expected||jsonb_build_object('catalog_snapshot',snapshot);
   IF to_jsonb(m)=target THEN CONTINUE; END IF;
   IF to_jsonb(m) IS DISTINCT FROM expected OR m.catalog_snapshot IS NOT NULL THEN RAISE EXCEPTION 'M02_R8_CATALOG_CONFLICT'; END IF;
   UPDATE public.medicamentos SET catalog_snapshot=snapshot WHERE id=mid AND user_id=uid AND person_id=pid RETURNING * INTO m;
   IF NOT FOUND OR to_jsonb(m) IS DISTINCT FROM target THEN RAISE EXCEPTION 'M02_R8_CATALOG_POSTIMAGE'; END IF;
  ELSE RAISE EXCEPTION 'M02_R8_KIND';
  END IF;
 END LOOP;
 RETURN jsonb_build_object('format','macro02-legacy-reconcile-r8','account_id',uid,'count',n,'allows_activation',false,'allows_ack',false,'allows_replay',false);
END $$;
REVOKE ALL ON FUNCTION public.vault_macro02_reconcile_legacy_r8(jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vault_macro02_reconcile_legacy_r8(jsonb) TO authenticated;

-- Read only the authenticated account's explicitly requested evidence. It
-- survives later legitimate clinical edits and is never returned as an ACK.
CREATE FUNCTION public.vault_macro02_read_legacy_evidence_r8(p_ids uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=auth.uid(); result jsonb;
BEGIN
 IF uid IS NULL OR p_ids IS NULL OR cardinality(p_ids)>1000 OR EXISTS(SELECT 1 FROM unnest(p_ids) AS x(id) WHERE x.id IS NULL)
 THEN RAISE EXCEPTION 'M02_R8_SCOPE'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(e) ORDER BY e.kind,e.record_id),'[]'::jsonb) INTO result
 FROM vault_macro02_private.legacy_evidence_r8 e WHERE e.user_id=uid AND e.record_id=ANY(p_ids);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.vault_macro02_read_legacy_evidence_r8(uuid[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vault_macro02_read_legacy_evidence_r8(uuid[]) TO authenticated;
COMMIT;
