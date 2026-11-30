-- Intelligence 360: independent version for the existing account preference.
-- Prepared only. No backfill: legacy updated_at is not an explicit selection time.
alter table public.settings add column if not exists default_person_revision text;
alter table public.settings add constraint settings_default_person_revision_format check (
  default_person_revision is null or
  default_person_revision ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z[|][0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
) not valid;
alter table public.settings validate constraint settings_default_person_revision_format;
create or replace function public.vault_settings_preference_revision_guard() returns trigger
language plpgsql set search_path=pg_catalog,public as $$
begin
  if old.default_person_revision is not null and
     (new.default_person_revision is null or
      new.default_person_revision collate "C" <= old.default_person_revision collate "C") then
    new.default_person_id := old.default_person_id;
    new.default_person_revision := old.default_person_revision;
  end if;
  return new;
end $$;
drop trigger if exists vault_settings_preference_revision_guard on public.settings;
create trigger vault_settings_preference_revision_guard before update on public.settings
for each row execute function public.vault_settings_preference_revision_guard();
comment on column public.settings.default_person_revision is 'Version of explicit person selection: UTC timestamp plus UUID tie-break; NULL denotes unknown legacy preference chronology.';
