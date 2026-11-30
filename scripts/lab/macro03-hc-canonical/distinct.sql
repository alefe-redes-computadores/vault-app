\set ON_ERROR_STOP on
-- Runs after the original sequential and concurrent CAS assertions.
CREATE FUNCTION public.lab_distinct_request(op int,target uuid,source_id text) RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_set(public.lab_q(op,'create','null',public.lab_row(71)||jsonb_build_object('id',target,'source','health_connect','source_record_id','com.sec.android.app.shealth:peso:'||source_id,'data','2026-01-01','horario','10:00')), '{id}',to_jsonb(target))
$$;
CREATE FUNCTION public.lab_distinct_review(op int,source_id text,head jsonb) RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object('version',1,'operation',('00000000-0000-0000-0002-'||lpad(op::text,12,'0'))::uuid,'expected',null,'case',jsonb_build_object('scope',jsonb_build_object('user_id','00000000-0000-0000-0000-000000000001','person_id','00000000-0000-0000-0000-000000000002'),'facts',jsonb_build_array(head-'live'),'source',jsonb_build_object('identity',encode(sha256(convert_to('["hc-source-id-v1",{"person_id":"00000000-0000-0000-0000-000000000002","user_id":"00000000-0000-0000-0000-000000000001"},"com.sec.android.app.shealth","peso","'||source_id||'"]','UTF8')),'hex'),'digest',repeat('a',64),'aggregate',false)),'choice',jsonb_build_object('kind','distinct'))
$$;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
DO $$
DECLARE h jsonb;q jsonb;v jsonb;outcome jsonb;target uuid:='00000000-0000-0000-0000-000000000006';
BEGIN
 h:=public.vault_hc_canonical_snapshot('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000005')->'head';
 h:=public.vault_hc_canonical_write(public.lab_q(20,'update',h,public.lab_row(74)||jsonb_build_object('data','2026-01-01','horario','10:00')))->'head';
 q:=public.lab_distinct_request(21,target,'distinct-1');v:=public.lab_distinct_review(21,'distinct-1',h);
 BEGIN PERFORM public.vault_hc_canonical_write(q);RAISE EXCEPTION 'overlap without review accepted';EXCEPTION WHEN serialization_failure THEN NULL;END;
 BEGIN PERFORM public.vault_hc_canonical_distinct(q,public.lab_distinct_review(21,'other-source',h));RAISE EXCEPTION 'different source accepted';EXCEPTION WHEN check_violation THEN NULL;END;
 outcome:=public.vault_hc_canonical_distinct(q,v);
 IF outcome#>>'{write,status}'<>'applied' OR outcome#>>'{review,status}'<>'applied' THEN RAISE EXCEPTION 'coupled apply failed';END IF;
 outcome:=public.vault_hc_canonical_distinct(q,v);
 IF outcome#>>'{write,status}'<>'retry' OR outcome#>>'{review,status}'<>'retry' THEN RAISE EXCEPTION 'coupled retry failed';END IF;
 BEGIN PERFORM public.vault_hc_canonical_write(q);RAISE EXCEPTION 'coupling stripped on replay';EXCEPTION WHEN check_violation THEN NULL;END;
 BEGIN PERFORM public.vault_hc_canonical_distinct(q,public.lab_distinct_review(22,'distinct-1',h));RAISE EXCEPTION 'changed review accepted';EXCEPTION WHEN check_violation THEN NULL;END;
 IF public.vault_hc_canonical_snapshot('00000000-0000-0000-0000-000000000002',target)#>>'{head,revision}'<>'1' THEN RAISE EXCEPTION 'fact duplicated';END IF;
END $$;
DO $$
DECLARE p uuid:='00000000-0000-0000-0000-000000000002'; manual_id uuid:='00000000-0000-0000-0000-000000000005'; external_id uuid:='00000000-0000-0000-0000-000000000006'; other uuid:='00000000-0000-0000-0000-000000000007'; h jsonb; old_external jsonb; q jsonb; safe jsonb; after_note jsonb;
BEGIN
 h:=public.vault_hc_canonical_snapshot(p,manual_id)->'head';
 old_external:=public.vault_hc_canonical_snapshot(p,external_id)->'head';
 q:=jsonb_set(public.lab_q(31,'create','null',public.lab_row(73)||jsonb_build_object('id',other,'data','2026-01-01','horario','10:00')), '{id}',to_jsonb(other));
 BEGIN PERFORM public.vault_hc_canonical_write(q);RAISE EXCEPTION 'reverse create bypass';EXCEPTION WHEN serialization_failure THEN NULL;END;
 IF public.vault_hc_canonical_snapshot(p,other)->'head' IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'rejected fact persisted';END IF;
 safe:=public.vault_hc_canonical_write(jsonb_set(q,'{row,horario}','"09:00"'))->'head';
 BEGIN PERFORM public.vault_hc_canonical_write(jsonb_set(jsonb_set(jsonb_set(q,'{kind}','"update"'),'{expected}',safe),'{operation}','"00000000-0000-0000-0001-000000000032"'));RAISE EXCEPTION 'reverse update bypass';EXCEPTION WHEN serialization_failure THEN NULL;END;
 IF public.vault_hc_canonical_snapshot(p,other)->'head' IS DISTINCT FROM safe THEN RAISE EXCEPTION 'rejected update changed head';END IF;
 after_note:=public.vault_hc_canonical_write(public.lab_q(33,'update',h,public.lab_row(74)||jsonb_build_object('data','2026-01-01','horario','10:00','observacoes','reviewed note')))->'head';
 IF after_note->>'revision' IS NOT DISTINCT FROM h->>'revision' THEN RAISE EXCEPTION 'metadata edit did not advance revision';END IF;
 BEGIN PERFORM public.vault_hc_canonical_write(public.lab_q(34,'delete',h,'null'));RAISE EXCEPTION 'stale related delete accepted';EXCEPTION WHEN serialization_failure THEN NULL;END;
 IF public.vault_hc_canonical_snapshot(p,external_id)->'head' IS DISTINCT FROM old_external THEN RAISE EXCEPTION 'related imported fact changed';END IF;
END $$;
RESET ROLE;
DO $$ BEGIN IF (SELECT count(*) FROM hc_review_lab.write_receipts WHERE review_digest IS NOT NULL)<>1 THEN RAISE EXCEPTION 'coupled receipt count';END IF;END $$;
SELECT 'CAS distinct review atomic PASS' AS evidence;
