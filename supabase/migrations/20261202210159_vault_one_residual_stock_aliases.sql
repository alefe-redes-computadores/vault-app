-- R02: extend only the existing private unit normalizer. No row writes,
-- cycle creation, conversion, permission changes or new clinical writer.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
CREATE OR REPLACE FUNCTION vault_macro02_private.stock_unit(v text) RETURNS text
LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT CASE lower(translate(normalize(btrim(v, E' \\t\\n\\r'),NFD), U&'\\0300\\0301\\0302\\0303\\0308\\0327','') COLLATE pg_catalog."C")
  WHEN 'comp.' THEN 'tablet' WHEN 'comp' THEN 'tablet' WHEN 'comprimido' THEN 'tablet' WHEN 'comprimidos' THEN 'tablet' WHEN 'comprimido(s)' THEN 'tablet'
  WHEN 'caps.' THEN 'capsule' WHEN 'caps' THEN 'capsule' WHEN 'capsula' THEN 'capsule' WHEN 'capsulas' THEN 'capsule' WHEN 'capsula(s)' THEN 'capsule'
  WHEN 'gota' THEN 'drop' WHEN 'gotas' THEN 'drop' WHEN 'gota(s)' THEN 'drop' WHEN 'ml' THEN 'ml'
  WHEN 'un.' THEN 'unit' WHEN 'un' THEN 'unit' WHEN 'unidade' THEN 'unit' WHEN 'unidades' THEN 'unit' WHEN 'unidade(s)' THEN 'unit'
  WHEN 'aplicacao' THEN 'application' WHEN 'aplicacoes' THEN 'application' WHEN 'aplicacao(oes)' THEN 'application'
  WHEN 'inalacao' THEN 'inhalation' WHEN 'inalacoes' THEN 'inhalation'
  WHEN 'mg' THEN 'mg' WHEN 'mcg' THEN 'mcg' WHEN 'g' THEN 'g' WHEN 'ui' THEN 'iu'
  WHEN 'jato' THEN 'spray' WHEN 'jatos' THEN 'spray' WHEN 'adesivo' THEN 'patch' WHEN 'adesivos' THEN 'patch'
  WHEN 'sache' THEN 'sachet' WHEN 'saches' THEN 'sachet' ELSE NULL END
$$;
DO $$ BEGIN
 IF vault_macro02_private.stock_unit('comp.') IS DISTINCT FROM 'tablet' OR
    vault_macro02_private.stock_unit(' CÁPS. ') IS DISTINCT FROM 'capsule' OR
    vault_macro02_private.stock_unit('un.') IS DISTINCT FROM 'unit' OR
    vault_macro02_private.stock_unit('mg') IS DISTINCT FROM 'mg' OR
    vault_macro02_private.stock_unit('mL') IS DISTINCT FROM 'ml' OR
    vault_macro02_private.stock_unit('unknown') IS NOT NULL
 THEN RAISE EXCEPTION 'R02 stock unit aliases'; END IF;
END $$;
COMMIT;
