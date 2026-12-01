\set ON_ERROR_STOP on
-- Disposable PostgreSQL only, after the pinned HC canonical schemas and test.sql.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'vault_macro03_hc_lab'
    OR current_setting('vault.macro03_lab',true) IS DISTINCT FROM 'on'
    OR to_regclass('hc_review_lab.write_receipts') IS NULL THEN
  RAISE EXCEPTION 'HC lab only';
 END IF;
END $$;
-- The upstream psql fixture used a legacy GUC. PostgREST supplies a JSON claim.
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),
    nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
$$;
INSERT INTO public.persons(id,user_id) VALUES
 ('00000000-0000-0000-0000-000000000006','00000000-0000-0000-0000-000000000001');
COMMIT;
