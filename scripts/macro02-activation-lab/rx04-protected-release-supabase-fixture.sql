-- Synthetic rollback-only test. No physical object mutations. Never run in production.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL timezone='UTC';
DO $lab$ BEGIN IF to_regclass('public.documents') IS NOT NULL OR to_regnamespace('vault_macro02_private') IS NOT NULL OR to_regnamespace('rx04_release_lab') IS NOT NULL THEN RAISE EXCEPTION 'RX04_LAB_REQUIRED'; END IF; END $lab$;
CREATE SCHEMA rx04_release_lab;
GRANT USAGE ON SCHEMA rx04_release_lab TO authenticated;
SET LOCAL search_path=rx04_release_lab,pg_catalog;
CREATE TABLE rx04_release_lab.persons(id uuid PRIMARY KEY,user_id uuid NOT NULL,UNIQUE(id,user_id));
CREATE TABLE rx04_release_lab.documents(id uuid PRIMARY KEY,user_id uuid NOT NULL,person_id uuid REFERENCES persons ON DELETE CASCADE,UNIQUE(id,user_id,person_id));
CREATE TABLE rx04_release_lab.medicamentos(id uuid PRIMARY KEY,user_id uuid NOT NULL,person_id uuid REFERENCES persons ON DELETE CASCADE,document_id uuid REFERENCES documents(id) ON DELETE SET NULL);
CREATE TABLE rx04_release_lab.renovacoes(id uuid PRIMARY KEY,user_id uuid NOT NULL,person_id uuid REFERENCES persons ON DELETE CASCADE,document_id uuid REFERENCES documents(id) ON DELETE SET NULL);
CREATE TABLE rx04_release_lab.exames(id uuid PRIMARY KEY,user_id uuid NOT NULL,person_id uuid REFERENCES persons ON DELETE CASCADE,document_id uuid REFERENCES documents(id) ON DELETE SET NULL);
CREATE TABLE rx04_release_lab.consultas(id uuid PRIMARY KEY,user_id uuid NOT NULL,person_id uuid REFERENCES persons ON DELETE CASCADE,document_id uuid REFERENCES documents(id) ON DELETE SET NULL);
CREATE TABLE rx04_release_lab.cirurgias(id uuid PRIMARY KEY,user_id uuid NOT NULL,person_id uuid REFERENCES persons ON DELETE CASCADE,document_id uuid REFERENCES documents(id) ON DELETE SET NULL);
CREATE TABLE rx04_release_lab.fornecimentos(id uuid PRIMARY KEY,user_id uuid NOT NULL,person_id uuid NOT NULL,UNIQUE(id,user_id,person_id),FOREIGN KEY(person_id,user_id) REFERENCES persons(id,user_id) ON DELETE CASCADE);
CREATE TABLE rx04_release_lab.fornecimento_ciclos(id uuid PRIMARY KEY,processo_id uuid NOT NULL,user_id uuid NOT NULL,person_id uuid NOT NULL,UNIQUE(id,processo_id,user_id,person_id),FOREIGN KEY(processo_id,user_id,person_id) REFERENCES fornecimentos(id,user_id,person_id) ON DELETE CASCADE);
CREATE TABLE rx04_release_lab.fornecimento_documentos(id uuid PRIMARY KEY,ciclo_id uuid NOT NULL,processo_id uuid NOT NULL,document_id uuid NOT NULL,user_id uuid NOT NULL,person_id uuid NOT NULL,FOREIGN KEY(ciclo_id,processo_id,user_id,person_id) REFERENCES fornecimento_ciclos(id,processo_id,user_id,person_id) ON DELETE CASCADE,FOREIGN KEY(document_id,user_id,person_id) REFERENCES documents(id,user_id,person_id) ON DELETE CASCADE);
CREATE FUNCTION rx04_release_lab.lab_id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid $$;
INSERT INTO persons VALUES(lab_id(1),lab_id(2)),(lab_id(3),lab_id(4));
INSERT INTO documents SELECT lab_id(n),lab_id(2),lab_id(1) FROM generate_series(10,19) n;
INSERT INTO documents VALUES(lab_id(30),lab_id(4),lab_id(3));
INSERT INTO medicamentos VALUES(lab_id(40),lab_id(2),lab_id(1),lab_id(10));
INSERT INTO renovacoes VALUES(lab_id(41),lab_id(2),lab_id(1),lab_id(11));
INSERT INTO exames VALUES(lab_id(42),lab_id(2),lab_id(1),lab_id(12));
INSERT INTO consultas VALUES(lab_id(43),lab_id(2),lab_id(1),lab_id(13));
INSERT INTO cirurgias VALUES(lab_id(44),lab_id(2),lab_id(1),lab_id(14));
INSERT INTO fornecimentos VALUES(lab_id(50),lab_id(2),lab_id(1));
INSERT INTO fornecimento_ciclos VALUES(lab_id(51),lab_id(50),lab_id(2),lab_id(1));
INSERT INTO fornecimento_documentos VALUES(lab_id(52),lab_id(51),lab_id(50),lab_id(15),lab_id(2),lab_id(1));

ALTER TABLE rx04_release_lab.documents
 ADD COLUMN category_id text, ADD COLUMN type text,
 ADD COLUMN title text NOT NULL DEFAULT 'Synthetic',
 ADD COLUMN description text, ADD COLUMN metadata jsonb, ADD COLUMN attachments jsonb,
 ADD COLUMN is_favorite boolean, ADD COLUMN vault_id uuid, ADD COLUMN hospital_id uuid,
 ADD COLUMN medico_id uuid, ADD COLUMN created_at timestamptz, ADD COLUMN updated_at timestamptz,
 ADD COLUMN entidade_tipo text, ADD COLUMN entidade_id text;
ALTER TABLE rx04_release_lab.documents ALTER COLUMN title DROP DEFAULT;

INSERT INTO rx04_release_lab.documents(id,user_id,person_id,title,category_id,type,metadata,attachments,is_favorite,created_at,updated_at,entidade_tipo,entidade_id)
VALUES(rx04_release_lab.lab_id(70),rx04_release_lab.lab_id(2),rx04_release_lab.lab_id(1),'Synthetic original','prescriptions','receipt','{"version":1}','[{"url":"synthetic://original"}]',false,'2026-12-01T00:00:00Z','2026-12-01T00:00:00Z','medicamento','synthetic'),
(rx04_release_lab.lab_id(71),rx04_release_lab.lab_id(2),rx04_release_lab.lab_id(1),'Synthetic race','prescriptions','receipt','{}','[]',false,'2026-12-01T00:00:00Z','2026-12-01T00:00:00Z','medicamento','synthetic');

CREATE ROLE vault_macro02_worker NOLOGIN NOINHERIT NOBYPASSRLS;
GRANT vault_macro02_worker TO postgres;
GRANT USAGE ON SCHEMA rx04_release_lab TO vault_macro02_worker;
CREATE SCHEMA vault_macro02_private;
REVOKE ALL ON SCHEMA vault_macro02_private FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA vault_macro02_private TO authenticated,vault_macro02_worker;
CREATE TABLE vault_macro02_private.cutover_fence_r3(user_id uuid PRIMARY KEY,state text NOT NULL,epoch uuid,guardian_receipt text,generation bigint NOT NULL DEFAULT 0);
CREATE TABLE vault_macro02_private.active_accounts(user_id uuid PRIMARY KEY,epoch uuid NOT NULL);
CREATE TABLE vault_macro02_private.metadata_commits_r5(user_id uuid,operation_id uuid,epoch uuid,request jsonb,ack jsonb);
INSERT INTO vault_macro02_private.cutover_fence_r3(user_id,state,epoch,generation) VALUES(rx04_release_lab.lab_id(2),'frozen',rx04_release_lab.lab_id(90),2);
INSERT INTO vault_macro02_private.active_accounts(user_id,epoch) VALUES(rx04_release_lab.lab_id(2),rx04_release_lab.lab_id(90));
CREATE OR REPLACE FUNCTION vault_macro02_private.actor_uid()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ SELECT auth.uid() $function$
;
CREATE OR REPLACE FUNCTION vault_macro02_private.cutover_lock_r5(p_uid uuid, p_protected boolean, p_worker boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE f vault_macro02_private.cutover_fence_r3%ROWTYPE; active_epoch uuid; admin boolean;
BEGIN
 admin:=coalesce(current_setting('role',true) IN ('postgres','service_role') OR (current_setting('role',true)='none' AND session_user IN ('postgres','service_role')),false);
 IF p_uid IS NULL OR (auth.uid() IS DISTINCT FROM p_uid AND NOT admin) THEN RAISE EXCEPTION 'M02_R5_GUARD_SCOPE'; END IF;
 INSERT INTO vault_macro02_private.cutover_fence_r3 AS x(user_id,state) VALUES(p_uid,'legacy') ON CONFLICT(user_id) DO UPDATE SET state=x.state RETURNING * INTO f;
 SELECT epoch INTO active_epoch FROM vault_macro02_private.active_accounts WHERE user_id=p_uid;
 IF f.state='legacy' AND active_epoch IS NULL THEN
  IF p_worker THEN RAISE EXCEPTION 'M02_R5_WORKER_INACTIVE'; END IF;RETURN;
 END IF;
 IF f.state<>'frozen' OR active_epoch IS NULL OR active_epoch IS DISTINCT FROM f.epoch THEN RAISE EXCEPTION 'M02_R5_FROZEN'; END IF;
 IF p_protected AND NOT p_worker THEN RAISE EXCEPTION 'M02_R5_COMPATIBLE_WRITER_REQUIRED'; END IF;
 -- Non-protected dependencies may continue through their existing writers
 -- and RLS. Any cascade into a protected table encounters this guard again.
END $function$
;
CREATE OR REPLACE FUNCTION vault_macro02_private.cutover_guard_r3()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE a uuid;b uuid;protected boolean;worker boolean:=current_user='vault_macro02_worker';
BEGIN
 IF TG_OP='TRUNCATE' THEN RAISE EXCEPTION 'M02_R5_TRUNCATE';END IF;
 protected:=TG_TABLE_NAME IN ('dose_logs','medicamentos','renovacoes','retiradas','medicamento_tratamentos');
 -- Use separate PL/pgSQL statements: SQL CASE planning checks function ACLs
 -- even for an unselected branch. Only the junction needs the join resolver.
 IF TG_OP<>'INSERT' THEN
  IF TG_TABLE_NAME='medicamento_tratamentos' THEN
   a:=vault_macro02_private.cutover_join_scope_r5(to_jsonb(OLD),TG_OP='DELETE');
  ELSE
   a:=(to_jsonb(OLD)->>'user_id')::uuid;
  END IF;
 END IF;
 IF TG_OP<>'DELETE' THEN
  IF TG_TABLE_NAME='medicamento_tratamentos' THEN
   b:=vault_macro02_private.cutover_join_scope_r5(to_jsonb(NEW),false);
  ELSE
   b:=(to_jsonb(NEW)->>'user_id')::uuid;
  END IF;
 END IF;
 IF TG_OP='UPDATE' AND (a IS NULL OR b IS NULL OR a IS DISTINCT FROM b) THEN RAISE EXCEPTION 'M02_R5_OWNER_CHANGE';END IF;
 PERFORM vault_macro02_private.cutover_lock_r5(coalesce(b,a),protected,worker);
 IF TG_OP='DELETE' THEN RETURN OLD;END IF;RETURN NEW;
END $function$
;
CREATE OR REPLACE FUNCTION vault_macro02_private.metadata_route_r4(changes jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
DECLARE c jsonb; rx jsonb; w jsonb; row_image jsonb; a jsonb; b jsonb; k text; primary_kind text; rx_count integer:=0; receipt_ids text[]:='{}'; matched boolean;
BEGIN
 FOR c IN SELECT value FROM jsonb_array_elements(changes) LOOP
  k:=c->>'kind';
  IF k LIKE 'prescription-%' THEN rx_count:=rx_count+1;rx:=c; END IF;
  IF k='withdrawal-link-receipt' THEN
   IF (c->'receipt'->>'id')=ANY(receipt_ids) THEN RETURN false; END IF;
   receipt_ids:=array_append(receipt_ids,c->'receipt'->>'id');
  END IF;
 END LOOP;
 IF rx_count>1 THEN RETURN false; END IF;
 IF rx_count=1 THEN primary_kind:=rx->>'kind';
 ELSIF EXISTS(SELECT 1 FROM jsonb_array_elements(changes) x WHERE x->>'kind' IN('withdrawal-plan','withdrawal-annotate')) THEN primary_kind:='withdrawal-plan';
 ELSE primary_kind:=changes->0->>'kind'; END IF;
 FOR c IN SELECT value FROM jsonb_array_elements(changes) LOOP
  k:=c->>'kind';a:=nullif(c->'before','null'::jsonb);b:=nullif(c->'after','null'::jsonb);
  IF k=primary_kind OR (primary_kind='withdrawal-plan' AND k='withdrawal-annotate') THEN CONTINUE; END IF;
  IF rx_count=1 AND k='withdrawal-plan' THEN
   row_image:=coalesce(nullif(rx->'after','null'::jsonb),rx->'before');
   IF (a IS NOT NULL AND (a->'medicamento_id' IS DISTINCT FROM row_image->'medicamento_id' OR a->'renovacao_origem_id' IS DISTINCT FROM row_image->'id')) OR (b IS NOT NULL AND (b->'medicamento_id' IS DISTINCT FROM row_image->'medicamento_id' OR b->'renovacao_origem_id' IS DISTINCT FROM row_image->'id')) THEN RETURN false; END IF;
   CONTINUE;
  END IF;
  IF k='medication-metadata' AND primary_kind IN('prescription-create','prescription-edit','withdrawal-plan') THEN
   IF a IS NULL OR b IS NULL OR a-ARRAY['data_retorno_sus','updated_at'] IS DISTINCT FROM b-ARRAY['data_retorno_sus','updated_at'] THEN RETURN false; END IF;
   matched:=false;
   FOR w IN SELECT value FROM jsonb_array_elements(changes) LOOP
    IF (rx_count=1 AND w=rx OR rx_count=0 AND w->>'kind' IN('withdrawal-plan','withdrawal-annotate')) AND (w->'before'->'medicamento_id'=b->'id' OR w->'after'->'medicamento_id'=b->'id') THEN matched:=true; END IF;
   END LOOP;
   IF NOT matched THEN RETURN false; END IF;
   CONTINUE;
  END IF;
  RETURN false;
 END LOOP;
 RETURN true;
END $function$
;
CREATE OR REPLACE FUNCTION vault_macro02_private.commit_metadata_r5(p_intent jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid:=vault_macro02_private.actor_uid(); ep uuid; op uuid; old vault_macro02_private.metadata_commits_r5%ROWTYPE;
 c jsonb; a jsonb; b jsonb; r jsonb; actual jsonb; expected jsonb; saved jsonb; tbl text; rel regclass; rid uuid; pid uuid; mid uuid; fields text[]; columns text; values_sql text; update_sql text; ack jsonb; n integer; tid uuid; receipt jsonb; legacy_links jsonb;
BEGIN
 IF uid IS NULL OR jsonb_typeof(p_intent) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'M02_R5_AUTH'; END IF;
 ep:=(p_intent->>'epoch')::uuid;op:=(p_intent->>'operation_id')::uuid;
 PERFORM vault_macro02_private.lock_active_epoch_r5(uid,ep);
 IF vault_macro02_private.metadata_intent_policy_r4(p_intent,uid,ep) IS DISTINCT FROM true THEN RAISE EXCEPTION 'M02_R5_POLICY'; END IF;
 SELECT * INTO old FROM vault_macro02_private.metadata_commits_r5 WHERE user_id=uid AND operation_id=op;
 IF FOUND THEN IF old.epoch IS DISTINCT FROM ep OR old.request IS DISTINCT FROM p_intent THEN RAISE EXCEPTION 'M02_R5_REPLAY_CHANGED'; END IF;RETURN old.ack;END IF;
 IF EXISTS(SELECT 1 FROM vault_macro02_private.dose_commits WHERE user_id=uid AND operation_id=op) THEN RAISE EXCEPTION 'M02_R5_OPERATION_COLLISION'; END IF;
 -- Dependency order: delete children first; create parents first. Ordinary
 -- updates follow the same parent order; metadata policy forbids ambiguous routes.
 FOR c IN SELECT value FROM jsonb_array_elements(p_intent->'changes') WITH ORDINALITY x(value,ord)
  ORDER BY CASE WHEN value->'after'='null'::jsonb THEN 0 ELSE 1 END,
   CASE WHEN value->'after'='null'::jsonb THEN CASE value->>'table' WHEN 'retiradas' THEN 0 WHEN 'doseLogs' THEN 1 WHEN 'renovacoes' THEN 2 ELSE 3 END
   ELSE CASE value->>'table' WHEN 'medicamentos' THEN 0 WHEN 'renovacoes' THEN 1 WHEN 'retiradas' THEN 2 ELSE 3 END END,ord
 LOOP
  tbl:=c->>'table';rel:=CASE tbl WHEN 'doseLogs' THEN 'rx04_release_lab.dose_logs'::regclass WHEN 'medicamentos' THEN 'rx04_release_lab.medicamentos'::regclass WHEN 'renovacoes' THEN 'rx04_release_lab.renovacoes'::regclass WHEN 'retiradas' THEN 'rx04_release_lab.retiradas'::regclass ELSE NULL END;
  a:=nullif(c->'before','null'::jsonb);b:=nullif(c->'after','null'::jsonb);r:=coalesce(b,a);rid:=(r->>'id')::uuid;pid:=(r->>'person_id')::uuid;mid:=CASE WHEN tbl='medicamentos' THEN rid ELSE (r->>'medicamento_id')::uuid END;
  fields:=vault_macro02_private.metadata_columns_r4(tbl);
  -- A typed cast normalizes timestamptz and time representations but not data.
  EXECUTE format('SELECT to_jsonb(x)-%L FROM %s x WHERE id=$1 AND user_id=$2 AND person_id=$3 FOR UPDATE','synced',rel) INTO actual USING rid,uid,pid;
  IF a IS NULL THEN IF actual IS NOT NULL THEN RAISE EXCEPTION 'M02_R5_CREATE_CAS';END IF;
  ELSE
   EXECUTE format('SELECT to_jsonb(jsonb_populate_record(NULL::%s,$1))-%L',rel,'synced') INTO expected USING a;
   -- ONE_VAULT_LEGACY_TREATMENT_CAS_P01
   IF tbl='medicamentos' AND actual IS NOT NULL
      AND actual->'tratamento_ids'='null'::jsonb
      AND jsonb_typeof(expected->'tratamento_ids')='array' THEN
    SELECT coalesce(jsonb_agg(q.tratamento_id::text ORDER BY q.tratamento_id::text),'[]'::jsonb)
      INTO legacy_links
      FROM (SELECT DISTINCT j.tratamento_id FROM rx04_release_lab.medicamento_tratamentos j WHERE j.medicamento_id=rid) q;
    IF jsonb_array_length(legacy_links)=jsonb_array_length(expected->'tratamento_ids')
       AND legacy_links @> (expected->'tratamento_ids')
       AND (expected->'tratamento_ids') @> legacy_links THEN
     actual:=jsonb_set(actual,'{tratamento_ids}',expected->'tratamento_ids');
    END IF;
   END IF;
   IF actual IS DISTINCT FROM expected THEN
    RAISE EXCEPTION 'M02_R5_PREIMAGE_CAS' USING DETAIL=CASE WHEN actual IS NULL THEN 'row_missing' ELSE
     coalesce((SELECT string_agg(k,',' ORDER BY k) FROM jsonb_object_keys(actual||expected) AS keys(k)
       WHERE actual->k IS DISTINCT FROM expected->k),'row_mismatch') END;
   END IF;
  END IF;
  IF b IS NOT NULL THEN
   IF (b->>'updated_at')::timestamptz>clock_timestamp()+interval '5 minutes' THEN RAISE EXCEPTION 'M02_R5_FUTURE_REVISION'; END IF;
   PERFORM vault_macro02_private.metadata_reference_r5(tbl,b,uid);
  END IF;
  IF c->>'kind'='withdrawal-link-receipt' THEN
   SELECT to_jsonb(x) INTO receipt FROM rx04_release_lab.renovacoes x WHERE id=(c->'receipt'->>'id')::uuid AND user_id=uid AND person_id=pid AND medicamento_id=mid FOR UPDATE;
   SELECT to_jsonb(jsonb_populate_record(NULL::rx04_release_lab.renovacoes,c->'receipt')) INTO expected;
   IF receipt IS DISTINCT FROM expected OR EXISTS(SELECT 1 FROM rx04_release_lab.retiradas WHERE renovacao_realizada_id=(c->'receipt'->>'id')::uuid AND id<>rid) THEN RAISE EXCEPTION 'M02_R5_RECEIPT_CAS'; END IF;
  END IF;
  IF tbl='doseLogs' AND b IS NOT NULL THEN
   IF EXISTS(SELECT 1 FROM rx04_release_lab.dose_logs WHERE user_id=uid AND person_id=pid AND medicamento_id=mid AND data=(b->>'data')::date AND left(horario,5)=b->>'horario' AND id<>rid AND (dose_kind IS NULL OR dose_kind IN ('planned','scheduled'))) THEN RAISE EXCEPTION 'M02_R5_DUPLICATE_SLOT'; END IF;
  END IF;
  IF b IS NULL THEN
   PERFORM vault_macro02_private.metadata_assert_no_dependents_r5(rel,rid,uid);
   EXECUTE format('DELETE FROM %s WHERE id=$1 AND user_id=$2 AND person_id=$3',rel) USING rid,uid,pid;
   GET DIAGNOSTICS n=ROW_COUNT;IF n<>1 THEN RAISE EXCEPTION 'M02_R5_DELETE_COUNT'; END IF;
  ELSE
   SELECT string_agg(format('%I',k),',' ORDER BY ord),string_agg(format('x.%I',k),',' ORDER BY ord),string_agg(format('%I=x.%I',k,k),',' ORDER BY ord) FILTER(WHERE k NOT IN('id','user_id','person_id','created_at')) INTO columns,values_sql,update_sql FROM unnest(fields) WITH ORDINALITY f(k,ord);
   IF a IS NULL THEN EXECUTE format('INSERT INTO %s(%s) SELECT %s FROM jsonb_populate_record(NULL::%s,$1) x',rel,columns,values_sql,rel) USING b;
   ELSE EXECUTE format('UPDATE %s target SET %s FROM jsonb_populate_record(NULL::%s,$1) x WHERE target.id=$2 AND target.user_id=$3 AND target.person_id=$4',rel,update_sql,rel) USING b,rid,uid,pid;
   END IF;
   GET DIAGNOSTICS n=ROW_COUNT;IF n<>1 THEN RAISE EXCEPTION 'M02_R5_WRITE_COUNT';END IF;
   EXECUTE format('SELECT to_jsonb(x)-%L FROM %s x WHERE id=$1 AND user_id=$2 AND person_id=$3','synced',rel) INTO saved USING rid,uid,pid;
   EXECUTE format('SELECT to_jsonb(jsonb_populate_record(NULL::%s,$1))-%L',rel,'synced') INTO expected USING b;
   IF saved IS DISTINCT FROM expected THEN RAISE EXCEPTION 'M02_R5_POSTIMAGE'; END IF;
   IF tbl='medicamentos' AND (a IS NULL OR a->'tratamento_ids' IS DISTINCT FROM b->'tratamento_ids') THEN
    -- Preserve IDs of existing relations; only explicit differences are written.
    DELETE FROM rx04_release_lab.medicamento_tratamentos j WHERE j.medicamento_id=rid AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements_text(coalesce(nullif(b->'tratamento_ids','null'::jsonb),'[]'::jsonb)) x(id) WHERE x.id::uuid=j.tratamento_id);
    FOR tid IN SELECT x.id::uuid FROM jsonb_array_elements_text(coalesce(nullif(b->'tratamento_ids','null'::jsonb),'[]'::jsonb)) x(id) LOOP
     IF NOT EXISTS(SELECT 1 FROM rx04_release_lab.medicamento_tratamentos WHERE medicamento_id=rid AND tratamento_id=tid) THEN INSERT INTO rx04_release_lab.medicamento_tratamentos(id,medicamento_id,tratamento_id) VALUES(gen_random_uuid(),rid,tid);END IF;
    END LOOP;
   END IF;
  END IF;
 END LOOP;
 ack:=jsonb_build_object('format','macro02-metadata-ack-r5','account_id',uid,'epoch',ep,'operation_id',op,'request',p_intent,'committed',true);
 INSERT INTO vault_macro02_private.metadata_commits_r5(user_id,epoch,operation_id,request,ack) VALUES(uid,ep,op,p_intent,ack);
 RETURN ack;
END $function$
;

GRANT CREATE ON SCHEMA vault_macro02_private TO vault_macro02_worker;
ALTER FUNCTION vault_macro02_private.commit_metadata_r5(jsonb) OWNER TO vault_macro02_worker;
REVOKE CREATE ON SCHEMA vault_macro02_private FROM vault_macro02_worker;
REVOKE ALL ON FUNCTION vault_macro02_private.actor_uid(),vault_macro02_private.cutover_lock_r5(uuid,boolean,boolean),vault_macro02_private.commit_metadata_r5(jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION vault_macro02_private.actor_uid() TO vault_macro02_worker;
GRANT EXECUTE ON FUNCTION vault_macro02_private.cutover_lock_r5(uuid,boolean,boolean) TO authenticated,vault_macro02_worker;
GRANT EXECUTE ON FUNCTION vault_macro02_private.commit_metadata_r5(jsonb) TO authenticated;
GRANT SELECT(id,user_id,person_id) ON rx04_release_lab.documents TO vault_macro02_worker;
CREATE TRIGGER m02_cutover_guard_r3 BEFORE INSERT OR DELETE OR UPDATE ON rx04_release_lab.documents FOR EACH ROW EXECUTE FUNCTION vault_macro02_private.cutover_guard_r3();
CREATE TRIGGER m02_cutover_truncate_r3 BEFORE TRUNCATE ON rx04_release_lab.documents FOR EACH STATEMENT EXECUTE FUNCTION vault_macro02_private.cutover_guard_r3();
ALTER TABLE rx04_release_lab.persons ENABLE ROW LEVEL SECURITY;
ALTER TABLE rx04_release_lab.documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY own ON rx04_release_lab.documents FOR ALL TO PUBLIC USING(user_id=auth.uid());
CREATE POLICY own ON rx04_release_lab.persons FOR ALL TO PUBLIC USING(user_id=auth.uid());
CREATE POLICY worker_scope ON rx04_release_lab.documents FOR SELECT TO vault_macro02_worker USING(user_id=vault_macro02_private.actor_uid());
GRANT SELECT,INSERT,UPDATE,DELETE ON rx04_release_lab.documents TO authenticated;
GRANT SELECT ON rx04_release_lab.persons TO authenticated;
DO $guard$
DECLARE x record; actual text; target regclass; old_definition text; new_definition text;
BEGIN
 LOCK TABLE rx04_release_lab.documents,rx04_release_lab.medicamentos,rx04_release_lab.renovacoes,rx04_release_lab.exames,rx04_release_lab.consultas,rx04_release_lab.cirurgias,rx04_release_lab.fornecimento_documentos IN ACCESS EXCLUSIVE MODE;
 IF (SELECT count(*) FROM pg_constraint WHERE contype='f' AND confrelid='rx04_release_lab.documents'::regclass)<>6 THEN RAISE EXCEPTION 'RX04_FK_INVENTORY_DRIFT'; END IF;
 FOR x IN SELECT * FROM (VALUES
 ('medicamentos','medicamentos_document_id_fkey','FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL'),
 ('renovacoes','renovacoes_document_id_fkey','FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL'),
 ('exames','exames_document_id_fkey','FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL'),
 ('consultas','consultas_document_id_fkey','FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL'),
 ('cirurgias','cirurgias_document_id_fkey','FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL'),
 ('fornecimento_documentos','fornecimento_documentos_document_id_user_id_person_id_fkey','FOREIGN KEY (document_id, user_id, person_id) REFERENCES documents(id, user_id, person_id) ON DELETE CASCADE')
 ) AS items(table_name,constraint_name,definition) LOOP
  target:=to_regclass('rx04_release_lab.'||x.table_name);
  old_definition:=x.definition;
  new_definition:=regexp_replace(old_definition,' ON DELETE (SET NULL|CASCADE)$','') ||
    CASE WHEN x.table_name='fornecimento_documentos' THEN ' DEFERRABLE INITIALLY DEFERRED' ELSE '' END;
  SELECT pg_get_constraintdef(oid) INTO actual FROM pg_constraint WHERE conrelid=target AND conname=x.constraint_name AND contype='f' AND confrelid='rx04_release_lab.documents'::regclass AND convalidated;
  IF actual=new_definition THEN CONTINUE; END IF;
  IF actual IS DISTINCT FROM old_definition THEN RAISE EXCEPTION 'RX04_FK_PREIMAGE_DRIFT: %',x.constraint_name; END IF;
  EXECUTE format('ALTER TABLE rx04_release_lab.%I DROP CONSTRAINT %I, ADD CONSTRAINT %I %s',x.table_name,x.constraint_name,x.constraint_name,new_definition);
 END LOOP;
 IF (SELECT count(*) FROM pg_constraint WHERE contype='f' AND confrelid='rx04_release_lab.documents'::regclass AND confdeltype='a' AND convalidated AND NOT condeferrable)<>5
 OR NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='rx04_release_lab.fornecimento_documentos'::regclass AND conname='fornecimento_documentos_document_id_user_id_person_id_fkey' AND confrelid='rx04_release_lab.documents'::regclass AND confdeltype='a' AND convalidated AND condeferrable AND condeferred)
 THEN RAISE EXCEPTION 'RX04_FK_POSTIMAGE'; END IF;
END $guard$;
CREATE FUNCTION rx04_release_lab.vault_rx04_update_document(p_before jsonb,p_after jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,rx04_release_lab AS $fn$
DECLARE
 b rx04_release_lab.documents%ROWTYPE;
 a rx04_release_lab.documents%ROWTYPE;
 actual rx04_release_lab.documents%ROWTYPE;
 required text[]:=ARRAY['id','user_id','person_id','category_id','type','title','description','metadata','attachments','is_favorite','vault_id','hospital_id','medico_id','entidade_tipo','entidade_id','created_at','updated_at'];
BEGIN
 IF jsonb_typeof(p_before) IS DISTINCT FROM 'object' OR jsonb_typeof(p_after) IS DISTINCT FROM 'object'
 OR NOT (p_before ?& required) OR NOT (p_after ?& required)
 OR (SELECT count(*) FROM jsonb_object_keys(p_before))<>17 OR (SELECT count(*) FROM jsonb_object_keys(p_after))<>17
 THEN RAISE EXCEPTION 'RX04_CAS_COMPLETE_IMAGES_REQUIRED' USING ERRCODE='22023'; END IF;
 b:=jsonb_populate_record(NULL::rx04_release_lab.documents,p_before);
 a:=jsonb_populate_record(NULL::rx04_release_lab.documents,p_after);
 IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM b.user_id THEN RAISE EXCEPTION 'RX04_ACCOUNT' USING ERRCODE='42501'; END IF;
 IF b.id IS NULL OR b.user_id IS NULL OR b.person_id IS NULL OR b.title IS NULL OR a.title IS NULL
 OR ROW(b.id,b.user_id,b.person_id,b.created_at) IS DISTINCT FROM ROW(a.id,a.user_id,a.person_id,a.created_at)
 OR b.updated_at IS NULL OR a.updated_at IS NULL OR a.updated_at<=b.updated_at
 THEN RAISE EXCEPTION 'RX04_CAS_IDENTITY_OR_REVISION' USING ERRCODE='22023'; END IF;
 -- Typed images normalize timestamptz and JSONB; NULL remains distinct
 -- from empty object/array. The locked row is the only remote preimage.
 SELECT * INTO actual FROM rx04_release_lab.documents d WHERE d.id=b.id AND d.user_id=b.user_id AND d.person_id=b.person_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'RX04_CAS_SCOPE_OR_ABSENT' USING ERRCODE='42501'; END IF;
 -- Exact present postimage can recover a lost response without a rewrite.
 -- This is a current-image observation, not an immutable historical receipt.
 IF to_jsonb(actual)=to_jsonb(a) THEN RETURN to_jsonb(actual); END IF;
 IF to_jsonb(actual) IS DISTINCT FROM to_jsonb(b) THEN RAISE EXCEPTION 'RX04_CAS_STALE_PREIMAGE' USING ERRCODE='40001'; END IF;
 UPDATE rx04_release_lab.documents d SET category_id=a.category_id,type=a.type,title=a.title,description=a.description,
 metadata=a.metadata,attachments=a.attachments,is_favorite=a.is_favorite,vault_id=a.vault_id,hospital_id=a.hospital_id,
 medico_id=a.medico_id,entidade_tipo=a.entidade_tipo,entidade_id=a.entidade_id,updated_at=a.updated_at
 WHERE d.id=b.id AND d.user_id=b.user_id AND d.person_id=b.person_id RETURNING * INTO actual;
 IF NOT FOUND OR to_jsonb(actual) IS DISTINCT FROM to_jsonb(a) THEN RAISE EXCEPTION 'RX04_CAS_POSTIMAGE' USING ERRCODE='40001'; END IF;
 RETURN to_jsonb(actual);
END $fn$;
REVOKE ALL ON FUNCTION rx04_release_lab.vault_rx04_update_document(jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION rx04_release_lab.vault_rx04_update_document(jsonb,jsonb) TO authenticated;
-- Serialize identity changes with FK assignment. A label or favorite edit
-- does not alter the evidence used by a prescription link.
CREATE FUNCTION rx04_release_lab.vault_rx04_identity_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
BEGIN
 IF ROW(OLD.id,OLD.user_id,OLD.person_id,OLD.created_at) IS DISTINCT FROM
    ROW(NEW.id,NEW.user_id,NEW.person_id,NEW.created_at) THEN
   RAISE EXCEPTION 'RX04_IMMUTABLE_OWNER' USING ERRCODE='23514';
 END IF;
 IF ROW(OLD.category_id,OLD.type,OLD.entidade_tipo,OLD.entidade_id,OLD.vault_id,
        OLD.metadata->>'medicamento_id',OLD.metadata->>'dosage',OLD.metadata->>'prescription_date')
 IS DISTINCT FROM
    ROW(NEW.category_id,NEW.type,NEW.entidade_tipo,NEW.entidade_id,NEW.vault_id,
        NEW.metadata->>'medicamento_id',NEW.metadata->>'dosage',NEW.metadata->>'prescription_date')
 OR (OLD.type='receita' AND EXISTS(
   SELECT value->>'url' FROM jsonb_array_elements(CASE WHEN jsonb_typeof(OLD.attachments)='array' THEN OLD.attachments ELSE '[]'::jsonb END)
   EXCEPT SELECT value->>'url' FROM jsonb_array_elements(CASE WHEN jsonb_typeof(NEW.attachments)='array' THEN NEW.attachments ELSE '[]'::jsonb END)
 )) THEN
  PERFORM 1 FROM rx04_release_lab.documents WHERE id=OLD.id FOR UPDATE;
  IF EXISTS(SELECT FROM rx04_release_lab.medicamentos WHERE document_id=OLD.id)
   OR EXISTS(SELECT FROM rx04_release_lab.renovacoes WHERE document_id=OLD.id)
   OR EXISTS(SELECT FROM rx04_release_lab.exames WHERE document_id=OLD.id)
   OR EXISTS(SELECT FROM rx04_release_lab.consultas WHERE document_id=OLD.id)
   OR EXISTS(SELECT FROM rx04_release_lab.cirurgias WHERE document_id=OLD.id)
   OR EXISTS(SELECT FROM rx04_release_lab.fornecimento_documentos WHERE document_id=OLD.id)
  THEN RAISE EXCEPTION 'RX04_LINKED_IDENTITY' USING ERRCODE='23503'; END IF;
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION rx04_release_lab.vault_rx04_identity_guard() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER vault_rx04_identity_guard BEFORE UPDATE ON rx04_release_lab.documents
 FOR EACH ROW EXECUTE FUNCTION rx04_release_lab.vault_rx04_identity_guard();

-- Only the delete trigger can write a receipt. No document content is retained.
CREATE TABLE rx04_release_lab.vault_rx04_delete_receipts(
 user_id uuid NOT NULL,person_id uuid NOT NULL REFERENCES rx04_release_lab.persons(id) ON DELETE CASCADE,
 document_id uuid NOT NULL, fingerprint bytea NOT NULL,
 PRIMARY KEY(user_id,person_id,document_id,fingerprint));
ALTER TABLE rx04_release_lab.vault_rx04_delete_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON rx04_release_lab.vault_rx04_delete_receipts FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON rx04_release_lab.vault_rx04_delete_receipts TO authenticated;
CREATE POLICY rx04_owner_read ON rx04_release_lab.vault_rx04_delete_receipts FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE FUNCTION rx04_release_lab.vault_rx04_deleted() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path=pg_catalog SET timezone='UTC' AS $fn$
BEGIN
 IF OLD.person_id IS NOT NULL AND OLD.user_id=auth.uid() AND EXISTS(
   SELECT FROM rx04_release_lab.persons WHERE id=OLD.person_id AND user_id=OLD.user_id) THEN
   INSERT INTO rx04_release_lab.vault_rx04_delete_receipts VALUES
   (OLD.user_id,OLD.person_id,OLD.id,sha256(convert_to(to_jsonb(OLD)::text,'UTF8'))) ON CONFLICT DO NOTHING;
 END IF;
 RETURN OLD;
END $fn$;
REVOKE ALL ON FUNCTION rx04_release_lab.vault_rx04_deleted() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER vault_rx04_deleted AFTER DELETE ON rx04_release_lab.documents FOR EACH ROW EXECUTE FUNCTION rx04_release_lab.vault_rx04_deleted();
CREATE FUNCTION rx04_release_lab.vault_rx04_delete_document(p_before jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
 SET search_path=pg_catalog SET timezone='UTC' AS $fn$
DECLARE b rx04_release_lab.documents%ROWTYPE; actual rx04_release_lab.documents%ROWTYPE;
BEGIN
 b:=jsonb_populate_record(NULL::rx04_release_lab.documents,p_before);
 IF auth.uid() IS NULL OR b.user_id IS DISTINCT FROM auth.uid() OR b.person_id IS NULL OR b.id IS NULL
 OR b.updated_at IS NULL OR NOT (p_before ?& ARRAY(SELECT jsonb_object_keys(to_jsonb(b))))
 THEN RAISE EXCEPTION 'RX04_DELETE_SCOPE' USING ERRCODE='42501'; END IF;
 SELECT * INTO actual FROM rx04_release_lab.documents WHERE id=b.id AND user_id=b.user_id AND person_id=b.person_id FOR UPDATE;
 IF FOUND THEN
   IF to_jsonb(actual) IS DISTINCT FROM to_jsonb(b) THEN RAISE EXCEPTION 'RX04_DELETE_STALE' USING ERRCODE='40001'; END IF;
   DELETE FROM rx04_release_lab.documents WHERE id=b.id AND user_id=b.user_id AND person_id=b.person_id;
   IF NOT FOUND THEN RAISE EXCEPTION 'RX04_DELETE_DENIED' USING ERRCODE='42501'; END IF;
 END IF;
 IF NOT EXISTS(SELECT FROM rx04_release_lab.vault_rx04_delete_receipts WHERE user_id=b.user_id AND person_id=b.person_id
   AND document_id=b.id AND fingerprint=sha256(convert_to(to_jsonb(b)::text,'UTF8')))
 THEN RAISE EXCEPTION 'RX04_DELETE_UNVERIFIED' USING ERRCODE='40001'; END IF;
 RETURN jsonb_build_object('id',b.id,'user_id',b.user_id,'person_id',b.person_id);
END $fn$;
REVOKE ALL ON FUNCTION rx04_release_lab.vault_rx04_delete_document(jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION rx04_release_lab.vault_rx04_delete_document(jsonb) TO authenticated;
-- Supabase public-schema default ACLs can grant explicit privileges even
-- after revoking PUBLIC. Assert effective permissions before committing.
DO $acl$
DECLARE role_name text; signature text;
BEGIN
 FOREACH role_name IN ARRAY ARRAY['anon','service_role'] LOOP
  FOREACH signature IN ARRAY ARRAY['rx04_release_lab.vault_rx04_update_document(jsonb,jsonb)','rx04_release_lab.vault_rx04_delete_document(jsonb)','rx04_release_lab.vault_rx04_identity_guard()','rx04_release_lab.vault_rx04_deleted()'] LOOP
   IF has_function_privilege(role_name,signature,'EXECUTE') THEN RAISE EXCEPTION 'RX04_UNEXPECTED_EXECUTE'; END IF;
  END LOOP;
  IF has_table_privilege(role_name,'rx04_release_lab.vault_rx04_delete_receipts','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN') THEN RAISE EXCEPTION 'RX04_UNEXPECTED_RECEIPT_ACCESS'; END IF;
 END LOOP;
 IF NOT has_function_privilege('authenticated','rx04_release_lab.vault_rx04_update_document(jsonb,jsonb)','EXECUTE')
 OR NOT has_function_privilege('authenticated','rx04_release_lab.vault_rx04_delete_document(jsonb)','EXECUTE')
 OR has_function_privilege('authenticated','rx04_release_lab.vault_rx04_identity_guard()','EXECUTE')
 OR has_function_privilege('authenticated','rx04_release_lab.vault_rx04_deleted()','EXECUTE')
 OR NOT has_table_privilege('authenticated','rx04_release_lab.vault_rx04_delete_receipts','SELECT')
 OR has_table_privilege('authenticated','rx04_release_lab.vault_rx04_delete_receipts','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
 THEN RAISE EXCEPTION 'RX04_AUTHENTICATED_ACL'; END IF;
END $acl$;

-- BEGIN MIXED VERSION OVERLAY
-- RX04 protected mixed-version fence: no new business writer; the reviewed CAS bodies run under a restricted NOLOGIN role.
CREATE ROLE vault_rx04_document_writer NOLOGIN NOINHERIT NOBYPASSRLS;
GRANT vault_rx04_document_writer TO postgres;
CREATE SCHEMA vault_rx04_private;
REVOKE ALL ON SCHEMA vault_rx04_private FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA vault_rx04_private TO authenticated,vault_rx04_document_writer;
GRANT USAGE ON SCHEMA rx04_release_lab,vault_macro02_private TO vault_rx04_document_writer;
GRANT EXECUTE ON FUNCTION vault_macro02_private.actor_uid(),vault_macro02_private.cutover_lock_r5(uuid,boolean,boolean) TO vault_rx04_document_writer;
GRANT SELECT ON rx04_release_lab.documents TO vault_rx04_document_writer;
GRANT UPDATE(category_id,type,title,description,metadata,attachments,is_favorite,vault_id,hospital_id,medico_id,entidade_tipo,entidade_id,updated_at) ON rx04_release_lab.documents TO vault_rx04_document_writer;
GRANT DELETE ON rx04_release_lab.documents TO vault_rx04_document_writer;
GRANT SELECT(id,user_id) ON rx04_release_lab.persons TO vault_rx04_document_writer;
GRANT SELECT ON rx04_release_lab.vault_rx04_delete_receipts TO vault_rx04_document_writer;
CREATE POLICY rx04_writer_scope ON rx04_release_lab.documents AS RESTRICTIVE FOR ALL TO vault_rx04_document_writer
USING(user_id=vault_macro02_private.actor_uid() AND EXISTS(SELECT FROM rx04_release_lab.persons p WHERE p.id=person_id AND p.user_id=vault_macro02_private.actor_uid()))
WITH CHECK(user_id=vault_macro02_private.actor_uid() AND EXISTS(SELECT FROM rx04_release_lab.persons p WHERE p.id=person_id AND p.user_id=vault_macro02_private.actor_uid()));
CREATE POLICY rx04_writer_receipt_read ON rx04_release_lab.vault_rx04_delete_receipts FOR SELECT TO vault_rx04_document_writer USING(user_id=vault_macro02_private.actor_uid());
DO $move$
DECLARE sig text; f text;
BEGIN
 FOREACH sig IN ARRAY ARRAY['vault_rx04_update_document(jsonb,jsonb)','vault_rx04_delete_document(jsonb)'] LOOP
  f:=pg_get_functiondef(('rx04_release_lab.'||sig)::regprocedure);
  IF position('SECURITY DEFINER' in f)>0 OR position('auth.uid()' in f)=0 THEN RAISE EXCEPTION 'RX04_FUNCTION_PREIMAGE'; END IF;
  EXECUTE 'ALTER FUNCTION rx04_release_lab.'||sig||' SET SCHEMA vault_rx04_private';
  f:=pg_get_functiondef(('vault_rx04_private.'||sig)::regprocedure);
  EXECUTE replace(f,'auth.uid()','vault_macro02_private.actor_uid()');
  EXECUTE 'ALTER FUNCTION vault_rx04_private.'||sig||' SECURITY DEFINER';
  EXECUTE 'REVOKE ALL ON FUNCTION vault_rx04_private.'||sig||' FROM PUBLIC,anon,authenticated,service_role';
  EXECUTE 'GRANT EXECUTE ON FUNCTION vault_rx04_private.'||sig||' TO authenticated';
 END LOOP;
END $move$;
GRANT CREATE ON SCHEMA vault_rx04_private TO vault_rx04_document_writer;
ALTER FUNCTION vault_rx04_private.vault_rx04_update_document(jsonb,jsonb) OWNER TO vault_rx04_document_writer;
ALTER FUNCTION vault_rx04_private.vault_rx04_delete_document(jsonb) OWNER TO vault_rx04_document_writer;
REVOKE CREATE ON SCHEMA vault_rx04_private FROM vault_rx04_document_writer;
CREATE FUNCTION rx04_release_lab.vault_rx04_update_document(p_before jsonb,p_after jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS 'SELECT vault_rx04_private.vault_rx04_update_document($1,$2)';
CREATE FUNCTION rx04_release_lab.vault_rx04_delete_document(p_before jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS 'SELECT vault_rx04_private.vault_rx04_delete_document($1)';
REVOKE ALL ON FUNCTION rx04_release_lab.vault_rx04_update_document(jsonb,jsonb),rx04_release_lab.vault_rx04_delete_document(jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION rx04_release_lab.vault_rx04_update_document(jsonb,jsonb),rx04_release_lab.vault_rx04_delete_document(jsonb) TO authenticated;
CREATE FUNCTION vault_rx04_private.document_write_fence() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fence$
BEGIN IF current_user IN ('authenticated','anon') THEN RAISE EXCEPTION 'RX04_TRANSITION_LEGACY_WRITE' USING ERRCODE='42501'; END IF; RETURN NULL; END $fence$;
REVOKE ALL ON FUNCTION vault_rx04_private.document_write_fence() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER rx04_transition_write_fence BEFORE UPDATE OR DELETE ON rx04_release_lab.documents FOR EACH STATEMENT EXECUTE FUNCTION vault_rx04_private.document_write_fence();

-- Deny physical removal/overwrite from legacy clients without denying INSERT/SELECT or changing avatar/private bucket policies.
CREATE POLICY rx04_retain_legacy_delete ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated,anon USING(bucket_id NOT IN ('vault-attachments','saude','documents'));
CREATE POLICY rx04_retain_legacy_update ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated,anon USING(bucket_id NOT IN ('vault-attachments','saude','documents')) WITH CHECK(bucket_id NOT IN ('vault-attachments','saude','documents'));

-- END MIXED VERSION OVERLAY

DO $route$
DECLARE
 f text:=pg_get_functiondef('vault_macro02_private.metadata_route_r4(jsonb)'::regprocedure);
 needle text:=$old$   IF a IS NULL OR b IS NULL OR a-ARRAY['data_retorno_sus','updated_at'] IS DISTINCT FROM b-ARRAY['data_retorno_sus','updated_at'] THEN RETURN false; END IF;$old$;
 replacement text:=$new$   -- RX04_CURRENT_POINTER_LAB
   IF a IS NULL OR b IS NULL THEN RETURN false; END IF;
   IF a->'document_id' IS DISTINCT FROM b->'document_id' THEN
    IF primary_kind<>'prescription-edit' OR rx_count<>1
       OR vault_macro02_private.metadata_pure_rx_r4(rx->'before') IS DISTINCT FROM true
       OR vault_macro02_private.metadata_pure_rx_r4(rx->'after') IS DISTINCT FROM true
       OR (a->'document_id'<>'null'::jsonb AND NOT vault_macro02_private.metadata_uuid_r4(a->'document_id'))
       OR a->'document_id' IS DISTINCT FROM rx->'before'->'document_id'
       OR b->'document_id' IS DISTINCT FROM rx->'after'->'document_id'
       OR a->'data_receita' IS DISTINCT FROM rx->'before'->'data'
       OR rx->'before'->'data' IS DISTINCT FROM rx->'after'->'data'
       OR b->'id' IS DISTINCT FROM rx->'after'->'medicamento_id'
       OR b->'person_id' IS DISTINCT FROM rx->'after'->'person_id'
       OR b->'user_id' IS DISTINCT FROM rx->'after'->'user_id'
       OR (b->'document_id'='null'::jsonb AND rx->'after'->'anexo_url' IS DISTINCT FROM 'null'::jsonb)
       OR (b->'document_id'<>'null'::jsonb AND NOT vault_macro02_private.metadata_uuid_r4(b->'document_id'))
       OR a-ARRAY['document_id','updated_at'] IS DISTINCT FROM b-ARRAY['document_id','updated_at']
    THEN RETURN false; END IF;
   ELSIF a-ARRAY['data_retorno_sus','updated_at'] IS DISTINCT FROM b-ARRAY['data_retorno_sus','updated_at'] THEN RETURN false;
   END IF;$new$;
BEGIN
 IF strpos(f,'RX04_CURRENT_POINTER_LAB')>0 THEN
  IF strpos(f,replacement)=0 THEN RAISE EXCEPTION 'RX04_ROUTE_DRIFT'; END IF;
  RETURN;
 END IF;
 IF length(f)-length(replace(f,needle,''))<>length(needle) THEN RAISE EXCEPTION 'RX04_ROUTE_PREIMAGE_DRIFT'; END IF;
 EXECUTE replace(f,needle,replacement);
END $route$;
DO $$ BEGIN
 IF has_schema_privilege('vault_macro02_worker','vault_macro02_private','CREATE') THEN RAISE EXCEPTION 'RX04_UNEXPECTED_WORKER_CREATE'; END IF;
END $$;
-- Existing worker has SELECT(id,user_id,person_id) and account-restricted
-- RLS on documents. Extend only the columns needed to validate this exact
-- relation; no document insert/update/delete or new public RPC privilege.
GRANT SELECT(category_id,type,entidade_tipo,entidade_id,metadata,attachments) ON rx04_release_lab.documents TO vault_macro02_worker;
-- FOR SHARE conflicts with a non-key document update. The worker has no
-- UPDATE privilege, so limit row locking to this private, non-writing helper.
CREATE OR REPLACE FUNCTION vault_macro02_private.rx04_lock_document(doc uuid,person uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $lock$
BEGIN
 PERFORM 1 FROM rx04_release_lab.documents d WHERE d.id=doc AND d.person_id=person
  AND d.user_id=auth.uid() FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'RX04_CURRENT_DOCUMENT_RELATION'; END IF;
END $lock$;
REVOKE ALL ON FUNCTION vault_macro02_private.rx04_lock_document(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION vault_macro02_private.rx04_lock_document(uuid,uuid) TO vault_macro02_worker;
GRANT CREATE ON SCHEMA vault_macro02_private TO vault_macro02_worker;
SET LOCAL ROLE vault_macro02_worker;
DO $writer$
DECLARE
 f text:=pg_get_functiondef('vault_macro02_private.commit_metadata_r5(jsonb)'::regprocedure);
 needle text:=$old$ -- Dependency order: delete children first; create parents first. Ordinary$old$;
 replacement text:=$new$ -- RX04_CURRENT_POINTER_LAB: existing receipt replay above is deliberately
 -- unaffected by later document edits. A new mixed edit must prove the exact
 -- new prescription relation, not merely document presence in the account.
 PERFORM vault_macro02_private.rx04_lock_document((m->'after'->>'document_id')::uuid,(m->'after'->>'person_id')::uuid)
 FROM jsonb_array_elements(p_intent->'changes') m
 WHERE m->>'kind'='medication-metadata'
 AND m->'before'->'document_id' IS DISTINCT FROM m->'after'->'document_id'
 AND m->'after'->>'document_id' IS NOT NULL
 ORDER BY m->'after'->>'document_id';
 IF EXISTS(
  SELECT 1 FROM jsonb_array_elements(p_intent->'changes') m
   CROSS JOIN jsonb_array_elements(p_intent->'changes') rx
   WHERE m->>'kind'='medication-metadata' AND rx->>'kind'='prescription-edit'
    AND m->'before'->'document_id' IS DISTINCT FROM m->'after'->'document_id'
    AND m->'after'->>'document_id' IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM rx04_release_lab.documents d
     WHERE d.id=(m->'after'->>'document_id')::uuid
      AND d.user_id=uid AND d.person_id=(m->'after'->>'person_id')::uuid
      AND d.category_id='saude' AND d.type='receita'
      AND d.entidade_tipo='medicamento' AND d.entidade_id=m->'after'->>'id'
      AND d.metadata->>'medicamento_id'=m->'after'->>'id'
      AND d.metadata->>'dosage'=m->'after'->>'dosagem'
      AND d.metadata->>'prescription_date'=rx->'after'->>'data'
      AND (rx->'after'->>'anexo_url' IS NULL OR EXISTS(
       SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(d.attachments)='array' THEN d.attachments ELSE '[]'::jsonb END) AS rx04_attachment(value)
       WHERE rx04_attachment.value->>'url'=rx->'after'->>'anexo_url'))
    )
 ) THEN RAISE EXCEPTION 'RX04_CURRENT_DOCUMENT_RELATION'; END IF;
 -- A shared old pointer is ambiguous, including an unattached same-day
 -- receipt. Preserve both facts rather than choosing one implicitly.
 IF EXISTS(
  SELECT 1 FROM jsonb_array_elements(p_intent->'changes') m
  CROSS JOIN jsonb_array_elements(p_intent->'changes') rx
  WHERE m->>'kind'='medication-metadata' AND rx->>'kind'='prescription-edit'
   AND m->'before'->'document_id' IS DISTINCT FROM m->'after'->'document_id'
   AND EXISTS(SELECT 1 FROM rx04_release_lab.renovacoes other
    WHERE other.user_id=uid AND other.person_id=(rx->'before'->>'person_id')::uuid
     AND other.medicamento_id=(rx->'before'->>'medicamento_id')::uuid AND other.id<>(rx->'before'->>'id')::uuid
     AND ((rx->'before'->>'document_id' IS NOT NULL AND other.document_id=(rx->'before'->>'document_id')::uuid)
       OR (rx->'before'->>'document_id' IS NULL AND other.document_id IS NULL AND other.data=(rx->'before'->>'data')::date)))
 ) THEN RAISE EXCEPTION 'RX04_CURRENT_DOCUMENT_AMBIGUOUS'; END IF;
 -- Dependency order: delete children first; create parents first. Ordinary$new$;
BEGIN
 IF strpos(f,'RX04_CURRENT_POINTER_LAB')>0 THEN
  IF strpos(f,replacement)=0 THEN RAISE EXCEPTION 'RX04_WRITER_DRIFT'; END IF;
  RETURN;
 END IF;
 IF length(f)-length(replace(f,needle,''))<>length(needle) THEN RAISE EXCEPTION 'RX04_WRITER_PREIMAGE_DRIFT'; END IF;
 EXECUTE replace(f,needle,replacement);
END $writer$;
RESET ROLE;
REVOKE CREATE ON SCHEMA vault_macro02_private FROM vault_macro02_worker;
DO $$ BEGIN
 IF has_schema_privilege('vault_macro02_worker','vault_macro02_private','CREATE')
 OR has_any_column_privilege('vault_macro02_worker','rx04_release_lab.documents','INSERT,UPDATE')
 OR has_table_privilege('vault_macro02_worker','rx04_release_lab.documents','DELETE,TRUNCATE')
 OR NOT (SELECT pg_get_userbyid(proowner)='vault_macro02_worker' AND prosecdef
    AND NOT has_function_privilege('anon',oid,'EXECUTE')
    AND has_function_privilege('authenticated',oid,'EXECUTE')
    AND strpos(pg_get_functiondef(oid),'RX04_CURRENT_POINTER_LAB')>0
    FROM pg_proc WHERE oid='vault_macro02_private.commit_metadata_r5(jsonb)'::regprocedure)
 THEN RAISE EXCEPTION 'RX04_ACL_OR_BODY'; END IF;
END $$;
-- Verify actual effective authority; marker remains absent.
DO $postflight$
DECLARE role_id oid; sig text;
BEGIN
 SELECT oid INTO STRICT role_id FROM pg_roles WHERE rolname='vault_rx04_document_writer' AND NOT rolcanlogin AND NOT rolinherit AND NOT rolbypassrls AND NOT rolsuper AND NOT rolcreaterole AND NOT rolcreatedb;
 IF pg_has_role('authenticated',role_id,'MEMBER') OR pg_has_role('anon',role_id,'MEMBER') OR pg_has_role('authenticator',role_id,'MEMBER')
 OR has_schema_privilege(role_id,'vault_rx04_private','CREATE') OR has_schema_privilege(role_id,'public','CREATE') OR has_schema_privilege(role_id,'vault_macro02_private','CREATE')
 OR has_table_privilege(role_id,'rx04_release_lab.vault_rx04_delete_receipts','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
 OR has_any_column_privilege(role_id,'rx04_release_lab.documents','INSERT') OR has_table_privilege(role_id,'rx04_release_lab.documents','TRUNCATE')
 THEN RAISE EXCEPTION 'RX04_ROLE_BOUNDARY'; END IF;
 FOREACH sig IN ARRAY ARRAY['vault_rx04_update_document(jsonb,jsonb)','vault_rx04_delete_document(jsonb)'] LOOP
 IF NOT EXISTS(SELECT FROM pg_proc WHERE oid=('vault_rx04_private.'||sig)::regprocedure AND proowner=role_id AND prosecdef)
 OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=('rx04_release_lab.'||sig)::regprocedure AND NOT prosecdef)
 OR NOT has_function_privilege('authenticated','rx04_release_lab.'||sig,'EXECUTE')
 OR has_function_privilege('anon','rx04_release_lab.'||sig,'EXECUTE') OR has_function_privilege('service_role','rx04_release_lab.'||sig,'EXECUTE')
 OR has_function_privilege('anon','vault_rx04_private.'||sig,'EXECUTE') OR has_function_privilege('service_role','vault_rx04_private.'||sig,'EXECUTE')
 THEN RAISE EXCEPTION 'RX04_RPC_BOUNDARY'; END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname IN ('rx04_retain_legacy_delete','rx04_retain_legacy_update') AND permissive='RESTRICTIVE')<>2
 OR NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid='rx04_release_lab.documents'::regclass AND tgname='rx04_transition_write_fence' AND tgenabled='O')
 OR to_regprocedure('rx04_release_lab.vault_macro02_rx04_contract_v1()') IS NOT NULL
 THEN RAISE EXCEPTION 'RX04_TRANSITION_POSTIMAGE'; END IF;
END $postflight$;

INSERT INTO rx04_release_lab.exames(id,user_id,person_id,document_id) VALUES(rx04_release_lab.lab_id(995),rx04_release_lab.lab_id(2),rx04_release_lab.lab_id(1),rx04_release_lab.lab_id(70));
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
SET LOCAL request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated"}';
SET LOCAL ROLE authenticated;
DO $test$
DECLARE b jsonb; a jsonb; ack jsonb; f jsonb;
BEGIN
 SELECT to_jsonb(d) INTO STRICT b FROM rx04_release_lab.documents d WHERE id=rx04_release_lab.lab_id(70);
 a:=b||jsonb_build_object('title','R6 synthetic edit','updated_at',(b->>'updated_at')::timestamptz+interval '1 second');
 IF rx04_release_lab.vault_rx04_update_document(b,a) IS DISTINCT FROM a OR rx04_release_lab.vault_rx04_update_document(b,a) IS DISTINCT FROM a THEN RAISE EXCEPTION 'CAS_ACK'; END IF;
 BEGIN PERFORM rx04_release_lab.vault_rx04_update_document(b,a||'{"title":"conflict"}'); RAISE EXCEPTION 'STALE_ACCEPTED'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN PERFORM rx04_release_lab.vault_rx04_update_document(a,a||jsonb_build_object('type','changed','updated_at',(a->>'updated_at')::timestamptz+interval '1 second')); RAISE EXCEPTION 'LINKED_IDENTITY_ACCEPTED'; EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 BEGIN PERFORM rx04_release_lab.vault_rx04_delete_document(a); RAISE EXCEPTION 'LINKED_DELETE_ACCEPTED'; EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 BEGIN PERFORM rx04_release_lab.vault_rx04_delete_document(b); RAISE EXCEPTION 'STALE_DELETE_ACCEPTED'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN UPDATE rx04_release_lab.documents SET title='blind' WHERE id=rx04_release_lab.lab_id(70); RAISE EXCEPTION 'BLIND_UPDATE'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN DELETE FROM rx04_release_lab.documents WHERE id=rx04_release_lab.lab_id(999); RAISE EXCEPTION 'FALSE_ZERO_ROW_ACK'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO rx04_release_lab.documents(id,user_id,person_id,title) VALUES(rx04_release_lab.lab_id(70),auth.uid(),rx04_release_lab.lab_id(1),'blind') ON CONFLICT(id) DO UPDATE SET title=excluded.title; RAISE EXCEPTION 'BLIND_UPSERT'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 INSERT INTO rx04_release_lab.documents(id,user_id,person_id,title) VALUES(rx04_release_lab.lab_id(70),auth.uid(),rx04_release_lab.lab_id(1),'ignore') ON CONFLICT(id) DO NOTHING;
 INSERT INTO rx04_release_lab.documents(id,user_id,person_id,title,created_at,updated_at) VALUES(rx04_release_lab.lab_id(72),auth.uid(),rx04_release_lab.lab_id(1),'new','2026-12-01','2026-12-01') ON CONFLICT(id) DO NOTHING;
 SELECT to_jsonb(d) INTO STRICT f FROM rx04_release_lab.documents d WHERE id=rx04_release_lab.lab_id(72);
 ack:=rx04_release_lab.vault_rx04_delete_document(f);
 IF ack->>'id' IS DISTINCT FROM f->>'id' OR rx04_release_lab.vault_rx04_delete_document(f) IS DISTINCT FROM ack THEN RAISE EXCEPTION 'DELETE_RECEIPT'; END IF;
 BEGIN PERFORM rx04_release_lab.vault_rx04_delete_document(f||'{"title":"other"}'); RAISE EXCEPTION 'FALSE_RECEIPT'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN PERFORM rx04_release_lab.vault_rx04_update_document(b||jsonb_build_object('user_id',rx04_release_lab.lab_id(4)),a||jsonb_build_object('user_id',rx04_release_lab.lab_id(4))); RAISE EXCEPTION 'CROSS_ACCOUNT'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF current_user<>'authenticated' THEN RAISE EXCEPTION 'ROLE_LEAK'; END IF;
END $test$;
RESET ROLE;
DO $final$
BEGIN
 IF NOT EXISTS(SELECT FROM vault_macro02_private.cutover_fence_r3 WHERE user_id=rx04_release_lab.lab_id(2) AND state='frozen' AND epoch=rx04_release_lab.lab_id(90) AND generation=2) THEN RAISE EXCEPTION 'FENCE_DRIFT'; END IF;
 IF strpos(pg_get_functiondef('vault_macro02_private.metadata_route_r4(jsonb)'::regprocedure),'RX04_CURRENT_POINTER_LAB')=0 OR strpos(pg_get_functiondef('vault_macro02_private.commit_metadata_r5(jsonb)'::regprocedure),'RX04_CURRENT_POINTER_LAB')=0 THEN RAISE EXCEPTION 'POINTER_DDL'; END IF;
END $final$;
SELECT 'RX04_FULL_ENVELOPE_SYNTHETIC_PG17_PASS' AS result, NOT pg_has_role('authenticated','vault_rx04_document_writer','MEMBER') AS role_isolated, NOT has_schema_privilege('vault_macro02_worker','vault_macro02_private','CREATE') AS worker_unchanged, (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname IN ('rx04_retain_legacy_delete','rx04_retain_legacy_update')) AS retention_policies, to_regprocedure('rx04_release_lab.vault_macro02_rx04_contract_v1()') IS NULL AS marker_absent;
ROLLBACK;