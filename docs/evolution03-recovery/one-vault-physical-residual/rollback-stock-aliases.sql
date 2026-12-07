-- Roll back the function only; no stock records are modified.
BEGIN;
CREATE OR REPLACE FUNCTION vault_macro02_private.stock_unit(v text) RETURNS text
LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT CASE translate(lower(btrim(v)),'áàâãéêíóôõúüç','aaaaeeiooouuc')
  WHEN 'comprimido' THEN 'tablet' WHEN 'comprimidos' THEN 'tablet' WHEN 'comprimido(s)' THEN 'tablet'
  WHEN 'capsula' THEN 'capsule' WHEN 'capsulas' THEN 'capsule' WHEN 'capsula(s)' THEN 'capsule'
  WHEN 'gota' THEN 'drop' WHEN 'gotas' THEN 'drop' WHEN 'gota(s)' THEN 'drop' WHEN 'ml' THEN 'ml'
  WHEN 'unidade' THEN 'unit' WHEN 'unidades' THEN 'unit' WHEN 'unidade(s)' THEN 'unit'
  WHEN 'aplicacao' THEN 'application' WHEN 'aplicacoes' THEN 'application' WHEN 'aplicacao(oes)' THEN 'application'
  WHEN 'inalacao' THEN 'inhalation' WHEN 'inalacoes' THEN 'inhalation'
  WHEN 'mg' THEN 'mg' WHEN 'mcg' THEN 'mcg' WHEN 'g' THEN 'g' WHEN 'ui' THEN 'iu'
  WHEN 'jato' THEN 'spray' WHEN 'jatos' THEN 'spray' WHEN 'adesivo' THEN 'patch' WHEN 'adesivos' THEN 'patch'
  WHEN 'sache' THEN 'sachet' WHEN 'saches' THEN 'sachet' ELSE NULL END
$$;
COMMIT;
