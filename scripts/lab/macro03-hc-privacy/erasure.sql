\set ON_ERROR_STOP on
-- Synthetic authorized destructive action in a rolled-back lab transaction.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'vault_macro03_hc_lab'
    OR current_setting('vault.macro03_lab',true) IS DISTINCT FROM 'on' THEN
  RAISE EXCEPTION 'HC lab only';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM hc_review_lab.write_receipts
  WHERE user_id='00000000-0000-0000-0000-000000000001') THEN
  RAISE EXCEPTION 'Missing test fixture receipts';
 END IF;
END $$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
DO $$
DECLARE p uuid:='00000000-0000-0000-0000-000000000002';
 i uuid:='00000000-0000-0000-0000-000000000005'; h jsonb; outcome jsonb;
BEGIN
 h:=public.vault_hc_canonical_snapshot(p,i)->'head';
 IF h->>'live' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Missing live fact'; END IF;
 outcome:=public.vault_hc_canonical_write(public.lab_q(987,'delete',h,'null'));
 IF outcome#>>'{head,live}' IS DISTINCT FROM 'false' THEN
  RAISE EXCEPTION 'Canonical delete failed';
 END IF;
END $$;
RESET ROLE;
DELETE FROM public.persons WHERE user_id='00000000-0000-0000-0000-000000000001';
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM public.registros_saude WHERE user_id='00000000-0000-0000-0000-000000000001')
    OR EXISTS (SELECT 1 FROM hc_review_lab.fact_versions WHERE user_id='00000000-0000-0000-0000-000000000001')
    OR EXISTS (SELECT 1 FROM hc_review_lab.write_receipts WHERE user_id='00000000-0000-0000-0000-000000000001')
    OR EXISTS (SELECT 1 FROM hc_review_lab.receipts WHERE user_id='00000000-0000-0000-0000-000000000001')
    OR EXISTS (SELECT 1 FROM public.persons WHERE user_id='00000000-0000-0000-0000-000000000001')
    OR NOT EXISTS (SELECT 1 FROM public.persons WHERE user_id='00000000-0000-0000-0000-000000000003') THEN
  RAISE EXCEPTION 'Erasure or foreign scope failed';
 END IF;
END $$;
ROLLBACK;
