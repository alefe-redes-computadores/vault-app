-- LAB ONLY. Exact production FK inventory read 2026-12-11; no live data.
-- Change deletion action only; preserve names, keys, scope, validation and
-- immediate constraints. NO ACTION (not RESTRICT) permits whole-person
-- deletion when all referring rows are removed by existing cascades.
BEGIN;
DO $guard$
DECLARE x record; actual text; target regclass; old_definition text; new_definition text;
BEGIN
 IF current_database()<>'vault_rx04_atomic_lab' OR current_setting('vault.rx04_lab',true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION 'RX04_ISOLATED_LAB_REQUIRED'; END IF;
 LOCK TABLE public.documents,public.medicamentos,public.renovacoes,public.exames,public.consultas,public.cirurgias,public.fornecimento_documentos IN ACCESS EXCLUSIVE MODE;
 IF (SELECT count(*) FROM pg_constraint WHERE contype='f' AND confrelid='public.documents'::regclass)<>6 THEN RAISE EXCEPTION 'RX04_FK_INVENTORY_DRIFT'; END IF;
 FOR x IN SELECT * FROM (VALUES
 ('medicamentos','medicamentos_document_id_fkey','FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL'),
 ('renovacoes','renovacoes_document_id_fkey','FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL'),
 ('exames','exames_document_id_fkey','FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL'),
 ('consultas','consultas_document_id_fkey','FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL'),
 ('cirurgias','cirurgias_document_id_fkey','FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL'),
 ('fornecimento_documentos','fornecimento_documentos_document_id_user_id_person_id_fkey','FOREIGN KEY (document_id, user_id, person_id) REFERENCES documents(id, user_id, person_id) ON DELETE CASCADE')
 ) AS items(table_name,constraint_name,definition) LOOP
  target:=to_regclass('public.'||x.table_name);
  old_definition:=x.definition;
  new_definition:=regexp_replace(old_definition,' ON DELETE (SET NULL|CASCADE)$','');
  SELECT pg_get_constraintdef(oid) INTO actual FROM pg_constraint WHERE conrelid=target AND conname=x.constraint_name AND contype='f' AND confrelid='public.documents'::regclass AND convalidated AND NOT condeferrable;
  IF actual=new_definition THEN CONTINUE; END IF;
  IF actual IS DISTINCT FROM old_definition THEN RAISE EXCEPTION 'RX04_FK_PREIMAGE_DRIFT: %',x.constraint_name; END IF;
  EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I, ADD CONSTRAINT %I %s',x.table_name,x.constraint_name,x.constraint_name,new_definition);
 END LOOP;
 IF (SELECT count(*) FROM pg_constraint WHERE contype='f' AND confrelid='public.documents'::regclass AND confdeltype='a' AND convalidated AND NOT condeferrable)<>6 THEN RAISE EXCEPTION 'RX04_FK_POSTIMAGE'; END IF;
END $guard$;
COMMIT;
