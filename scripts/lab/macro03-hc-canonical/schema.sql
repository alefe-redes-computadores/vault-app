-- Isolated extension of the existing canonical fact observer. Never a production migration.
BEGIN;
DO $$ BEGIN IF current_database()<>'vault_macro03_hc_lab' OR current_setting('vault.macro03_lab',true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION 'HC lab only';END IF;END $$;
GRANT INSERT,UPDATE,DELETE ON public.registros_saude TO vault_hc_review_worker_lab;
CREATE POLICY hc_canonical_insert ON public.registros_saude FOR INSERT TO vault_hc_review_worker_lab WITH CHECK(user_id=auth.uid());
CREATE POLICY hc_canonical_update ON public.registros_saude FOR UPDATE TO vault_hc_review_worker_lab USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid());
CREATE POLICY hc_canonical_delete ON public.registros_saude FOR DELETE TO vault_hc_review_worker_lab USING(user_id=auth.uid());
SET ROLE vault_hc_review_worker_lab;
CREATE TABLE hc_review_lab.write_receipts(
 user_id uuid NOT NULL,person_id uuid NOT NULL,operation uuid NOT NULL,fact_id uuid NOT NULL,
 request_digest text NOT NULL CHECK(request_digest~'^[a-f0-9]{64}$'),
 revision bigint NOT NULL,digest text NOT NULL,live boolean NOT NULL,
 review_digest text CHECK(review_digest IS NULL OR review_digest~'^[a-f0-9]{64}$'),
 PRIMARY KEY(user_id,operation),
 FOREIGN KEY(user_id,person_id,fact_id,revision) REFERENCES hc_review_lab.fact_versions(user_id,person_id,fact_id,revision) ON DELETE CASCADE
);
ALTER TABLE hc_review_lab.write_receipts ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION hc_review_lab.eligible(t text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT coalesce(t IN ('sono','peso','pressao_arterial','frequencia_cardiaca','oxigenacao','caminhada','passos','hrv_rmssd'),false)
$$;
-- Invoker guard: only the checked, private CAS authority can mutate protected facts.
CREATE FUNCTION hc_review_lab.guard_canonical() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
BEGIN
 IF current_user<>'vault_hc_review_worker_lab' AND (
 (TG_OP<>'INSERT' AND coalesce(OLD.tipo IN ('sono','peso','pressao_arterial','frequencia_cardiaca','oxigenacao','caminhada','passos','hrv_rmssd'),false))
 OR (TG_OP<>'DELETE' AND coalesce(NEW.tipo IN ('sono','peso','pressao_arterial','frequencia_cardiaca','oxigenacao','caminhada','passos','hrv_rmssd'),false)))
 THEN RAISE EXCEPTION 'HC canonical CAS required' USING ERRCODE='42501';END IF;
 IF TG_OP='DELETE' THEN RETURN OLD;END IF;RETURN NEW;
END $$;
CREATE FUNCTION hc_review_lab.head_json(v hc_review_lab.fact_versions) RETURNS jsonb LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE WHEN v.revision IS NULL THEN 'null'::jsonb ELSE jsonb_build_object('id',v.fact_id,'revision',v.revision,'digest',v.digest,'live',v.live) END
$$;
CREATE FUNCTION hc_review_lab.snapshot(p_person uuid,p_id uuid) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE u uuid:=auth.uid();v hc_review_lab.fact_versions%ROWTYPE;j jsonb;
BEGIN
 IF NOT hc_review_lab.allowed(u,p_person) OR p_id IS NULL THEN RAISE EXCEPTION 'HC scope denied' USING ERRCODE='42501';END IF;
 PERFORM hc_review_lab.fact_lock(u,p_person,p_id);
 SELECT * INTO v FROM hc_review_lab.fact_versions WHERE user_id=u AND person_id=p_person AND fact_id=p_id ORDER BY revision DESC LIMIT 1;
 SELECT to_jsonb(r) INTO j FROM public.registros_saude r WHERE r.user_id=u AND r.person_id=p_person AND r.id=p_id;
 IF (v.live IS TRUE AND (j IS NULL OR hc_review_lab.fact_digest(j)<>v.digest)) OR (v.live IS DISTINCT FROM true AND j IS NOT NULL) THEN RAISE EXCEPTION 'HC untracked or mismatched fact' USING ERRCODE='23514';END IF;
 RETURN jsonb_build_object('head',hc_review_lab.head_json(v),'row',j);
END $$;
CREATE FUNCTION hc_review_lab.write_fact(q jsonb,p_review jsonb DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE u uuid:=auth.uid();p uuid;i uuid;op uuid;k text;h text;v hc_review_lab.fact_versions%ROWTYPE;a hc_review_lab.write_receipts%ROWTYPE;
 oldrow public.registros_saude%ROWTYPE;newrow public.registros_saude%ROWTYPE;raw jsonb;expected jsonb;old_exists boolean;rh text;rr jsonb;ack jsonb;prefix text;
BEGIN
 IF NOT hc_review_lab.exact(q,ARRAY['version','operation','scope','id','kind','expected','row']) OR q->'version' IS DISTINCT FROM '1'::jsonb OR NOT hc_review_lab.exact(q->'scope',ARRAY['user_id','person_id']) OR NOT hc_review_lab.is_uuid(q#>>'{scope,user_id}') OR NOT hc_review_lab.is_uuid(q#>>'{scope,person_id}') OR NOT hc_review_lab.is_uuid(q->>'operation') OR NOT hc_review_lab.is_uuid(q->>'id') THEN RAISE EXCEPTION 'HC invalid write' USING ERRCODE='23514';END IF;
 p:=(q#>>'{scope,person_id}')::uuid;i:=(q->>'id')::uuid;op:=(q->>'operation')::uuid;k:=q->>'kind';expected:=q->'expected';raw:=q->'row';
 IF q#>>'{scope,user_id}' IS DISTINCT FROM u::text OR NOT hc_review_lab.allowed(u,p) THEN RAISE EXCEPTION 'HC scope denied' USING ERRCODE='42501';END IF;
 IF k IS NULL OR k NOT IN ('create','update','delete','restore') THEN RAISE EXCEPTION 'HC kind denied' USING ERRCODE='23514';END IF;
 h:=hc_review_lab.hash(q);
 IF p_review IS NOT NULL THEN
  prefix:='com.sec.android.app.shealth:'||(raw->>'tipo')||':';
  IF k<>'create' OR raw->>'source' IS DISTINCT FROM 'health_connect' OR p_review#>'{case,scope}' IS DISTINCT FROM q->'scope' OR p_review#>>'{choice,kind}' IS DISTINCT FROM 'distinct' OR p_review#>'{case,source,aggregate}' IS DISTINCT FROM 'false'::jsonb OR raw->>'tipo'='passos' OR (raw->>'tipo'='frequencia_cardiaca' AND (coalesce(raw->>'nome','') LIKE '%média diária%' OR coalesce(raw->>'source_record_id','') LIKE '%:daily-%')) OR left(raw->>'source_record_id',length(prefix)) IS DISTINCT FROM prefix OR length(raw->>'source_record_id')<=length(prefix) OR p_review#>>'{case,source,identity}' IS DISTINCT FROM hc_review_lab.hash(jsonb_build_array('hc-source-id-v1',q->'scope','com.sec.android.app.shealth',raw->>'tipo',substring(raw->>'source_record_id' from length(prefix)+1))) OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_review#>'{case,facts}') f WHERE f->>'id'=i::text) THEN RAISE EXCEPTION 'HC distinct source mismatch' USING ERRCODE='23514';END IF;
  rh:=hc_review_lab.hash(p_review);
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('hc-canonical-scope:'||u||':'||p,0));
 PERFORM pg_advisory_xact_lock(hashtextextended('hc-write-operation:'||u||':'||op,0));
 PERFORM hc_review_lab.fact_lock(u,p,i);
 SELECT * INTO v FROM hc_review_lab.fact_versions WHERE user_id=u AND person_id=p AND fact_id=i ORDER BY revision DESC LIMIT 1;
 SELECT * INTO oldrow FROM public.registros_saude WHERE user_id=u AND person_id=p AND id=i;old_exists:=FOUND;
 IF (v.live IS TRUE AND (NOT old_exists OR hc_review_lab.fact_digest(to_jsonb(oldrow))<>v.digest)) OR (v.live IS DISTINCT FROM true AND old_exists) THEN RAISE EXCEPTION 'HC untracked or mismatched fact' USING ERRCODE='23514';END IF;
 SELECT * INTO a FROM hc_review_lab.write_receipts WHERE user_id=u AND operation=op;
 IF FOUND THEN
  IF a.person_id<>p OR a.fact_id<>i OR a.request_digest<>h OR a.review_digest IS DISTINCT FROM rh THEN RAISE EXCEPTION 'HC write replay mismatch' USING ERRCODE='23514';END IF;
  ack:=jsonb_build_object('status','retry','operation',op,'requestDigest',h,'active',a.revision=v.revision AND a.digest=v.digest AND a.live=v.live,'head',jsonb_build_object('id',i,'revision',a.revision,'digest',a.digest,'live',a.live));
  IF p_review IS NULL THEN RETURN ack;END IF;
  rr:=hc_review_lab.apply(p_review);
  IF rr->>'active' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'HC review no longer active' USING ERRCODE='40001';END IF;
  RETURN jsonb_build_object('write',ack,'review',rr);
 END IF;
 IF expected IS DISTINCT FROM hc_review_lab.head_json(v) THEN RAISE EXCEPTION 'HC stale preimage' USING ERRCODE='40001';END IF;
 IF (k='create' AND v.revision IS NOT NULL) OR (k IN ('update','delete') AND v.live IS DISTINCT FROM true) OR (k='restore' AND v.live IS DISTINCT FROM false) THEN RAISE EXCEPTION 'HC write state conflict' USING ERRCODE='40001';END IF;
 IF k='delete' THEN
  IF raw IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'HC delete payload denied' USING ERRCODE='23514';END IF;
  DELETE FROM public.registros_saude WHERE user_id=u AND person_id=p AND id=i;
 ELSE
  IF NOT hc_review_lab.exact(raw,ARRAY['id','user_id','person_id','source','source_record_id','categoria','tipo','nome','data','horario','inicio_em','fim_em','duracao_minutos','valor_numerico','valor_medicao','unidade_medida','intensidade','contexto','observacoes','registro_chave','device_id','medicamento_id','tratamento_ids','cid_ids']) THEN RAISE EXCEPTION 'HC invalid canonical payload' USING ERRCODE='23514';END IF;
  newrow:=jsonb_populate_record(NULL::public.registros_saude,raw);
  IF (newrow.id,newrow.user_id,newrow.person_id) IS DISTINCT FROM (i,u,p) OR NOT hc_review_lab.eligible(newrow.tipo) THEN RAISE EXCEPTION 'HC immutable scope or kind' USING ERRCODE='23514';END IF;
  IF k='update' AND (newrow.source,newrow.source_record_id,newrow.tipo) IS DISTINCT FROM (oldrow.source,oldrow.source_record_id,oldrow.tipo) THEN RAISE EXCEPTION 'HC source identity immutable' USING ERRCODE='23514';END IF;
  IF k='restore' AND hc_review_lab.fact_digest(to_jsonb(newrow))<>v.digest THEN RAISE EXCEPTION 'HC restore requires exact deleted fact' USING ERRCODE='23514';END IF;
  IF k='update' AND hc_review_lab.fact_digest(to_jsonb(newrow))=v.digest THEN RAISE EXCEPTION 'HC unchanged write' USING ERRCODE='23514';END IF;
  IF k='create' AND newrow.source='health_connect' THEN
   IF EXISTS(SELECT 1 FROM public.registros_saude x WHERE x.user_id=u AND x.person_id=p AND x.id<>i AND x.source='health_connect' AND x.source_record_id=newrow.source_record_id) THEN RAISE EXCEPTION 'HC source already exists' USING ERRCODE='40001';END IF;
   IF EXISTS(SELECT 1 FROM public.registros_saude x WHERE x.user_id=u AND x.person_id=p AND x.id<>i AND x.tipo=newrow.tipo AND (
    (x.data=newrow.data AND left(x.horario,5)=left(newrow.horario,5))
    OR (newrow.inicio_em IS NOT NULL AND newrow.fim_em IS NOT NULL AND x.inicio_em IS NOT NULL AND x.fim_em IS NOT NULL AND newrow.inicio_em<x.fim_em AND x.inicio_em<newrow.fim_em)
    OR (x.data=newrow.data AND (newrow.tipo='passos' OR (newrow.tipo='frequencia_cardiaca' AND (coalesce(newrow.nome,'') LIKE '%média diária%' OR coalesce(newrow.source_record_id,'') LIKE '%:daily-%')) OR (newrow.tipo IN ('sono','caminhada') AND (newrow.inicio_em IS NULL OR newrow.fim_em IS NULL OR x.inicio_em IS NULL OR x.fim_em IS NULL))))
   ) AND (p_review IS NULL OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_review#>'{case,facts}') f WHERE f->>'id'=x.id::text))) THEN RAISE EXCEPTION 'HC overlap needs exact review' USING ERRCODE='40001';END IF;
  END IF;
  -- Same reverse-overlap contract as both existing manual repositories. A second device
  -- with a stale cache cannot create or retify a manual fact over an imported one.
  IF coalesce(newrow.source,'')<>'health_connect' AND (k IN ('create','restore') OR (k='update' AND
   (newrow.tipo,newrow.data,newrow.horario,newrow.inicio_em,newrow.fim_em,newrow.valor_medicao,newrow.valor_numerico,newrow.duracao_minutos)
   IS DISTINCT FROM (oldrow.tipo,oldrow.data,oldrow.horario,oldrow.inicio_em,oldrow.fim_em,oldrow.valor_medicao,oldrow.valor_numerico,oldrow.duracao_minutos))) THEN
   IF EXISTS(SELECT 1 FROM public.registros_saude x WHERE x.user_id=u AND x.person_id=p AND x.id<>i AND x.source='health_connect' AND x.tipo=newrow.tipo AND (
    (x.data=newrow.data AND left(x.horario,5)=left(newrow.horario,5))
    OR (newrow.inicio_em IS NOT NULL AND newrow.fim_em IS NOT NULL AND x.inicio_em IS NOT NULL AND x.fim_em IS NOT NULL AND newrow.inicio_em<newrow.fim_em AND x.inicio_em<newrow.fim_em)
    OR (x.data=newrow.data AND (x.tipo='passos' OR (x.tipo='frequencia_cardiaca' AND (x.nome='Batimentos · média diária' OR coalesce(x.source_record_id,'') LIKE '%:daily-%')) OR (x.tipo IN ('sono','caminhada') AND (newrow.inicio_em IS NULL OR newrow.fim_em IS NULL OR x.inicio_em IS NULL OR x.fim_em IS NULL))))
   )) THEN RAISE EXCEPTION 'HC reverse overlap needs review' USING ERRCODE='40001';END IF;
  END IF;
  IF p_review IS NOT NULL THEN rr:=hc_review_lab.apply(p_review);IF rr->>'active' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'HC review no longer active' USING ERRCODE='40001';END IF;END IF;
  newrow.created_at:=CASE WHEN k='update' THEN oldrow.created_at ELSE clock_timestamp() END;newrow.updated_at:=clock_timestamp();
  IF k='update' THEN
   UPDATE public.registros_saude SET (source,source_record_id,categoria,tipo,nome,data,horario,inicio_em,fim_em,duracao_minutos,valor_numerico,valor_medicao,unidade_medida,intensidade,contexto,observacoes,registro_chave,device_id,medicamento_id,tratamento_ids,cid_ids,updated_at)=
    (newrow.source,newrow.source_record_id,newrow.categoria,newrow.tipo,newrow.nome,newrow.data,newrow.horario,newrow.inicio_em,newrow.fim_em,newrow.duracao_minutos,newrow.valor_numerico,newrow.valor_medicao,newrow.unidade_medida,newrow.intensidade,newrow.contexto,newrow.observacoes,newrow.registro_chave,newrow.device_id,newrow.medicamento_id,newrow.tratamento_ids,newrow.cid_ids,newrow.updated_at)
   WHERE user_id=u AND person_id=p AND id=i;
  ELSE INSERT INTO public.registros_saude SELECT (newrow).*;END IF;
 END IF;
 SELECT * INTO v FROM hc_review_lab.fact_versions WHERE user_id=u AND person_id=p AND fact_id=i ORDER BY revision DESC LIMIT 1;
 IF NOT FOUND OR v.revision<>coalesce((expected->>'revision')::bigint,0)+1 OR v.live IS DISTINCT FROM (k<>'delete') THEN RAISE EXCEPTION 'HC canonical observer failed' USING ERRCODE='23514';END IF;
 INSERT INTO hc_review_lab.write_receipts VALUES(u,p,op,i,h,v.revision,v.digest,v.live,rh);
 ack:=jsonb_build_object('status','applied','operation',op,'requestDigest',h,'active',true,'head',hc_review_lab.head_json(v));
 IF p_review IS NULL THEN RETURN ack;END IF;
 RETURN jsonb_build_object('write',ack,'review',rr);
END $$;
REVOKE ALL ON TABLE hc_review_lab.write_receipts FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION hc_review_lab.eligible(text),hc_review_lab.guard_canonical(),hc_review_lab.head_json(hc_review_lab.fact_versions),hc_review_lab.snapshot(uuid,uuid),hc_review_lab.write_fact(jsonb,jsonb) FROM PUBLIC,anon,authenticated;
RESET ROLE;
GRANT EXECUTE ON FUNCTION hc_review_lab.snapshot(uuid,uuid),hc_review_lab.write_fact(jsonb,jsonb) TO authenticated;
CREATE FUNCTION public.vault_hc_canonical_snapshot(p_person uuid,p_id uuid) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$SELECT hc_review_lab.snapshot(p_person,p_id)$$;
CREATE FUNCTION public.vault_hc_canonical_write(p_request jsonb) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$SELECT hc_review_lab.write_fact(p_request)$$;
CREATE FUNCTION public.vault_hc_canonical_distinct(p_request jsonb,p_review jsonb) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$SELECT hc_review_lab.write_fact(p_request,p_review)$$;
REVOKE ALL ON FUNCTION public.vault_hc_canonical_snapshot(uuid,uuid),public.vault_hc_canonical_write(jsonb),public.vault_hc_canonical_distinct(jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.vault_hc_canonical_snapshot(uuid,uuid),public.vault_hc_canonical_write(jsonb),public.vault_hc_canonical_distinct(jsonb,jsonb) TO authenticated;
CREATE TRIGGER hc_canonical_guard BEFORE INSERT OR UPDATE OR DELETE ON public.registros_saude FOR EACH ROW EXECUTE FUNCTION hc_review_lab.guard_canonical();
COMMIT;
