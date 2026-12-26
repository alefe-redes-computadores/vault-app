-- ONE VAULT — HML Reproducible Base Schema Bootstrap (100% Additive & Idempotent)
-- ATENÇÃO:
-- 1. Uso EXCLUSIVO em HML isolado (vault-edge-lab: hnjcjleecmczclhfbccr).
-- 2. Nunca executar em produção (gqxqbfkcgfhsqtwjlhvz / bwggczkzsqcdeayyysmx) nem em Finanças HML (lsjlbssmasghzrbfnlkl).
-- 3. Não apaga, não altera nem sobrescreve tabelas/dados existentes (usa IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).

BEGIN;

-- Extensões comumente requeridas pelas migrations incrementais
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------------------------------------------------------------------------
-- 1. persons & settings (preserva tabelas existentes no vault-edge-lab)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.persons (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE
);

ALTER TABLE public.persons
  ADD COLUMN IF NOT EXISTS name text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS avatar_url text,
  ADD COLUMN IF NOT EXISTS color text,
  ADD COLUMN IF NOT EXISTS is_default boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS persons_id_user_id_uidx ON public.persons(id, user_id);
CREATE INDEX IF NOT EXISTS persons_user_idx ON public.persons(user_id);

CREATE TABLE IF NOT EXISTS public.settings (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  default_person_id uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NULL
);

ALTER TABLE public.settings
  ADD COLUMN IF NOT EXISTS brain_v5_alert_ledger jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS health_intelligence_decisions jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS default_person_revision text NULL,
  ADD COLUMN IF NOT EXISTS settings_ledger_cas text NULL,
  ADD COLUMN IF NOT EXISTS home_context_preferences jsonb NULL,
  ADD COLUMN IF NOT EXISTS notification_inbox jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS experience_preferences jsonb NULL;

CREATE UNIQUE INDEX IF NOT EXISTS settings_id_user_id_uidx ON public.settings(id, user_id);
CREATE UNIQUE INDEX IF NOT EXISTS settings_user_id_uidx ON public.settings(user_id);

-- ---------------------------------------------------------------------------
-- 2. Entidades auxiliares compartilhadas
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.medicos (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  nome text,
  especialidade text,
  crm text,
  telefone text,
  email text,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  categoria_profissional text,
  conselho_tipo text,
  conselho_numero text,
  conselho_uf text,
  a1_identity_revision integer NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS medicos_id_user_id_uidx ON public.medicos(id, user_id);

CREATE TABLE IF NOT EXISTS public.farmacias (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  nome text,
  endereco text,
  telefone text,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  tipo text,
  is_sus boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS farmacias_id_user_id_uidx ON public.farmacias(id, user_id);

CREATE TABLE IF NOT EXISTS public.hospitais (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  nome text,
  endereco text,
  telefone text,
  tipo text,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  medico_ids uuid[] DEFAULT '{}'::uuid[]
);
CREATE UNIQUE INDEX IF NOT EXISTS hospitais_id_user_id_uidx ON public.hospitais(id, user_id);

CREATE TABLE IF NOT EXISTS public.locais (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  nome text,
  endereco text,
  telefone text,
  tipo text,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  medico_ids uuid[] DEFAULT '{}'::uuid[]
);
CREATE UNIQUE INDEX IF NOT EXISTS locais_id_user_id_uidx ON public.locais(id, user_id);

CREATE TABLE IF NOT EXISTS public.cids (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  person_id uuid NOT NULL,
  codigo text,
  descricao text,
  data_diagnostico date,
  medico_id uuid,
  hospital_id uuid,
  local_id uuid,
  observacoes text,
  anexo_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS cids_id_user_id_uidx ON public.cids(id, user_id);

-- ---------------------------------------------------------------------------
-- 3. documents, credentials, consultas, cirurgias, exam_orders, registros_saude
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.documents (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  person_id uuid,
  category_id text,
  type text,
  title text,
  description text,
  metadata jsonb DEFAULT '{}'::jsonb,
  attachments jsonb DEFAULT '[]'::jsonb,
  is_favorite boolean NOT NULL DEFAULT false,
  vault_id text,
  hospital_id uuid,
  medico_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  entidade_tipo text,
  entidade_id uuid
);
CREATE UNIQUE INDEX IF NOT EXISTS documents_id_user_id_uidx ON public.documents(id, user_id);

CREATE TABLE IF NOT EXISTS public.credentials (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  person_id uuid,
  title text,
  service text,
  username text,
  notes text,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.consultas (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  person_id uuid NOT NULL,
  medico_id uuid,
  hospital_id uuid,
  local_id uuid,
  document_id uuid,
  data date,
  horario time,
  especialidade text,
  status text,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS consultas_id_user_id_uidx ON public.consultas(id, user_id);

CREATE TABLE IF NOT EXISTS public.cirurgias (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  person_id uuid NOT NULL,
  medico_id uuid,
  hospital_id uuid,
  local_id uuid,
  document_id uuid,
  nome text,
  data date,
  status text,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS cirurgias_id_user_id_uidx ON public.cirurgias(id, user_id);

CREATE TABLE IF NOT EXISTS public.exam_orders (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  person_id uuid NOT NULL,
  consulta_id uuid,
  medico_id uuid,
  document_id uuid,
  titulo text,
  status text,
  data date,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS exam_orders_id_user_id_uidx ON public.exam_orders(id, user_id);

CREATE TABLE IF NOT EXISTS public.registros_saude (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  person_id uuid NOT NULL,
  tipo text,
  nome text,
  valor numeric,
  unidade text,
  data date,
  horario time,
  observacoes text,
  origem text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS registros_saude_id_user_id_uidx ON public.registros_saude(id, user_id);

CREATE TABLE IF NOT EXISTS public.clinical_asset_links (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  person_id uuid NOT NULL,
  document_id uuid,
  entity_type text,
  entity_id uuid,
  role text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 4. tratamentos, medicamentos, dose_logs, renovacoes, a1_*
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tratamentos (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  person_id uuid NOT NULL,
  nome text,
  status text,
  cor text,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  cid_ids uuid[] DEFAULT '{}'::uuid[],
  hospital_ids uuid[] DEFAULT '{}'::uuid[],
  local_ids uuid[] DEFAULT '{}'::uuid[],
  medico_ids uuid[] DEFAULT '{}'::uuid[],
  data_inicio date,
  condicao text,
  visual_icon text,
  visual_icon_revision integer NOT NULL DEFAULT 0,
  visual_icon_updated_at timestamptz,
  visual_icon_operation_id uuid
);
CREATE UNIQUE INDEX IF NOT EXISTS tratamentos_id_user_id_uidx ON public.tratamentos(id, user_id);

CREATE TABLE IF NOT EXISTS public.medicamentos (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  person_id uuid NOT NULL,
  document_id uuid,
  medico_id uuid,
  farmacia_id uuid,
  hospital_id uuid,
  local_id uuid,
  nome text NOT NULL,
  dosagem text,
  medico text,
  farmacia text,
  data_receita date,
  proxima_renovacao date,
  tipo_receita text,
  tipo_uso text,
  forma_farmaceutica text,
  cor_principal text,
  cor_secundaria text,
  status text,
  estoque_quantidade numeric,
  estoque_data_referencia date,
  estoque_horarios jsonb DEFAULT '[]'::jsonb,
  estoque_unidade_por_dose numeric,
  estoque_unidade_medida text,
  estoque_ml_total numeric,
  estoque_gotas_por_ml numeric,
  formato text,
  cores jsonb,
  preco numeric,
  motivo_descontinuacao text,
  medico_descontinuacao_id uuid,
  medico_descontinuacao_nome text,
  substituido_por_id uuid,
  data_descontinuacao date,
  historico_dosagens jsonb DEFAULT '[]'::jsonb,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  cid_ids uuid[] DEFAULT '{}'::uuid[],
  tratamento_ids uuid[] DEFAULT '{}'::uuid[],
  tipo_aquisicao text,
  data_retorno_sus date,
  lembrete_receita_modo text NOT NULL DEFAULT 'automatico',
  lembrete_receita_data date,
  catalog_snapshot jsonb,
  contexto_clinico_m1 jsonb,
  estoque_ciclo_id uuid,
  macro02_stock_managed boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS medicamentos_id_user_id_uidx ON public.medicamentos(id, user_id);
CREATE INDEX IF NOT EXISTS medicamentos_owner_person_idx ON public.medicamentos(user_id, person_id);

CREATE TABLE IF NOT EXISTS public.medicamento_tratamentos (
  id uuid PRIMARY KEY,
  medicamento_id uuid NOT NULL REFERENCES public.medicamentos(id) ON DELETE CASCADE,
  tratamento_id uuid NOT NULL REFERENCES public.tratamentos(id) ON DELETE CASCADE,
  UNIQUE (medicamento_id, tratamento_id)
);

CREATE TABLE IF NOT EXISTS public.dose_logs (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  person_id uuid NOT NULL,
  medicamento_id uuid NOT NULL,
  data date NOT NULL,
  horario text,
  tomado_em timestamptz,
  ignorado_em timestamptz,
  quantidade numeric,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  observacoes text,
  synced boolean NOT NULL DEFAULT true,
  dose_kind text,
  motivo text,
  unidade_dose text,
  unidade_dose_rotulo text,
  fonte_unidade text,
  estoque_movimento jsonb,
  farmaco_snapshot jsonb
);
CREATE UNIQUE INDEX IF NOT EXISTS dose_logs_id_user_id_uidx ON public.dose_logs(id, user_id);
CREATE INDEX IF NOT EXISTS dose_logs_owner_person_data_idx ON public.dose_logs(user_id, person_id, data);

CREATE TABLE IF NOT EXISTS public.renovacoes (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  person_id uuid NOT NULL,
  document_id uuid,
  medicamento_id uuid NOT NULL,
  medico_id uuid,
  farmacia_id uuid,
  hospital_id uuid,
  local_id uuid,
  quantidade numeric,
  preco numeric,
  lote text,
  validade_produto date,
  data date,
  anexo_url text,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  tipo_aquisicao text,
  data_retorno_sus date,
  data_proxima_retirada date,
  exige_nova_receita boolean NOT NULL DEFAULT false,
  data_aquisicao date,
  medicamento_nome text,
  medicamento_dosagem text,
  a3_location_snapshot jsonb,
  a3_location_changes jsonb
);
CREATE UNIQUE INDEX IF NOT EXISTS renovacoes_id_user_id_uidx ON public.renovacoes(id, user_id);

CREATE TABLE IF NOT EXISTS public.a1_prescription_links (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  person_id uuid NOT NULL,
  medicamento_id uuid NOT NULL,
  renovacao_anterior_id uuid,
  renovacao_atual_id uuid,
  tipo text,
  origem text,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.a1_supply_locations (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  person_id uuid NOT NULL,
  fornecimento_id uuid,
  farmacia_id uuid,
  local_id uuid,
  inicio_vigencia date,
  origem text,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  a3_location_snapshot jsonb
);

CREATE TABLE IF NOT EXISTS public.a1_treatment_phases (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  person_id uuid NOT NULL,
  tratamento_id uuid NOT NULL,
  tipo text,
  data_efetiva date,
  origem text,
  profissional_id uuid,
  titulo text,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  regime_a4 jsonb
);

-- ---------------------------------------------------------------------------
-- 5. RLS obrigatório (owner = auth.uid()) em todas as tabelas base criadas
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'persons','settings','medicos','farmacias','hospitais','locais','cids',
    'documents','credentials','consultas','cirurgias','exam_orders','registros_saude',
    'clinical_asset_links','tratamentos','medicamentos','dose_logs','renovacoes',
    'a1_prescription_links','a1_supply_locations','a1_treatment_phases'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id)',
        t || '_hml_owner_all', t
      );
    END IF;
  END LOOP;
END $$;

ALTER TABLE public.medicamento_tratamentos ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.medicamento_tratamentos TO authenticated;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'medicamento_tratamentos'
  ) THEN
    CREATE POLICY medicamento_tratamentos_hml_owner_all
      ON public.medicamento_tratamentos
      FOR ALL TO authenticated
      USING (EXISTS (SELECT 1 FROM public.medicamentos m WHERE m.id = medicamento_id AND m.user_id = (select auth.uid())))
      WITH CHECK (EXISTS (SELECT 1 FROM public.medicamentos m WHERE m.id = medicamento_id AND m.user_id = (select auth.uid())));
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 6. Storage buckets HML: vault-attachments (privado) e avatars (privado/owner)
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('vault-attachments', 'vault-attachments', false)
ON CONFLICT (id) DO UPDATE SET public = false;

INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS hml_vault_attachments_select ON storage.objects;
DROP POLICY IF EXISTS hml_vault_attachments_insert ON storage.objects;
DROP POLICY IF EXISTS hml_vault_attachments_update ON storage.objects;
DROP POLICY IF EXISTS hml_vault_attachments_delete ON storage.objects;

CREATE POLICY hml_vault_attachments_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'vault-attachments' AND split_part(name, '/', 1) = (SELECT auth.uid())::text);
CREATE POLICY hml_vault_attachments_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'vault-attachments' AND split_part(name, '/', 1) = (SELECT auth.uid())::text AND (owner_id IS NULL OR owner_id = (SELECT auth.uid())::text));
CREATE POLICY hml_vault_attachments_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'vault-attachments' AND split_part(name, '/', 1) = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'vault-attachments' AND split_part(name, '/', 1) = (SELECT auth.uid())::text);
CREATE POLICY hml_vault_attachments_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'vault-attachments' AND split_part(name, '/', 1) = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS hml_avatars_select ON storage.objects;
DROP POLICY IF EXISTS hml_avatars_insert ON storage.objects;
DROP POLICY IF EXISTS hml_avatars_update ON storage.objects;
DROP POLICY IF EXISTS hml_avatars_delete ON storage.objects;

CREATE POLICY hml_avatars_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND split_part(name, '/', 1) = (SELECT auth.uid())::text);
CREATE POLICY hml_avatars_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND split_part(name, '/', 1) = (SELECT auth.uid())::text AND (owner_id IS NULL OR owner_id = (SELECT auth.uid())::text));
CREATE POLICY hml_avatars_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND split_part(name, '/', 1) = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'avatars' AND split_part(name, '/', 1) = (SELECT auth.uid())::text);
CREATE POLICY hml_avatars_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND split_part(name, '/', 1) = (SELECT auth.uid())::text);

COMMIT;
