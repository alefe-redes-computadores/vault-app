-- ============================================================================
-- hml_m06_vital_cols_and_catalog_rpc.sql
-- Target: Supabase HML ONLY (hnjcjleecmczclhfbccr / vault-edge-lab)
-- Fixes live edge_logs 400/404 errors observed during Muse M05 retest:
--   1. public.vital_nutrition_plan_versions missing columns (14x GET 400)
--   2. public.vital_workout_sessions missing columns (14x GET 400)
--   3. public.medication_substances (+ catalog sibling tables) missing (HEAD 404)
--   4. public.search_medication_catalog parameter mismatch (2x POST 404):
--      replaces (query_text, max_results) with (p_query, p_limit, p_min_score)
-- Additive and idempotent. Does NOT touch any user data, documents, or RLS.
-- ============================================================================

create extension if not exists pg_trgm;

-- 1. public.vital_nutrition_plan_versions (align with 20261125234659_vault_evolution_macro01_vital_r4.sql)
alter table public.vital_nutrition_plan_versions
  add column if not exists modality_ids jsonb not null default '[]'::jsonb,
  add column if not exists modalities jsonb not null default '[]'::jsonb,
  add column if not exists custom_modality text,
  add column if not exists rules jsonb not null default '[]'::jsonb,
  add column if not exists targets jsonb not null default '{}'::jsonb,
  add column if not exists origin text not null default 'user',
  add column if not exists notes text;

-- 2. public.vital_workout_sessions (align with 20261125234659_vault_evolution_macro01_vital_r4.sql)
alter table public.vital_workout_sessions
  add column if not exists active_seconds integer,
  add column if not exists pause_seconds integer,
  add column if not exists duration_source text,
  add column if not exists location_id uuid,
  add column if not exists location_label text,
  add column if not exists plan_version_id uuid,
  add column if not exists rehab_program_id uuid,
  add column if not exists notes text,
  add column if not exists items jsonb not null default '[]'::jsonb,
  add column if not exists clock jsonb;

-- 3. Medication catalog global read-only tables (align with 20260905_create_medication_catalog.sql)
create table if not exists public.medication_substances (
  id uuid primary key default gen_random_uuid(),
  canonical_name text not null,
  canonical_name_normalized text not null,
  source_version_id uuid null references public.medication_catalog_versions(id) on delete set null,
  external_id text null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint medication_substances_canonical_name_check check (length(trim(canonical_name)) > 0),
  constraint medication_substances_canonical_name_normalized_check check (length(trim(canonical_name_normalized)) > 0),
  constraint medication_substances_canonical_name_normalized_unique unique (canonical_name_normalized)
);
create index if not exists medication_substances_source_version_idx on public.medication_substances (source_version_id);
create index if not exists medication_substances_active_idx on public.medication_substances (active);
create index if not exists medication_substances_name_trgm_idx on public.medication_substances using gin (canonical_name_normalized gin_trgm_ops);

create table if not exists public.medication_products (
  id uuid primary key default gen_random_uuid(),
  substance_id uuid not null references public.medication_substances(id) on delete cascade,
  product_name text not null,
  product_name_normalized text not null,
  product_kind text not null default 'other',
  manufacturer text null,
  registration_number text null,
  source_version_id uuid null references public.medication_catalog_versions(id) on delete set null,
  external_id text null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint medication_products_name_check check (length(trim(product_name)) > 0),
  constraint medication_products_name_normalized_check check (length(trim(product_name_normalized)) > 0),
  constraint medication_products_kind_check check (product_kind in ('brand', 'generic', 'similar', 'other'))
);
create index if not exists medication_products_substance_idx on public.medication_products (substance_id);
create index if not exists medication_products_source_version_idx on public.medication_products (source_version_id);
create index if not exists medication_products_active_idx on public.medication_products (active);
create index if not exists medication_products_name_normalized_idx on public.medication_products (product_name_normalized);
create index if not exists medication_products_name_trgm_idx on public.medication_products using gin (product_name_normalized gin_trgm_ops);
create unique index if not exists medication_products_registration_number_unique_idx on public.medication_products (registration_number) where registration_number is not null;

create table if not exists public.medication_aliases (
  id uuid primary key default gen_random_uuid(),
  substance_id uuid null references public.medication_substances(id) on delete cascade,
  product_id uuid null references public.medication_products(id) on delete cascade,
  alias text not null,
  alias_normalized text not null,
  alias_kind text not null default 'other',
  source_version_id uuid null references public.medication_catalog_versions(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint medication_aliases_alias_check check (length(trim(alias)) > 0),
  constraint medication_aliases_alias_normalized_check check (length(trim(alias_normalized)) > 0),
  constraint medication_aliases_target_check check ((substance_id is not null and product_id is null) or (substance_id is null and product_id is not null)),
  constraint medication_aliases_kind_check check (alias_kind in ('synonym', 'abbreviation', 'legacy_name', 'commercial_name', 'other'))
);
create index if not exists medication_aliases_substance_idx on public.medication_aliases (substance_id);
create index if not exists medication_aliases_product_idx on public.medication_aliases (product_id);
create index if not exists medication_aliases_source_version_idx on public.medication_aliases (source_version_id);
create index if not exists medication_aliases_normalized_idx on public.medication_aliases (alias_normalized);
create index if not exists medication_aliases_trgm_idx on public.medication_aliases using gin (alias_normalized gin_trgm_ops);

create table if not exists public.medication_presentations (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.medication_products(id) on delete cascade,
  presentation_label text not null,
  concentration_value numeric null,
  concentration_unit text null,
  pharmaceutical_form text null,
  pharmaceutical_form_normalized text null,
  package_description text null,
  source_version_id uuid null references public.medication_catalog_versions(id) on delete set null,
  external_id text null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint medication_presentations_label_check check (length(trim(presentation_label)) > 0),
  constraint medication_presentations_concentration_value_check check (concentration_value is null or concentration_value > 0)
);
create index if not exists medication_presentations_product_idx on public.medication_presentations (product_id);
create index if not exists medication_presentations_active_idx on public.medication_presentations (active);

create table if not exists public.medication_regulatory_rules (
  id uuid primary key default gen_random_uuid(),
  substance_id uuid not null references public.medication_substances(id) on delete cascade,
  regulatory_class text null,
  prescription_model text null,
  vault_prescription_type text null,
  source_version_id uuid not null references public.medication_catalog_versions(id) on delete restrict,
  effective_from date null,
  effective_until date null,
  verified_at timestamptz not null default now(),
  notes text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint medication_regulatory_rules_vault_prescription_type_check check (vault_prescription_type is null or vault_prescription_type in ('comum', 'amarela', 'azul', 'branca')),
  constraint medication_regulatory_rules_effective_range_check check (effective_from is null or effective_until is null or effective_until >= effective_from)
);
create index if not exists medication_regulatory_rules_substance_idx on public.medication_regulatory_rules (substance_id);

-- RLS & read-only grants for catalog tables (no INSERT/UPDATE/DELETE policies for app users)
alter table public.medication_substances enable row level security;
alter table public.medication_products enable row level security;
alter table public.medication_aliases enable row level security;
alter table public.medication_presentations enable row level security;
alter table public.medication_regulatory_rules enable row level security;

revoke all on public.medication_substances, public.medication_products, public.medication_aliases, public.medication_presentations, public.medication_regulatory_rules from public, anon, authenticated;
grant select on public.medication_substances, public.medication_products, public.medication_aliases, public.medication_presentations, public.medication_regulatory_rules to authenticated;

drop policy if exists medication_substances_read on public.medication_substances;
create policy medication_substances_read on public.medication_substances for select to authenticated using (true);

drop policy if exists medication_products_read on public.medication_products;
create policy medication_products_read on public.medication_products for select to authenticated using (true);

drop policy if exists medication_aliases_read on public.medication_aliases;
create policy medication_aliases_read on public.medication_aliases for select to authenticated using (true);

drop policy if exists medication_presentations_read on public.medication_presentations;
create policy medication_presentations_read on public.medication_presentations for select to authenticated using (true);

drop policy if exists medication_regulatory_rules_read on public.medication_regulatory_rules;
create policy medication_regulatory_rules_read on public.medication_regulatory_rules for select to authenticated using (true);

-- 4. Replace public.search_medication_catalog with exact v2 client contract
drop function if exists public.search_medication_catalog(text, integer);

create or replace function public.search_medication_catalog(
  p_query text,
  p_limit integer default 10,
  p_min_score real default 0.30
)
returns table (
  reference_id uuid,
  reference_type text,
  matched_text text,
  score real
)
language sql
stable
security invoker
set search_path = public
as $$
  with query_value as (
    select lower(trim(coalesce(p_query, ''))) as value
  ),
  direct_candidates as (
    select
      s.id as reference_id,
      'substance'::text as reference_type,
      s.canonical_name as matched_text,
      case
        when s.canonical_name_normalized = q.value then 1.00::real
        when s.canonical_name_normalized like q.value || '%' then 0.98::real
        else 0.94::real
      end as score
    from public.medication_substances s
    cross join query_value q
    where s.active = true
      and q.value <> ''
      and s.canonical_name_normalized like '%' || q.value || '%'
    union all
    select
      p.id as reference_id,
      'product'::text as reference_type,
      p.product_name as matched_text,
      case
        when p.product_name_normalized = q.value then 1.00::real
        when p.product_name_normalized like q.value || '%' then 0.98::real
        else 0.94::real
      end as score
    from public.medication_products p
    cross join query_value q
    where p.active = true
      and q.value <> ''
      and p.product_name_normalized like '%' || q.value || '%'
    union all
    select
      coalesce(a.product_id, a.substance_id) as reference_id,
      case when a.product_id is not null then 'product' else 'substance' end::text as reference_type,
      a.alias as matched_text,
      similarity(a.alias_normalized, q.value)::real as score
    from public.medication_aliases a
    cross join query_value q
    where q.value <> ''
      and similarity(a.alias_normalized, q.value) >= coalesce(p_min_score, 0.30)
  ),
  ranked as (
    select
      reference_id,
      reference_type,
      matched_text,
      score,
      row_number() over (partition by reference_id, reference_type order by score desc, matched_text asc) as rn
    from direct_candidates
    where reference_id is not null
  )
  select reference_id, reference_type, matched_text, score
  from ranked
  where rn = 1
  order by score desc, matched_text asc
  limit greatest(1, least(coalesce(p_limit, 10), 50));
$$;

revoke all on function public.search_medication_catalog(text, integer, real) from public, anon;
grant execute on function public.search_medication_catalog(text, integer, real) to authenticated;

notify pgrst, 'reload schema';
