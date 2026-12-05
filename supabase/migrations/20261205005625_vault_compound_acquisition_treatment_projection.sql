-- Existing acquisition envelopes may carry the device's relation projection in
-- tratamento_ids. Reconcile only that read-only projection against the scoped
-- join table. All other pre/postimages, the request ledger and child CAS stay exact.
BEGIN;
GRANT CREATE ON SCHEMA vault_macro02_private TO vault_macro02_worker;
SET LOCAL ROLE vault_macro02_worker;
DO $migration$
DECLARE
  target regprocedure := 'vault_macro02_private.commit_compound_r6(jsonb)'::regprocedure;
  source text := pg_get_functiondef(target);
  declaration text := 'a jsonb;b jsonb;s jsonb;m jsonb; l jsonb; c jsonb; r jsonb; x jsonb; actual jsonb; expected jsonb;';
  preimage text := 'IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION ''M02_R6_MED_PREIMAGE'';END IF;';
  postimage text := 'IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION ''M02_R6_MED_POSTIMAGE'';END IF;';
BEGIN
  IF cardinality(string_to_array(source,declaration)) <> 2
     OR cardinality(string_to_array(source,preimage)) <> 2
     OR cardinality(string_to_array(source,postimage)) <> 2 THEN
    RAISE EXCEPTION 'Unexpected compound writer revision';
  END IF;
  source := replace(source,declaration,declaration || ' relation_projection jsonb; original_treatment_ids jsonb;');
  source := replace(source,preimage,$pre$
  IF actual IS DISTINCT FROM expected THEN
    IF kind IS DISTINCT FROM 'acquisition' OR actual IS NULL
       OR (actual - 'tratamento_ids') IS DISTINCT FROM (expected - 'tratamento_ids')
       OR a->'tratamento_ids' IS DISTINCT FROM b->'tratamento_ids' THEN
      RAISE EXCEPTION 'M02_R6_MED_PREIMAGE';
    END IF;
    SELECT COALESCE(jsonb_agg(t.id::text ORDER BY t.id), '[]'::jsonb) INTO relation_projection
      FROM public.medicamento_tratamentos mt
      JOIN public.tratamentos t ON t.id = mt.tratamento_id
      WHERE mt.medicamento_id = mid AND t.user_id = uid AND t.person_id = pid;
    IF a->'tratamento_ids' IS DISTINCT FROM relation_projection THEN
      RAISE EXCEPTION 'M02_R6_MED_PREIMAGE';
    END IF;
    original_treatment_ids := actual->'tratamento_ids';
  END IF;
  $pre$);
  source := replace(source,postimage,$post$
  IF original_treatment_ids IS NOT NULL THEN
    expected := jsonb_set(expected, '{tratamento_ids}', original_treatment_ids, false);
  END IF;
  IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'M02_R6_MED_POSTIMAGE';END IF;
  $post$);
  EXECUTE source;
END
$migration$;

RESET ROLE;
REVOKE CREATE ON SCHEMA vault_macro02_private FROM vault_macro02_worker;
COMMIT;
