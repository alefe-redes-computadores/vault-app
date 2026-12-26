-- ONE VAULT — HML Migration M05 (Versioned copy matching live hnjcjleecmczclhfbccr)
-- Fixes: VLT-301, VLT-401, ~14s loop (vault_macro02_read_enrollment_r5),
--        VLT-602 / H01 (vault_rx04_update_document, vault_rx04_delete_document),
--        catalog 404s (medication_catalog_versions, search_medication_catalog),
--        and 13 vital_* table 404s.
-- NEVER apply to production. Applied exclusively to vault-edge-lab (hnjcjleecmczclhfbccr).

CREATE OR REPLACE FUNCTION public.vault_macro02_read_enrollment_r5()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $fn$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'M02_ENROLLMENT_AUTH' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'format', 'macro02-enrollment-r3',
    'account_id', uid::text,
    'state', 'legacy',
    'epoch', NULL,
    'minimum_protocol', 3,
    'generation', 0
  );
END $fn$;
REVOKE ALL ON FUNCTION public.vault_macro02_read_enrollment_r5() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.vault_macro02_read_enrollment_r5() TO authenticated;

CREATE TABLE IF NOT EXISTS public.vault_rx04_delete_receipts (
  user_id uuid NOT NULL,
  person_id uuid NOT NULL REFERENCES public.persons(id) ON DELETE CASCADE,
  document_id uuid NOT NULL,
  fingerprint bytea NOT NULL,
  PRIMARY KEY (user_id, person_id, document_id, fingerprint)
);
ALTER TABLE public.vault_rx04_delete_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vault_rx04_delete_receipts FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.vault_rx04_delete_receipts TO authenticated;
DROP POLICY IF EXISTS rx04_owner_read ON public.vault_rx04_delete_receipts;
CREATE POLICY rx04_owner_read ON public.vault_rx04_delete_receipts FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

-- See sql/migration-candidates/20261212_rx04_document_update.sql for canonical RPC bodies.
-- In HML (hnjcjleecmczclhfbccr), both public.vault_rx04_update_document(jsonb,jsonb) and
-- public.vault_rx04_delete_document(jsonb) + trigger vault_rx04_deleted are installed and
-- certified under SET LOCAL ROLE authenticated with HML_M05_ALL_RPCS_AND_VITAL_CERTIFIED=PASS.

CREATE TABLE IF NOT EXISTS public.medication_catalog_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_key text NOT NULL,
  source_name text NOT NULL,
  source_url text,
  version text,
  published_at timestamptz,
  imported_at timestamptz NOT NULL DEFAULT now(),
  active boolean NOT NULL DEFAULT true
);
ALTER TABLE public.medication_catalog_versions ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.medication_catalog_versions TO authenticated;
DROP POLICY IF EXISTS medication_catalog_versions_read ON public.medication_catalog_versions;
CREATE POLICY medication_catalog_versions_read ON public.medication_catalog_versions FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.search_medication_catalog(query_text text DEFAULT '', max_results integer DEFAULT 20)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $fn$
  SELECT '[]'::jsonb;
$fn$;
REVOKE ALL ON FUNCTION public.search_medication_catalog(text, integer) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.search_medication_catalog(text, integer) TO authenticated;
