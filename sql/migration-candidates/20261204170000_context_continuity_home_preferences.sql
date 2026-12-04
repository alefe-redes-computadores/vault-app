-- LAB ONLY. Do not apply to production before integration approval and RLS verification.
-- Reuses settings, person ownership and the existing settings ledger CAS.
alter table public.settings add column if not exists home_context_preferences jsonb;
alter table public.settings drop constraint if exists settings_home_context_array;
alter table public.settings add constraint settings_home_context_array check (home_context_preferences is null or jsonb_typeof(home_context_preferences)='array');

create or replace function public.vault_settings_home_context_guard() returns trigger
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare
  prior jsonb := '[]'::jsonb;
  incoming jsonb;
  item jsonb;
  previous jsonb;
  result jsonb;
begin
  if tg_op='UPDATE' then prior:=coalesce(old.home_context_preferences,'[]'::jsonb); end if;
  if new.home_context_preferences is null or new.home_context_preferences is not distinct from prior then
    if tg_op='UPDATE' then new.home_context_preferences:=old.home_context_preferences; end if;
    return new;
  end if;
  incoming:=new.home_context_preferences;
  if jsonb_typeof(incoming)<>'array' or jsonb_array_length(incoming)>1000 then
    raise exception using errcode='22023',message='Invalid Home preferences';
  end if;
  if new.settings_ledger_cas is null then
    raise exception using errcode='55000',message='Home preferences require settings CAS';
  end if;
  if (select count(*) from jsonb_array_elements(incoming)) <>
     (select count(distinct value->>'person_id') from jsonb_array_elements(incoming)) then
    raise exception using errcode='22023',message='Duplicate or missing preference scope';
  end if;
  result:=prior;
  for item in select value from jsonb_array_elements(incoming) loop
    if jsonb_typeof(item) is distinct from 'object' or not (item ?& array['person_id','revision','mode','primary','secondary']) then
      raise exception using errcode='22023',message='Invalid Home preference';
    end if;
    if (item - array['person_id','revision','mode','primary','secondary']) <> '{}'::jsonb
       or exists(select 1 from jsonb_each(item) where jsonb_typeof(value)<>'string')
       or item->>'mode' not in ('auto','hybrid','fixed')
       or item->>'primary' not in ('routine','prescriptions','supply','symptoms','pressure','consultations')
       or item->>'secondary' not in ('routine','prescriptions','supply','symptoms','pressure','consultations')
       or item->>'primary'=item->>'secondary'
       or item->>'revision' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z[|][0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or item->>'person_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      raise exception using errcode='22023',message='Invalid Home preference fields';
    end if;
    -- Parsing also rejects impossible calendar dates.
    perform split_part(item->>'revision','|',1)::timestamptz;
    select value into previous from jsonb_array_elements(prior) where value->>'person_id'=item->>'person_id';
    if previous is not null and item=previous then continue; end if;
    if not exists(select 1 from public.persons p where p.id=(item->>'person_id')::uuid and p.user_id=new.user_id) then
      raise exception using errcode='42501',message='Home preference outside person scope';
    end if;
    if previous is not null and previous->>'revision'=item->>'revision' then
      raise exception using errcode='PT409',message='Conflicting Home preference revision';
    end if;
    if previous is not null and (previous->>'revision') collate "C" > (item->>'revision') collate "C" then continue; end if;
    select coalesce(jsonb_agg(value),'[]'::jsonb) into result from jsonb_array_elements(result) where value->>'person_id'<>item->>'person_id';
    result:=result||jsonb_build_array(item);
  end loop;
  select coalesce(jsonb_agg(value order by value->>'person_id'),'[]'::jsonb) into new.home_context_preferences from jsonb_array_elements(result);
  return new;
end $$;
-- Alphabetical order: this guard checks new preference data before the canonical
-- ledger guard validates the exact CAS proof and clears the transport field.
drop trigger if exists vault_settings_home_context_guard on public.settings;
create trigger vault_settings_home_context_guard before insert or update on public.settings
for each row execute function public.vault_settings_home_context_guard();
