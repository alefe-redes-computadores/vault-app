-- ============================================================================
-- hml_m07_preventive_full_parity.sql
-- Target: Supabase HML ONLY (hnjcjleecmczclhfbccr / vault-edge-lab)
-- Preventive full frontend .from(...) table parity closure (77/77 tables):
--   1. public.brain_active_probes (owner CRUD RLS)
--   2. public.brain_active_probe_responses (owner CRUD RLS + M153 P2 link check)
--   3. public.medication_commercial_identities (read-only authenticated)
--   4. public.medication_product_identity_memberships (read-only authenticated)
--   5. public.medication_product_substances (read-only authenticated)
--   6. public.medication_regulatory_rule_exceptions (read-only authenticated)
--   7. public.medication_use_evidence (read-only authenticated, verified only)
--   8. Add regulatory model code columns to medication_regulatory_rules/exceptions
-- Strictly additive & idempotent. Zero data deleted, zero RLS weakened.
-- ============================================================================

create extension if not exists pg_trgm;

-- 1. Brain Active Probing tables (align with 20261114130000 + M153 P2 hardened RLS)
create table if not exists public.brain_active_probes (
  id text primary key,
  schema_version integer not null default 1,
  user_id uuid not null references auth.users(id) on delete cascade,
  person_id uuid not null references public.persons(id) on delete restrict,
  medication_id uuid null references public.medicamentos(id) on delete set null,
  acquisition_id uuid null references public.renovacoes(id) on delete set null,
  event_date date not null,
  trigger_id text not null,
  trigger_type text not null,
  question_key text not null,
  question_version integer not null default 1,
  due_at timestamptz not null,
  expires_at timestamptz not null,
  status text not null,
  idempotency_key text not null unique,
  consent_version integer not null default 1,
  snoozed_until timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint brain_active_probe_status check (status in ('scheduled','eligible','shown','answered','dismissed','snoozed','expired','cancelled')),
  constraint brain_active_probe_trigger check (trigger_type in ('manufacturer_lot_started','confirmed_sos_use','temporary_course_ended','axis_shift_eligible'))
);

create table if not exists public.brain_active_probe_responses (
  id text primary key,
  probe_id text not null unique references public.brain_active_probes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  person_id uuid not null references public.persons(id) on delete restrict,
  option_key text not null,
  note text null check (char_length(note) <= 500),
  answered_at timestamptz not null,
  source text not null default 'user' check (source = 'user'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists brain_active_probes_owner_due_idx on public.brain_active_probes (user_id, person_id, status, due_at);
create index if not exists brain_active_probe_responses_owner_idx on public.brain_active_probe_responses (user_id, person_id, answered_at desc);

alter table public.brain_active_probes enable row level security;
alter table public.brain_active_probe_responses enable row level security;

revoke all on public.brain_active_probes, public.brain_active_probe_responses from public, anon, authenticated;
grant select, insert, update, delete on public.brain_active_probes, public.brain_active_probe_responses to authenticated;

drop policy if exists "brain_active_probes_owner" on public.brain_active_probes;
create policy "brain_active_probes_owner" on public.brain_active_probes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.persons p
      where p.id = brain_active_probes.person_id and p.user_id = (select auth.uid())
    )
  );

drop policy if exists "brain_active_probe_responses_owner" on public.brain_active_probe_responses;
create policy "brain_active_probe_responses_owner" on public.brain_active_probe_responses
  for all to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.persons p
      where p.id = brain_active_probe_responses.person_id and p.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.brain_active_probes q
      where q.id = brain_active_probe_responses.probe_id
        and q.user_id = (select auth.uid())
        and q.person_id = brain_active_probe_responses.person_id
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.persons p
      where p.id = brain_active_probe_responses.person_id and p.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.brain_active_probes q
      where q.id = brain_active_probe_responses.probe_id
        and q.user_id = (select auth.uid())
        and q.person_id = brain_active_probe_responses.person_id
    )
  );

-- 2. Medication commercial identities & memberships (read-only authenticated)
create table if not exists public.medication_commercial_identities (
  id uuid primary key default gen_random_uuid(),
  canonical_name text not null,
  canonical_name_normalized text not null,
  current_product_id uuid null references public.medication_products(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint medication_commercial_identities_name_check check (length(trim(canonical_name)) > 0),
  constraint medication_commercial_identities_name_normalized_check check (length(trim(canonical_name_normalized)) > 0),
  constraint medication_commercial_identities_name_unique unique (canonical_name_normalized)
);
create index if not exists medication_commercial_identities_current_product_idx on public.medication_commercial_identities (current_product_id);
create index if not exists medication_commercial_identities_name_trgm_idx on public.medication_commercial_identities using gin (canonical_name_normalized gin_trgm_ops);

create table if not exists public.medication_product_identity_memberships (
  identity_id uuid not null references public.medication_commercial_identities(id) on delete cascade,
  product_id uuid not null references public.medication_products(id) on delete cascade,
  relationship_type text not null,
  confidence text not null default 'high',
  evidence text null,
  created_at timestamptz not null default now(),
  primary key (identity_id, product_id),
  constraint medication_product_identity_memberships_relationship_check check (relationship_type in ('current','historical')),
  constraint medication_product_identity_memberships_confidence_check check (confidence in ('high','medium'))
);
create unique index if not exists medication_product_identity_memberships_product_unique_idx on public.medication_product_identity_memberships (product_id);
create index if not exists medication_product_identity_memberships_identity_idx on public.medication_product_identity_memberships (identity_id);

-- 3. Medication product-substance N:N table (read-only authenticated)
create table if not exists public.medication_product_substances (
  product_id uuid not null references public.medication_products(id) on delete cascade,
  substance_id uuid not null references public.medication_substances(id) on delete cascade,
  source_version_id uuid null references public.medication_catalog_versions(id) on delete set null,
  external_substance_id text null,
  position integer null,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (product_id, substance_id),
  constraint medication_product_substances_position_check check (position is null or position > 0)
);
create index if not exists medication_product_substances_product_idx on public.medication_product_substances (product_id);
create index if not exists medication_product_substances_substance_idx on public.medication_product_substances (substance_id);

-- 4. Medication regulatory rule exceptions (read-only authenticated)
create table if not exists public.medication_regulatory_rule_exceptions (
  id uuid primary key default gen_random_uuid(),
  regulatory_rule_id uuid not null references public.medication_regulatory_rules(id) on delete cascade,
  label text not null,
  condition_schema_version integer not null default 1,
  conditions jsonb not null,
  override_prescription_model text null,
  override_prescription_model_code text null,
  override_vault_prescription_type text null,
  source_version_id uuid not null references public.medication_catalog_versions(id) on delete restrict,
  effective_from date null,
  effective_until date null,
  verified_at timestamptz not null default now(),
  notes text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint medication_regulatory_rule_exceptions_label_check check (length(trim(label)) > 0),
  constraint medication_regulatory_rule_exceptions_schema_version_check check (condition_schema_version >= 1),
  constraint medication_regulatory_rule_exceptions_conditions_array_check check (jsonb_typeof(conditions) = 'array'),
  constraint medication_regulatory_rule_exceptions_conditions_not_empty_check check (jsonb_array_length(conditions) > 0)
);
create index if not exists medication_regulatory_rule_exceptions_rule_idx on public.medication_regulatory_rule_exceptions (regulatory_rule_id);

-- Align regulatory model code column on medication_regulatory_rules
alter table public.medication_regulatory_rules
  add column if not exists prescription_model_code text;

-- 5. Medication use evidence (restricted read-only: authenticated + verified only)
create table if not exists public.medication_use_evidence (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.medication_products(id) on delete cascade,
  presentation_id uuid null references public.medication_presentations(id) on delete set null,
  fact_kind text not null,
  statement text not null,
  qualification text null,
  source_url text null,
  source_section text null,
  source_document_sha256 text null,
  source_version text null,
  reviewed_at timestamptz null,
  source_published_at timestamptz null,
  effective_from date null,
  effective_until date null,
  review_status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint medication_use_evidence_review_status_ck check (review_status in ('pending','verified','rejected','superseded'))
);
create index if not exists medication_use_evidence_product_idx on public.medication_use_evidence (product_id, review_status);

-- RLS & strict read-only grants for all 5 new catalog/evidence tables
alter table public.medication_commercial_identities enable row level security;
alter table public.medication_product_identity_memberships enable row level security;
alter table public.medication_product_substances enable row level security;
alter table public.medication_regulatory_rule_exceptions enable row level security;
alter table public.medication_use_evidence enable row level security;

revoke all on
  public.medication_commercial_identities,
  public.medication_product_identity_memberships,
  public.medication_product_substances,
  public.medication_regulatory_rule_exceptions,
  public.medication_use_evidence
from public, anon, authenticated;

grant select on
  public.medication_commercial_identities,
  public.medication_product_identity_memberships,
  public.medication_product_substances,
  public.medication_regulatory_rule_exceptions,
  public.medication_use_evidence
to authenticated;

drop policy if exists medication_commercial_identities_read on public.medication_commercial_identities;
create policy medication_commercial_identities_read on public.medication_commercial_identities for select to authenticated using (true);

drop policy if exists medication_product_identity_memberships_read on public.medication_product_identity_memberships;
create policy medication_product_identity_memberships_read on public.medication_product_identity_memberships for select to authenticated using (true);

drop policy if exists medication_product_substances_read on public.medication_product_substances;
create policy medication_product_substances_read on public.medication_product_substances for select to authenticated using (true);

drop policy if exists medication_regulatory_rule_exceptions_read on public.medication_regulatory_rule_exceptions;
create policy medication_regulatory_rule_exceptions_read on public.medication_regulatory_rule_exceptions for select to authenticated using (true);

drop policy if exists medication_use_evidence_verified_select on public.medication_use_evidence;
create policy medication_use_evidence_verified_select on public.medication_use_evidence for select to authenticated using (review_status = 'verified');

notify pgrst, 'reload schema';
