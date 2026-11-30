CREATE FUNCTION vault_nutrition_f2_review.pair_json(j jsonb) RETURNS text LANGUAGE plpgsql IMMUTABLE STRICT SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE s text;
BEGIN
 CASE jsonb_typeof(j)
 WHEN 'object' THEN SELECT '{'||coalesce(string_agg(to_jsonb(key)::text||':'||vault_nutrition_f2_review.pair_json(value),',' ORDER BY key COLLATE "C"),'')||'}' INTO s FROM jsonb_each(j);
 WHEN 'array' THEN SELECT '['||coalesce(string_agg(vault_nutrition_f2_review.pair_json(value),',' ORDER BY ordinality),'')||']' INTO s FROM jsonb_array_elements(j) WITH ORDINALITY;
 WHEN 'number' THEN s:=trim_scale((j#>>'{}')::numeric)::text;
 ELSE s:=j::text; END CASE; RETURN s;
END $$;
CREATE FUNCTION vault_nutrition_f2_review.pair_evidence(j jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT j->'nutrition_f2'->'items'->(j#>>'{items,0,id}')#>'{payload,composition,externalMeal}'
$$;
CREATE FUNCTION vault_nutrition_f2_review.pair_digest(j jsonb) RETURNS text LANGUAGE plpgsql IMMUTABLE STRICT SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE e jsonb; f jsonb; ids jsonb; sc jsonb;
BEGIN
 e:=vault_nutrition_f2_review.pair_evidence(j);sc:=jsonb_build_object('user_id',j->'user_id','person_id',j->'person_id');
 IF e IS NOT NULL THEN
 SELECT jsonb_agg(value->'id' ORDER BY ordinality) INTO ids FROM jsonb_array_elements(j->'items') WITH ORDINALITY;
 f:=jsonb_build_array('external',j->'id',sc,j->'day',j->'time',j->'kind',j->'custom_label',ids,e->'record',e->'offsetMinutes',e->'civilDay',e->'civilTime');
 ELSE f:=jsonb_build_array('manual',j->'id',sc,j->'revision',j->'day',j->'time',j->'kind',j->'custom_label',j->'plan_version_id',j->'items',j->'notes',j->'nutrition_f2'); END IF;
 RETURN encode(sha256(convert_to(vault_nutrition_f2_review.pair_json(f),'UTF8')),'hex');
END $$;
CREATE FUNCTION vault_nutrition_f2_review.valid_external(u uuid,p uuid,j jsonb) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE e jsonb; q jsonb; v jsonb; prior text:=''; sid text;
BEGIN
 e:=vault_nutrition_f2_review.pair_evidence(j);
 IF e->'schema' IS DISTINCT FROM '2'::jsonb THEN RETURN vault_nutrition_f2_review.valid_external_v1(u,p,j);END IF;
 q:=e->'overlapPairs';
 IF e->'overlapConfirmed' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(q) IS DISTINCT FROM 'array' THEN RETURN false;END IF;
 IF jsonb_array_length(q) NOT BETWEEN 1 AND 40 THEN RETURN false;END IF;
 FOR v IN SELECT value FROM jsonb_array_elements(q) LOOP
 IF jsonb_typeof(v) IS DISTINCT FROM 'object' OR NOT v ?& ARRAY['id','digest'] OR (v-ARRAY['id','digest'])<>'{}'::jsonb OR jsonb_typeof(v->'id') IS DISTINCT FROM 'string' OR jsonb_typeof(v->'digest') IS DISTINCT FROM 'string' OR coalesce(v->>'id','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' OR coalesce(v->>'digest','') !~ '^[0-9a-f]{64}$' OR (v->>'id') COLLATE "C" <= prior COLLATE "C" OR v->>'id'=j->>'id' THEN RETURN false;END IF;
 prior:=v->>'id';
 END LOOP;
 sid:=j#>>'{items,0,id}';
 RETURN vault_nutrition_f2_review.valid_external_v1(u,p,jsonb_set(j,ARRAY['nutrition_f2','items',sid,'payload','composition','externalMeal'],(e-'overlapPairs')||'{"schema":1}'::jsonb));
END $$;
CREATE FUNCTION vault_nutrition_f2_review.external_transition(a jsonb,b jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE x jsonb; y jsonb;
BEGIN
 x:=vault_nutrition_f2_review.pair_evidence(a);y:=vault_nutrition_f2_review.pair_evidence(b);
 IF x IS NOT NULL AND y->'schema'='2'::jsonb AND b->>'deleted_at' IS NULL AND a->'items'=b->'items' AND (x-ARRAY['schema','overlapConfirmed','overlapPairs'])=(y-ARRAY['schema','overlapConfirmed','overlapPairs']) THEN RETURN true;END IF;
 RETURN vault_nutrition_f2_review.external_transition_v1(a,b);
END $$;
CREATE FUNCTION vault_nutrition_f2_review.valid_pairs(u uuid,p uuid,j jsonb) RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE e jsonb; q jsonb; m public.vital_meals%ROWTYPE; o jsonb; a jsonb; b jsonb;
BEGIN
 e:=vault_nutrition_f2_review.pair_evidence(j);
 IF e->'schema' IS DISTINCT FROM '2'::jsonb OR j->>'deleted_at' IS NOT NULL THEN RETURN true;END IF;
 FOR q IN SELECT value FROM jsonb_array_elements(e->'overlapPairs') LOOP
 SELECT * INTO m FROM public.vital_meals WHERE user_id=u AND person_id=p AND id=(q->>'id')::uuid AND deleted_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RETURN false;END IF;
 o:=to_jsonb(m);
 IF vault_nutrition_f2_review.pair_digest(o) IS DISTINCT FROM q->>'digest' THEN RETURN false;END IF;
 a:=e->'record';b:=vault_nutrition_f2_review.external_record(o);
 IF b IS NOT NULL THEN
 IF (a->>'origin'=b->>'origin' AND a->>'recordId'=b->>'recordId') OR NOT ((a->>'start')::timestamptz<(b->>'end')::timestamptz AND (b->>'start')::timestamptz<(a->>'end')::timestamptz) THEN RETURN false;END IF;
 ELSE IF m.day::text IS DISTINCT FROM j->>'day' OR NOT (m.kind=j->>'kind' OR m.time IS NULL OR m.kind='custom' OR j->>'kind'='custom') THEN RETURN false;END IF;END IF;
 END LOOP; RETURN true;
END $$;
CREATE FUNCTION vault_nutrition_f2_review.valid_archive_pair(u uuid,p uuid,j jsonb,reason text) RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE k text[]; m public.vital_meals%ROWTYPE; o jsonb; a jsonb; b jsonb; x jsonb; y jsonb;
BEGIN
 k:=regexp_match(reason,'^(.+) \| Revisão de par v2: manter ([0-9a-f-]{36}) ([0-9a-f]{64}); arquivar ([0-9a-f-]{36}) ([0-9a-f]{64})$');
 IF k IS NULL OR position(' | Revisão de par v2:' in k[1])>0 OR k[2]=k[4] OR k[4] IS DISTINCT FROM j->>'id' OR j->>'deleted_at' IS NOT NULL OR k[5] IS DISTINCT FROM vault_nutrition_f2_review.pair_digest(j) THEN RETURN false;END IF;
 IF k[2] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN false;END IF;
 SELECT * INTO m FROM public.vital_meals WHERE user_id=u AND person_id=p AND id=k[2]::uuid AND deleted_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RETURN false;END IF;
 o:=to_jsonb(m);
 IF k[3] IS DISTINCT FROM vault_nutrition_f2_review.pair_digest(o) THEN RETURN false;END IF;
 a:=vault_nutrition_f2_review.external_record(j);b:=vault_nutrition_f2_review.external_record(o);
 IF a IS NULL AND b IS NULL THEN RETURN false;END IF;
 IF a IS NOT NULL AND b IS NOT NULL THEN RETURN (a->>'origin'=b->>'origin' AND a->>'recordId'=b->>'recordId') OR ((a->>'start')::timestamptz<(b->>'end')::timestamptz AND (b->>'start')::timestamptz<(a->>'end')::timestamptz);END IF;
 IF a IS NULL THEN x:=o;y:=j;ELSE x:=j;y:=o;END IF;
 RETURN x->>'day'=y->>'day' AND (x->>'kind'=y->>'kind' OR y->>'time' IS NULL OR x->>'kind'='custom' OR y->>'kind'='custom');
END $$;
REVOKE ALL ON FUNCTION vault_nutrition_f2_review.valid_archive_pair(uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION vault_nutrition_f2_review.pair_json(jsonb),vault_nutrition_f2_review.pair_evidence(jsonb),vault_nutrition_f2_review.pair_digest(jsonb),vault_nutrition_f2_review.valid_external(uuid,uuid,jsonb),vault_nutrition_f2_review.external_transition(jsonb,jsonb),vault_nutrition_f2_review.valid_pairs(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
