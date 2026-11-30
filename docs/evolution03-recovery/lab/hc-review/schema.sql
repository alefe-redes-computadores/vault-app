-- Disposable PG only. No migration; no production grants or connection.
DO $$ BEGIN IF current_database()<>'vault_macro03_hc_lab' OR current_setting('vault.macro03_lab',true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION 'HC lab only';END IF;END $$;
CREATE ROLE vault_hc_review_worker_lab NOLOGIN NOBYPASSRLS;
CREATE SCHEMA hc_review_lab AUTHORIZATION vault_hc_review_worker_lab;
REVOKE ALL ON SCHEMA hc_review_lab FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA public,auth TO vault_hc_review_worker_lab;
GRANT EXECUTE ON FUNCTION auth.uid() TO vault_hc_review_worker_lab;
GRANT SELECT ON public.persons,public.registros_saude TO vault_hc_review_worker_lab;
GRANT REFERENCES(id,user_id) ON public.persons TO vault_hc_review_worker_lab;
CREATE POLICY hc_review_worker_person ON public.persons FOR SELECT TO vault_hc_review_worker_lab USING (user_id=auth.uid());
CREATE POLICY hc_review_worker_record ON public.registros_saude FOR SELECT TO vault_hc_review_worker_lab USING (user_id=auth.uid());
SET ROLE vault_hc_review_worker_lab;
CREATE TABLE hc_review_lab.fact_versions(
 user_id uuid NOT NULL,person_id uuid NOT NULL,fact_id uuid NOT NULL,
 revision bigint NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
 digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),live boolean NOT NULL,
 PRIMARY KEY(user_id,person_id,fact_id,revision),
 FOREIGN KEY(person_id,user_id) REFERENCES public.persons(id,user_id) ON DELETE CASCADE
);
CREATE TABLE hc_review_lab.receipts(
 user_id uuid NOT NULL,person_id uuid NOT NULL,case_key text NOT NULL CHECK(case_key~'^[a-f0-9]{64}$'),
 ordinal bigint NOT NULL CHECK(ordinal BETWEEN 1 AND 9007199254740991),operation uuid NOT NULL,
 previous uuid,review_case jsonb NOT NULL,choice jsonb NOT NULL,
 PRIMARY KEY(user_id,operation),UNIQUE(user_id,person_id,case_key,ordinal),
 FOREIGN KEY(person_id,user_id) REFERENCES public.persons(id,user_id) ON DELETE CASCADE
);
ALTER TABLE hc_review_lab.fact_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE hc_review_lab.receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA hc_review_lab FROM PUBLIC,anon,authenticated;
CREATE FUNCTION hc_review_lab.canon(j jsonb) RETURNS text LANGUAGE plpgsql IMMUTABLE STRICT SET search_path=pg_catalog AS $$
DECLARE s text;
BEGIN
 CASE jsonb_typeof(j)
 WHEN 'object' THEN SELECT '{'||coalesce(string_agg(to_jsonb(key)::text||':'||hc_review_lab.canon(value),',' ORDER BY key COLLATE "C"),'')||'}' INTO s FROM jsonb_each(j);
 WHEN 'array' THEN SELECT '['||coalesce(string_agg(hc_review_lab.canon(value),',' ORDER BY ordinality),'')||']' INTO s FROM jsonb_array_elements(j) WITH ORDINALITY;
 WHEN 'number' THEN s:=trim_scale((j#>>'{}')::numeric)::text;
 ELSE s:=j::text; END CASE; RETURN s;
END $$;
CREATE FUNCTION hc_review_lab.hash(j jsonb) RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path=pg_catalog AS $$
 SELECT encode(sha256(convert_to(hc_review_lab.canon(j),'UTF8')),'hex')
$$;
CREATE FUNCTION hc_review_lab.instant(j jsonb) RETURNS jsonb LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE WHEN j IS NULL OR j='null'::jsonb THEN 'null'::jsonb ELSE to_jsonb(to_char((j#>>'{}')::timestamptz AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) END
$$;
CREATE FUNCTION hc_review_lab.fact_digest(j jsonb) RETURNS text LANGUAGE plpgsql STABLE STRICT SET search_path=pg_catalog AS $$
DECLARE p jsonb:='["hc-fact-v1"]';k text;v jsonb;
BEGIN
 FOREACH k IN ARRAY ARRAY['id','user_id','person_id','source','source_record_id','categoria','tipo','nome','data','horario','inicio_em','fim_em','duracao_minutos','valor_numerico','valor_medicao','unidade_medida','intensidade','contexto','observacoes','registro_chave','device_id','medicamento_id','tratamento_ids','cid_ids'] LOOP
  v:=coalesce(j->k,'null'::jsonb);
  IF k IN ('inicio_em','fim_em') THEN v:=hc_review_lab.instant(v);
  ELSIF k='horario' AND v<>'null'::jsonb THEN
   IF (v#>>'{}')~'^[0-9]{2}:[0-9]{2}$' THEN v:=to_jsonb((v#>>'{}')||':00');END IF;
   IF (v#>>'{}')!~'^([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$' THEN RAISE EXCEPTION 'HC invalid clock representation' USING ERRCODE='23514';END IF;
  END IF;
  p:=p||jsonb_build_array(v);
 END LOOP;
 RETURN hc_review_lab.hash(p);
END $$;
CREATE FUNCTION hc_review_lab.fact_lock(u uuid,p uuid,i uuid) RETURNS void LANGUAGE sql VOLATILE SET search_path=pg_catalog AS $$
 SELECT pg_advisory_xact_lock(hashtextextended('hc-fact:'||u||':'||p||':'||i,0))
$$;
-- The trigger belongs to the existing canonical record writer. It observes committed facts;
-- it does not write or replace a health measurement. Only proof metadata are persisted.
CREATE FUNCTION hc_review_lab.observe_fact() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE j jsonb;u uuid;p uuid;i uuid;d text;prior hc_review_lab.fact_versions%ROWTYPE;is_live boolean;
BEGIN
 IF TG_OP='UPDATE' AND (NEW.id,NEW.user_id,NEW.person_id) IS DISTINCT FROM (OLD.id,OLD.user_id,OLD.person_id) THEN RAISE EXCEPTION 'HC immutable identity' USING ERRCODE='23514';END IF;
 is_live:=TG_OP<>'DELETE';
 j:=CASE WHEN is_live THEN to_jsonb(NEW) ELSE to_jsonb(OLD) END;
 u:=(j->>'user_id')::uuid;p:=(j->>'person_id')::uuid;i:=(j->>'id')::uuid;
 IF p IS NULL OR u IS NULL OR i IS NULL THEN RETURN NULL;END IF;
 -- Legacy non-HC kinds remain untouched. Deletion of a previously tracked fact is tracked.
 IF j->>'tipo' NOT IN ('sono','peso','pressao_arterial','frequencia_cardiaca','oxigenacao','caminhada','passos','hrv_rmssd')
  AND (TG_OP<>'UPDATE' OR OLD.tipo NOT IN ('sono','peso','pressao_arterial','frequencia_cardiaca','oxigenacao','caminhada','passos','hrv_rmssd')) THEN RETURN NULL;END IF;
 PERFORM hc_review_lab.fact_lock(u,p,i);
 d:=hc_review_lab.fact_digest(j);
 SELECT * INTO prior FROM hc_review_lab.fact_versions WHERE user_id=u AND person_id=p AND fact_id=i ORDER BY revision DESC LIMIT 1;
 IF FOUND AND prior.digest=d AND prior.live=is_live THEN RETURN NULL;END IF;
 INSERT INTO hc_review_lab.fact_versions VALUES(u,p,i,coalesce(prior.revision,0)+1,d,is_live);
 RETURN NULL;
END $$;
CREATE FUNCTION hc_review_lab.is_uuid(s text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT coalesce(s~'^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$',false)
$$;
CREATE FUNCTION hc_review_lab.is_hex(s text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT coalesce(s~'^[a-f0-9]{64}$',false)
$$;
CREATE FUNCTION hc_review_lab.exact(j jsonb,k text[]) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_typeof(j)='object' AND j?&k AND (j-k)='{}'::jsonb,false)
$$;
CREATE FUNCTION hc_review_lab.case_key(c jsonb) RETURNS text LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT hc_review_lab.hash(jsonb_build_array('hc-review-case-v1',c->'scope',(SELECT jsonb_agg(value->'id' ORDER BY ordinality) FROM jsonb_array_elements(c->'facts') WITH ORDINALITY),c#>'{source,identity}'))
$$;
CREATE FUNCTION hc_review_lab.allowed(u uuid,p uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT u IS NOT NULL AND p IS NOT NULL AND auth.uid()=u AND EXISTS(SELECT 1 FROM public.persons WHERE id=p AND user_id=u)
$$;
CREATE FUNCTION hc_review_lab.validate_case(c jsonb,u uuid,p uuid) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE f jsonb;last_id text:='';s jsonb;
BEGIN
 IF NOT hc_review_lab.exact(c,ARRAY['scope','facts','source']) OR c->'scope' IS DISTINCT FROM jsonb_build_object('user_id',u,'person_id',p) OR jsonb_typeof(c->'facts') IS DISTINCT FROM 'array' THEN RETURN false;END IF;
 IF jsonb_array_length(c->'facts') NOT BETWEEN 1 AND 40 THEN RETURN false;END IF;
 FOR f IN SELECT value FROM jsonb_array_elements(c->'facts') LOOP
  IF NOT hc_review_lab.exact(f,ARRAY['id','revision','digest']) OR NOT hc_review_lab.is_uuid(f->>'id') OR jsonb_typeof(f->'revision') IS DISTINCT FROM 'number' OR coalesce(f->>'revision','')!~'^[1-9][0-9]*$' OR (f->>'revision')::numeric>9007199254740991 OR NOT hc_review_lab.is_hex(f->>'digest') OR (f->>'id') COLLATE "C"<=last_id COLLATE "C" THEN RETURN false;END IF;
  last_id:=f->>'id';
 END LOOP;
 s:=c->'source';
 IF s='null'::jsonb THEN RETURN jsonb_array_length(c->'facts')=2;END IF;
 RETURN hc_review_lab.exact(s,ARRAY['identity','digest','aggregate']) AND hc_review_lab.is_hex(s->>'identity') AND hc_review_lab.is_hex(s->>'digest') AND jsonb_typeof(s->'aggregate')='boolean';
END $$;
CREATE FUNCTION hc_review_lab.current_facts(c jsonb,u uuid,p uuid,lock_facts boolean) RETURNS boolean LANGUAGE plpgsql VOLATILE SET search_path=pg_catalog AS $$
DECLARE f jsonb;v hc_review_lab.fact_versions%ROWTYPE;j jsonb;
BEGIN
 IF NOT hc_review_lab.validate_case(c,u,p) THEN RETURN false;END IF;
 FOR f IN SELECT value FROM jsonb_array_elements(c->'facts') LOOP
  IF lock_facts THEN PERFORM hc_review_lab.fact_lock(u,p,(f->>'id')::uuid);END IF;
  SELECT * INTO v FROM hc_review_lab.fact_versions WHERE user_id=u AND person_id=p AND fact_id=(f->>'id')::uuid ORDER BY revision DESC LIMIT 1;
  IF NOT FOUND OR NOT v.live OR v.revision<>(f->>'revision')::bigint OR v.digest<>f->>'digest' THEN RETURN false;END IF;
  SELECT to_jsonb(r) INTO j FROM public.registros_saude r WHERE r.user_id=u AND r.person_id=p AND r.id=v.fact_id;
  IF NOT FOUND OR hc_review_lab.fact_digest(j)<>v.digest THEN RETURN false;END IF;
 END LOOP;
 RETURN true;
END $$;
CREATE FUNCTION hc_review_lab.valid_choice(c jsonb,q jsonb,u uuid,p uuid) RETURNS boolean LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $$
DECLARE a jsonb;b jsonb;ext jsonb;man jsonb;bounded boolean;daily boolean;same_day boolean;overlap boolean;kind text;
BEGIN
 kind:=q->>'kind';
 IF kind='keep_fact' THEN
  IF NOT hc_review_lab.exact(q,ARRAY['kind','id']) OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(c->'facts') f WHERE f->>'id'=q->>'id') THEN RETURN false;END IF;
  IF c->'source'<>'null'::jsonb AND jsonb_array_length(c->'facts')<>1 THEN RETURN false;END IF;
 ELSIF kind='distinct' THEN
  IF NOT hc_review_lab.exact(q,ARRAY['kind']) OR c#>'{source,aggregate}'='true'::jsonb THEN RETURN false;END IF;
 ELSE RETURN false;END IF;
 -- A pending provider observation is only a user attestation. Server cannot verify provider bytes.
 IF c->'source'<>'null'::jsonb THEN RETURN true;END IF;
 SELECT to_jsonb(r) INTO a FROM public.registros_saude r WHERE r.user_id=u AND r.person_id=p AND r.id=(c#>>'{facts,0,id}')::uuid;
 SELECT to_jsonb(r) INTO b FROM public.registros_saude r WHERE r.user_id=u AND r.person_id=p AND r.id=(c#>>'{facts,1,id}')::uuid;
 IF a IS NULL OR b IS NULL OR a->>'tipo' IS DISTINCT FROM b->>'tipo' OR (coalesce(a->>'source','')='health_connect')=(coalesce(b->>'source','')='health_connect') THEN RETURN false;END IF;
 IF a->>'source'='health_connect' THEN ext:=a;man:=b;ELSE ext:=b;man:=a;END IF;
 daily:=ext->>'tipo'='passos' OR (ext->>'tipo'='frequencia_cardiaca' AND (ext->>'nome'='Batimentos · média diária' OR coalesce(ext->>'source_record_id','') LIKE '%:daily-%'));
 same_day:=ext->>'data'=man->>'data';
 bounded:=ext->>'inicio_em' IS NOT NULL AND ext->>'fim_em' IS NOT NULL AND man->>'inicio_em' IS NOT NULL AND man->>'fim_em' IS NOT NULL;
 overlap:=CASE WHEN bounded THEN (ext->>'inicio_em')::timestamptz<(man->>'fim_em')::timestamptz AND (man->>'inicio_em')::timestamptz<(ext->>'fim_em')::timestamptz ELSE same_day AND ext->>'tipo' IN ('caminhada','sono') END;
 overlap:=overlap OR daily AND same_day OR same_day AND coalesce(man->>'horario','')<>'' AND ext->>'horario'=man->>'horario';
 RETURN coalesce(overlap,false) AND NOT(kind='distinct' AND coalesce(daily,false));
END $$;
CREATE FUNCTION hc_review_lab.result(r hc_review_lab.receipts,status text,active boolean) RETURNS jsonb LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('status',status,'active',active,'receipt',jsonb_build_object('version',1,'operation',r.operation,'expected',r.previous,'caseKey',r.case_key,'ordinal',r.ordinal,'case',r.review_case,'choice',r.choice))
$$;
CREATE FUNCTION hc_review_lab.apply(p_request jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE u uuid:=auth.uid();p uuid;c jsonb;q jsonb;k text;op uuid;prior uuid;old hc_review_lab.receipts%ROWTYPE;head hc_review_lab.receipts%ROWTYPE;new_receipt hc_review_lab.receipts%ROWTYPE;
BEGIN
 IF u IS NULL OR NOT hc_review_lab.exact(p_request,ARRAY['version','operation','expected','case','choice']) OR p_request->'version' IS DISTINCT FROM '1'::jsonb OR NOT hc_review_lab.is_uuid(p_request->>'operation') OR (p_request->'expected'<>'null'::jsonb AND NOT hc_review_lab.is_uuid(p_request->>'expected')) OR NOT hc_review_lab.is_uuid(p_request#>>'{case,scope,person_id}') THEN RAISE EXCEPTION 'HC invalid request' USING ERRCODE='23514';END IF;
 p:=(p_request#>>'{case,scope,person_id}')::uuid;c:=p_request->'case';q:=p_request->'choice';op:=(p_request->>'operation')::uuid;prior:=(p_request->>'expected')::uuid;
 IF NOT hc_review_lab.allowed(u,p) THEN RAISE EXCEPTION 'HC scope denied' USING ERRCODE='42501';END IF;
 IF NOT hc_review_lab.validate_case(c,u,p) OR op=prior THEN RAISE EXCEPTION 'HC invalid pair' USING ERRCODE='23514';END IF;
 k:=hc_review_lab.case_key(c);
 PERFORM pg_advisory_xact_lock(hashtextextended('hc-operation:'||u||':'||op,0));
 PERFORM pg_advisory_xact_lock(hashtextextended('hc-case:'||u||':'||p||':'||k,0));
 SELECT * INTO old FROM hc_review_lab.receipts WHERE user_id=u AND operation=op;
 SELECT * INTO head FROM hc_review_lab.receipts WHERE user_id=u AND person_id=p AND case_key=k ORDER BY ordinal DESC LIMIT 1;
 IF old.operation IS NOT NULL THEN
  IF old.person_id<>p OR old.case_key<>k OR old.previous IS DISTINCT FROM prior OR old.review_case<>c OR old.choice<>q THEN RAISE EXCEPTION 'HC operation replay mismatch' USING ERRCODE='23514';END IF;
  RETURN hc_review_lab.result(old,'retry',head.operation=op AND hc_review_lab.current_facts(c,u,p,true));
 END IF;
 IF head.operation IS DISTINCT FROM prior THEN RAISE EXCEPTION 'HC review head conflict' USING ERRCODE='40001';END IF;
 IF NOT hc_review_lab.current_facts(c,u,p,true) OR NOT hc_review_lab.valid_choice(c,q,u,p) THEN RAISE EXCEPTION 'HC fact or decision conflict' USING ERRCODE='23514';END IF;
 INSERT INTO hc_review_lab.receipts VALUES(u,p,k,coalesce(head.ordinal,0)+1,op,prior,c,q) RETURNING * INTO new_receipt;
 RETURN hc_review_lab.result(new_receipt,'applied',true);
END $$;
CREATE FUNCTION hc_review_lab.read(p_person uuid,p_case text) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE u uuid:=auth.uid();head hc_review_lab.receipts%ROWTYPE;
BEGIN
 IF NOT hc_review_lab.allowed(u,p_person) THEN RAISE EXCEPTION 'HC scope denied' USING ERRCODE='42501';END IF;
 IF NOT hc_review_lab.is_hex(p_case) THEN RAISE EXCEPTION 'HC invalid case' USING ERRCODE='23514';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('hc-case:'||u||':'||p_person||':'||p_case,0));
 SELECT * INTO head FROM hc_review_lab.receipts WHERE user_id=u AND person_id=p_person AND case_key=p_case ORDER BY ordinal DESC LIMIT 1;
 IF NOT FOUND THEN RETURN NULL;END IF;
 RETURN hc_review_lab.result(head,'read',hc_review_lab.current_facts(head.review_case,u,p_person,true));
END $$;
CREATE FUNCTION hc_review_lab.heads(p_person uuid,p_ids uuid[]) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE u uuid:=auth.uid();i uuid;v hc_review_lab.fact_versions%ROWTYPE;j jsonb;out jsonb:='[]';
BEGIN
 IF NOT hc_review_lab.allowed(u,p_person) THEN RAISE EXCEPTION 'HC scope denied' USING ERRCODE='42501';END IF;
 IF p_ids IS NULL OR cardinality(p_ids) NOT BETWEEN 1 AND 40 OR cardinality(p_ids)<>(SELECT count(DISTINCT x) FROM unnest(p_ids) x) THEN RAISE EXCEPTION 'HC invalid IDs' USING ERRCODE='23514';END IF;
 FOR i IN SELECT x FROM unnest(p_ids) x ORDER BY x LOOP
  PERFORM hc_review_lab.fact_lock(u,p_person,i);
  SELECT * INTO v FROM hc_review_lab.fact_versions WHERE user_id=u AND person_id=p_person AND fact_id=i ORDER BY revision DESC LIMIT 1;
  IF NOT FOUND OR NOT v.live THEN RAISE EXCEPTION 'HC fact unavailable' USING ERRCODE='23514';END IF;
  SELECT to_jsonb(r) INTO j FROM public.registros_saude r WHERE user_id=u AND person_id=p_person AND id=i;
  IF NOT FOUND OR hc_review_lab.fact_digest(j)<>v.digest THEN RAISE EXCEPTION 'HC fact mismatch' USING ERRCODE='23514';END IF;
  out:=out||jsonb_build_array(jsonb_build_object('id',i,'revision',v.revision,'digest',v.digest));
 END LOOP;
 RETURN out;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA hc_review_lab FROM PUBLIC,anon,authenticated;
RESET ROLE;
GRANT USAGE ON SCHEMA hc_review_lab TO authenticated;
GRANT EXECUTE ON FUNCTION hc_review_lab.apply(jsonb),hc_review_lab.read(uuid,text),hc_review_lab.heads(uuid,uuid[]) TO authenticated;
CREATE FUNCTION public.vault_hc_review_apply(p_request jsonb) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$SELECT hc_review_lab.apply(p_request)$$;
CREATE FUNCTION public.vault_hc_review_read(p_person uuid,p_case text) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$SELECT hc_review_lab.read(p_person,p_case)$$;
CREATE FUNCTION public.vault_hc_review_heads(p_person uuid,p_ids uuid[]) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$SELECT hc_review_lab.heads(p_person,p_ids)$$;
REVOKE ALL ON FUNCTION public.vault_hc_review_apply(jsonb),public.vault_hc_review_read(uuid,text),public.vault_hc_review_heads(uuid,uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.vault_hc_review_apply(jsonb),public.vault_hc_review_read(uuid,text),public.vault_hc_review_heads(uuid,uuid[]) TO authenticated;
CREATE TRIGGER hc_review_observe_fact AFTER INSERT OR UPDATE OR DELETE ON public.registros_saude FOR EACH ROW EXECUTE FUNCTION hc_review_lab.observe_fact();
