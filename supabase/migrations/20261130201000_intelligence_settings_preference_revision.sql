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
  if new.default_person_revision is not null then
    perform split_part(new.default_person_revision,'|',1)::timestamptz;
  end if;
  if tg_op='UPDATE' then
  if old.default_person_revision is not null and
     (old.default_person_id is null or exists(select 1 from public.persons p where p.id=old.default_person_id and p.user_id=old.user_id)) and
     (new.default_person_revision is null or
      new.default_person_revision collate "C" <= old.default_person_revision collate "C") then
    new.default_person_id := old.default_person_id;
    new.default_person_revision := old.default_person_revision;
  end if;
  end if;
  if new.default_person_revision is not null and new.default_person_id is not null and not exists(select 1 from public.persons p where p.id=new.default_person_id and p.user_id=new.user_id) then
    raise exception 'Settings preference outside account scope';
  end if;
  if new.default_person_id is null then new.default_person_revision := null; end if;
  if tg_op='UPDATE' then
    -- Transport clock, not clinical evidence or preference chronology. Strict CAS token.
    new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  end if;
  return new;
end $$;
drop trigger if exists vault_settings_preference_revision_guard on public.settings;
create trigger vault_settings_preference_revision_guard before insert or update on public.settings
for each row execute function public.vault_settings_preference_revision_guard();
comment on column public.settings.default_person_revision is 'Logical ordering of explicit person selections: UTC-shaped clock plus UUID tie-break, not event time; NULL denotes unknown legacy chronology.';
