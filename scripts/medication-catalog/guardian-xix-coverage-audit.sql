-- Guardian XIX D03/D08: aggregate catalogue-only inventory, no clinical rows.
-- Run with read-only authority. Never write or infer missing clinical fields.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '12000ms';
WITH p AS (
 SELECT product_id,count(*) FILTER(WHERE active) AS n,
 count(*) FILTER(WHERE active AND concentration_value IS NOT NULL AND NULLIF(trim(concentration_unit),'') IS NOT NULL) AS strength,
 count(*) FILTER(WHERE active AND NULLIF(trim(pharmaceutical_form),'') IS NOT NULL) AS form
 FROM public.medication_presentations GROUP BY product_id
), s AS (
 SELECT product_id,count(*) AS n,count(*) FILTER(WHERE source_version_id IS NOT NULL) AS sourced
 FROM public.medication_product_substances GROUP BY product_id
)
SELECT count(*) AS active_products,
 count(*) FILTER(WHERE NULLIF(trim(m.registration_number),'') IS NULL) AS missing_registration,
 count(*) FILTER(WHERE NULLIF(trim(m.manufacturer),'') IS NULL) AS missing_manufacturer,
 count(*) FILTER(WHERE m.source_version_id IS NULL) AS missing_source,
 count(*) FILTER(WHERE COALESCE(s.n,0)=0) AS missing_substance_links,
 count(*) FILTER(WHERE COALESCE(s.n,0)>COALESCE(s.sourced,0)) AS unsourced_links,
 count(*) FILTER(WHERE COALESCE(p.n,0)=0) AS missing_active_presentations,
 count(*) FILTER(WHERE COALESCE(p.n,0)>0 AND COALESCE(p.strength,0)=0) AS missing_structured_strength,
 count(*) FILTER(WHERE COALESCE(p.n,0)>0 AND COALESCE(p.form,0)=0) AS missing_structured_form
FROM public.medication_products m LEFT JOIN p ON p.product_id=m.id LEFT JOIN s ON s.product_id=m.id WHERE m.active;

SELECT count(*) AS presentation_rows,count(*) FILTER(WHERE active) AS active_rows,
 count(*) FILTER(WHERE active AND source_version_id IS NULL) AS missing_active_source,
 count(*) FILTER(WHERE active AND concentration_value IS NOT NULL AND NULLIF(trim(concentration_unit),'') IS NOT NULL) AS with_structured_strength,
 count(*) FILTER(WHERE active AND NULLIF(trim(pharmaceutical_form),'') IS NOT NULL) AS with_structured_form
FROM public.medication_presentations;

SELECT count(*) AS documentary_rows,count(*) FILTER(WHERE review_status='verified') AS verified_rows,
 count(*) FILTER(WHERE source_version_id IS NULL OR NULLIF(trim(source_document_sha256),'') IS NULL) AS missing_version_or_hash
FROM public.medication_use_evidence;

SELECT count(*) AS source_versions,count(*) FILTER(WHERE active) AS active_versions,
 count(*) FILTER(WHERE active AND source_updated_at IS NULL) AS unknown_upstream_date,
 count(*) FILTER(WHERE active AND content_hash IS NULL) AS missing_dedicated_hash
FROM public.medication_catalog_versions;

-- Duplicate registrations are review candidates, never merge instructions.
SELECT count(*) AS repeated_registration_groups,COALESCE(sum(n),0) AS rows_in_groups
FROM (SELECT count(*) AS n FROM public.medication_products
 WHERE active AND NULLIF(trim(registration_number),'') IS NOT NULL
 GROUP BY trim(registration_number) HAVING count(*)>1) groups;
ROLLBACK;
