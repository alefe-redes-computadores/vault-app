-- Guardian XIV H03: additive repair for exact ANVISA registration 143810272 only.
-- Evidence: ANVISA dossier 25351828440202027, label 35309456, pp. 6 and 9;
-- CIMED patient leaflet 102004-B, p.2. FDA UNII V1Q0O9OJ9Z confirms
-- chlorphenamine/chlorpheniramine maleate identity; do not conflate dexchlorpheniramine.
-- Execute ONLY after laboratory acceptance. No personal medication, prescription,
-- stock, dose, legacy registration or other product is modified.
DO $repair$
DECLARE
  p uuid;
  v uuid;
  s uuid;
  i record;
BEGIN
  SELECT id INTO STRICT p FROM public.medication_products
   WHERE registration_number='143810272' AND product_name_normalized='cimegripe'
     AND manufacturer='CIMED INDUSTRIA S.A' AND active;
  -- Refuse ambiguity, partial foreign relations or conflicting presentation ownership.
  IF EXISTS (SELECT 1 FROM public.medication_product_substances l
    JOIN public.medication_substances a ON a.id=l.substance_id
    WHERE l.product_id=p AND a.canonical_name_normalized NOT IN
      ('paracetamol','maleato de clorfenamina','cloridrato de fenilefrina')) THEN
    RAISE EXCEPTION 'H03: unexpected ingredient relation; manual reconciliation required';
  END IF;
  IF EXISTS (SELECT 1 FROM public.medication_presentations
    WHERE external_registration IN ('1438102720019','1438102720035') AND product_id<>p) THEN
    RAISE EXCEPTION 'H03: presentation belongs to another product';
  END IF;
  INSERT INTO public.medication_catalog_versions(source_key,source_name,source_url,version,active,notes)
  VALUES ('anvisa_rotulagem_cimegripe_143810272','Anvisa — rotulagem Cimegripe, registro 143810272',
    'https://consultas.anvisa.gov.br/api/consulta/medicamento/1/25351828440202027/rotulo/P/35309456?Authorization=Guest',
    '35309456',true,'Páginas 6 e 9: composição e embalagens de 10 e 20 cápsulas. Fonte complementar: https://bula.cimedremedios.com.br/009/001/006/006/102004/102004-B.pdf ; sinonímia: https://precision.fda.gov/uniisearch/srs/unii/V1Q0O9OJ9Z')
  ON CONFLICT(source_key,version) DO NOTHING;
  SELECT id INTO STRICT v FROM public.medication_catalog_versions
    WHERE source_key='anvisa_rotulagem_cimegripe_143810272' AND version='35309456' AND active
      AND source_url='https://consultas.anvisa.gov.br/api/consulta/medicamento/1/25351828440202027/rotulo/P/35309456?Authorization=Guest';
  FOR i IN SELECT * FROM (VALUES ('paracetamol',1),('maleato de clorfenamina',2),('cloridrato de fenilefrina',3)) AS x(n,pos) LOOP
    SELECT id INTO STRICT s FROM public.medication_substances
      WHERE canonical_name_normalized=i.n AND active;
    INSERT INTO public.medication_product_substances(product_id,substance_id,source_version_id,position,is_primary)
      VALUES(p,s,v,i.pos,false) ON CONFLICT(product_id,substance_id) DO NOTHING;
  END LOOP;
  FOR i IN SELECT * FROM (VALUES ('1438102720019',10,'7896523210889'),('1438102720035',20,'7896523209576')) AS x(reg,qty,barcode) LOOP
    IF EXISTS (SELECT 1 FROM public.medication_presentations WHERE external_registration=i.reg
      AND (product_id<>p OR NOT active OR pharmaceutical_form_normalized IS DISTINCT FROM 'capsula dura'
        OR package_description IS DISTINCT FROM i.qty||' cápsulas duras')) THEN
      RAISE EXCEPTION 'H03: existing presentation % conflicts; preserve and review',i.reg;
    END IF;
    INSERT INTO public.medication_presentations(product_id,presentation_label,pharmaceutical_form,pharmaceutical_form_normalized,package_description,source_version_id,external_id,external_registration,active)
      SELECT p,'400 mg + 4 mg + 4 mg — cápsula dura — '||i.qty||' cápsulas','Cápsula dura','capsula dura',i.qty||' cápsulas duras',v,i.reg,i.reg,true
      WHERE NOT EXISTS (SELECT 1 FROM public.medication_presentations WHERE product_id=p AND external_registration=i.reg);
  END LOOP;
END
$repair$;
