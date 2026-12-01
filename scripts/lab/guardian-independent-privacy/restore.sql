
DO $$
DECLARE t text;
BEGIN
  IF current_database()<>'vault_macro03_hc_lab_restore' OR current_setting('vault.macro03_lab',true) IS DISTINCT FROM 'on'
    THEN RAISE EXCEPTION 'Expected isolated restored database'; END IF;
  IF EXISTS(SELECT 1 FROM public.registros_saude WHERE id='00000000-0000-0000-0000-000000000005') THEN RAISE EXCEPTION 'Deleted fact restored'; END IF;
  IF NOT EXISTS(SELECT 1 FROM hc_review_lab.fact_versions WHERE fact_id='00000000-0000-0000-0000-000000000005' AND NOT live) THEN RAISE EXCEPTION 'Tombstone lost in backup'; END IF;
  FOREACH t IN ARRAY ARRAY['fact_versions','receipts','write_receipts'] LOOP
    IF has_table_privilege('authenticated','hc_review_lab.'||t,'SELECT') OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid=('hc_review_lab.'||t)::regclass) THEN
      RAISE EXCEPTION 'Restored ACL/RLS regression';
    END IF;
  END LOOP;
  IF NOT EXISTS(SELECT 1 FROM hc_review_lab.write_receipts WHERE person_id='00000000-0000-0000-0000-000000000002') THEN RAISE EXCEPTION 'Missing receipt fixture'; END IF;
  DELETE FROM public.persons WHERE id='00000000-0000-0000-0000-000000000002';
  IF EXISTS(SELECT 1 FROM hc_review_lab.fact_versions WHERE person_id='00000000-0000-0000-0000-000000000002') OR
     EXISTS(SELECT 1 FROM hc_review_lab.write_receipts WHERE person_id='00000000-0000-0000-0000-000000000002') THEN
     RAISE EXCEPTION 'Deleted person retained linked metadata';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.persons WHERE id='00000000-0000-0000-0000-000000000006') THEN RAISE EXCEPTION 'Deletion crossed person boundary'; END IF;
  RAISE NOTICE 'PASS: restored ACL, tombstone and scoped person cascade';
END $$;
