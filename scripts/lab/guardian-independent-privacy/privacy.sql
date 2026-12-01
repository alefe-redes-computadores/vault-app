\set ON_ERROR_STOP on
INSERT INTO public.persons VALUES ('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000003');
CREATE FUNCTION public.lab_q(op int,k text,h jsonb,r jsonb) RETURNS jsonb LANGUAGE sql AS $$SELECT jsonb_build_object('version',1,'operation',('00000000-0000-0000-0001-'||lpad(op::text,12,'0'))::uuid,'scope',jsonb_build_object('user_id','00000000-0000-0000-0000-000000000001','person_id','00000000-0000-0000-0000-000000000002'),'id','00000000-0000-0000-0000-000000000005','kind',k,'expected',h,'row',r)$$;
CREATE FUNCTION public.lab_row(n int) RETURNS jsonb LANGUAGE sql AS $$SELECT to_jsonb(jsonb_populate_record(NULL::public.registros_saude,jsonb_build_object('id','00000000-0000-0000-0000-000000000005','user_id','00000000-0000-0000-0000-000000000001','person_id','00000000-0000-0000-0000-000000000002','tipo','peso','source','manual','valor_numerico',n)))-ARRAY['created_at','updated_at']$$;

INSERT INTO public.persons VALUES ('00000000-0000-0000-0000-000000000006','00000000-0000-0000-0000-000000000001');
DO $$
DECLARE t text; r text;
BEGIN
  IF current_database() <> 'vault_macro03_hc_lab' OR current_setting('vault.macro03_lab',true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Refuse non-lab database';
  END IF;
  FOREACH t IN ARRAY ARRAY['fact_versions','receipts','write_receipts'] LOOP
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid=('hc_review_lab.'||t)::regclass) THEN
      RAISE EXCEPTION 'RLS absent on %', t;
    END IF;
    FOREACH r IN ARRAY ARRAY['authenticated','anon'] LOOP
      IF has_table_privilege(r,'hc_review_lab.'||t,'SELECT,INSERT,UPDATE,DELETE') THEN
        RAISE EXCEPTION 'Direct metadata privilege: % %',r,t;
      END IF;
    END LOOP;
  END LOOP;
  IF (SELECT rolcanlogin OR rolbypassrls OR rolsuper FROM pg_roles WHERE rolname='vault_hc_review_worker_lab') THEN
    RAISE EXCEPTION 'Privileged worker';
  END IF;
  IF has_function_privilege('anon','public.vault_hc_canonical_write(jsonb)','EXECUTE')
     OR has_function_privilege('anon','public.vault_hc_canonical_snapshot(uuid,uuid)','EXECUTE')
     OR has_function_privilege('anon','public.vault_hc_review_read(uuid,text)','EXECUTE') THEN
    RAISE EXCEPTION 'Unexpected anonymous RPC access';
  END IF;
  RAISE NOTICE 'PASS: laboratory RLS, ACL and worker boundary';
END $$;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
DO $$
DECLARE q jsonb; ack jsonb; h jsonb; snapshot jsonb; fact uuid := '00000000-0000-0000-0000-000000000005';
BEGIN
  q:=public.lab_q(1,'create','null',public.lab_row(70)||jsonb_build_object('nome','QA_SENTINEL_PRIVATE'));
  ack:=public.vault_hc_canonical_write(q); h:=ack->'head';
  IF ack->>'status' IS DISTINCT FROM 'applied' OR ack::text LIKE '%QA_SENTINEL_PRIVATE%'
     OR ack::text LIKE '%valor_numerico%' OR ack::text LIKE '%source_record_id%' THEN RAISE EXCEPTION 'Unexpected receipt payload'; END IF;
  snapshot:=public.vault_hc_canonical_snapshot('00000000-0000-0000-0000-000000000006',fact);
  IF snapshot->'row' IS DISTINCT FROM 'null'::jsonb OR snapshot->'head' IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'Dependent scope leaked'; END IF;
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
  BEGIN
    PERFORM public.vault_hc_canonical_snapshot('00000000-0000-0000-0000-000000000002',fact);
    RAISE EXCEPTION 'Foreign account read unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
  IF (public.vault_hc_canonical_write(public.lab_q(2,'delete',h,'null'))->'head'->>'live') IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Deletion did not leave a tombstone'; END IF;
  IF (public.vault_hc_canonical_write(q)->>'active') IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Lost ACK retry revived a deleted proof'; END IF;
  RAISE NOTICE 'PASS: scoped reads, minimized ACK, authorized deletion and inactive stale receipt';
END $$;
RESET ROLE;
