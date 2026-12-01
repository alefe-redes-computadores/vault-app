\set ON_ERROR_STOP on
INSERT INTO public.persons VALUES ('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000003');
CREATE FUNCTION public.lab_q(op int,k text,h jsonb,r jsonb) RETURNS jsonb LANGUAGE sql AS $$SELECT jsonb_build_object('version',1,'operation',('00000000-0000-0000-0001-'||lpad(op::text,12,'0'))::uuid,'scope',jsonb_build_object('user_id','00000000-0000-0000-0000-000000000001','person_id','00000000-0000-0000-0000-000000000002'),'id','00000000-0000-0000-0000-000000000005','kind',k,'expected',h,'row',r)$$;
CREATE FUNCTION public.lab_row(n int) RETURNS jsonb LANGUAGE sql AS $$SELECT to_jsonb(jsonb_populate_record(NULL::public.registros_saude,jsonb_build_object('id','00000000-0000-0000-0000-000000000005','user_id','00000000-0000-0000-0000-000000000001','person_id','00000000-0000-0000-0000-000000000002','tipo','peso','source','manual','valor_numerico',n)))-ARRAY['created_at','updated_at']$$;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
DO $$
DECLARE q jsonb;r jsonb;h1 jsonb;h2 jsonb;h3 jsonb;h4 jsonb;h5 jsonb;
BEGIN
 q:=public.lab_q(1,'create','null',public.lab_row(70));r:=public.vault_hc_canonical_write(q);h1:=r->'head';
 IF r->>'status'<>'applied' OR h1->>'revision'<>'1' THEN RAISE EXCEPTION 'create failed';END IF;
 IF public.vault_hc_canonical_write(q)->>'status'<>'retry' THEN RAISE EXCEPTION 'retry failed';END IF;
 BEGIN PERFORM public.vault_hc_canonical_write(public.lab_q(1,'create','null',public.lab_row(71)));RAISE EXCEPTION 'replay mismatch accepted';EXCEPTION WHEN check_violation THEN NULL;END;
 h2:=public.vault_hc_canonical_write(public.lab_q(2,'update',h1,public.lab_row(71)))->'head';
 BEGIN PERFORM public.vault_hc_canonical_write(public.lab_q(3,'update',h1,public.lab_row(72)));RAISE EXCEPTION 'stale accepted';EXCEPTION WHEN serialization_failure THEN NULL;END;
 h3:=public.vault_hc_canonical_write(public.lab_q(4,'update',h2,public.lab_row(70)))->'head';
 IF h3->>'digest'<>h1->>'digest' OR h3->>'revision'<>'3' THEN RAISE EXCEPTION 'ABA revision failed';END IF;
 IF public.vault_hc_canonical_write(q)->>'active'<>'false' THEN RAISE EXCEPTION 'stale ACK active';END IF;
 BEGIN PERFORM public.vault_hc_canonical_write(public.lab_q(5,'update',h1,public.lab_row(73)));RAISE EXCEPTION 'ABA accepted';EXCEPTION WHEN serialization_failure THEN NULL;END;
 BEGIN UPDATE public.registros_saude SET valor_numerico=99 WHERE id=(h1->>'id')::uuid;RAISE EXCEPTION 'legacy DML accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 h4:=public.vault_hc_canonical_write(public.lab_q(6,'delete',h3,'null'))->'head';
 IF h4->>'live'<>'false' OR h4->>'revision'<>'4' THEN RAISE EXCEPTION 'tombstone failed';END IF;
 BEGIN PERFORM public.vault_hc_canonical_write(public.lab_q(7,'create','null',public.lab_row(70)));RAISE EXCEPTION 'resurrection accepted';EXCEPTION WHEN serialization_failure THEN NULL;END;
 BEGIN PERFORM public.vault_hc_canonical_write(public.lab_q(8,'restore',h4,public.lab_row(99)));RAISE EXCEPTION 'changed restore accepted';EXCEPTION WHEN check_violation THEN NULL;END;
 h5:=public.vault_hc_canonical_write(public.lab_q(9,'restore',h4,public.lab_row(70)))->'head';
 IF h5->>'revision'<>'5' OR h5->>'live'<>'true' THEN RAISE EXCEPTION 'restore failed';END IF;
 IF public.vault_hc_canonical_snapshot('00000000-0000-0000-0000-000000000002',(h5->>'id')::uuid)->'head'<>h5 THEN RAISE EXCEPTION 'snapshot mismatch';END IF;
 BEGIN PERFORM * FROM hc_review_lab.write_receipts;RAISE EXCEPTION 'private receipt readable';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
 BEGIN PERFORM public.vault_hc_canonical_write(public.lab_q(10,'update',h5,public.lab_row(88)));RAISE EXCEPTION 'cross-account write accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM public.vault_hc_canonical_snapshot('00000000-0000-0000-0000-000000000002',(h5->>'id')::uuid);RAISE EXCEPTION 'cross-account read accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
RESET ROLE;
DO $$ BEGIN IF (SELECT count(*) FROM hc_review_lab.write_receipts)<>5 THEN RAISE EXCEPTION 'receipt count wrong';END IF;END $$;
SELECT 'CAS sequential PASS' AS evidence;
