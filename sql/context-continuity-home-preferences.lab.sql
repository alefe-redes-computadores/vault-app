-- LAB DRAFT ONLY. Apply after Guardian integration and RLS verification.
alter table public.settings add column if not exists home_context_preferences jsonb;
alter table public.settings drop constraint if exists settings_home_context_array;
alter table public.settings add constraint settings_home_context_array check (home_context_preferences is null or jsonb_typeof(home_context_preferences)='array');
-- Existing account RLS and settings CAS remain mandatory. No new table.
