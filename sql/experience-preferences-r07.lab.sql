-- LAB candidate. Additive settings field; never apply before isolated SQL, RLS, ACK and app gates.
-- Account ownership comes from the existing settings policies. No clinical tables touched.
-- Safe rollback is to stop new writers while retaining the nullable data column.
alter table public.settings add column if not exists experience_preferences jsonb;
alter table public.settings add constraint settings_experience_preferences_shape
  check (experience_preferences is null or jsonb_typeof(experience_preferences)='array');
create function public.vault_settings_experience_preferences_guard() returns trigger
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare
  prior jsonb := '[]'::jsonb;
  incoming jsonb;
  item jsonb;
  previous jsonb;
  result jsonb;
  stamp text;
begin
  if tg_op='UPDATE' then prior:=coalesce(old.experience_preferences,'[]'::jsonb); end if;
  if new.experience_preferences is null or new.experience_preferences is not distinct from prior then
    if tg_op='UPDATE' then new.experience_preferences:=old.experience_preferences; end if;
    return new;
  end if;
  incoming:=new.experience_preferences;
  if jsonb_typeof(incoming)<>'array' or jsonb_array_length(incoming)>3 then
    raise exception using errcode='22023',message='Invalid experience preferences';
  end if;
  if new.settings_ledger_cas is null then
    raise exception using errcode='55000',message='Experience preferences require settings CAS';
  end if;
  if (select count(*) from jsonb_array_elements(incoming))<>(select count(distinct value->>'key') from jsonb_array_elements(incoming)) then
    raise exception using errcode='22023',message='Duplicate or missing experience preference';
  end if;
  result:=prior;
  for item in select value from jsonb_array_elements(incoming) loop
    if jsonb_typeof(item) is distinct from 'object' or not (item ?& array['key','value','revision'])
       or item-array['key','value','revision']<>'{}'::jsonb
       or exists(select 1 from jsonb_each(item) where jsonb_typeof(value)<>'string')
       or not ((item->>'key'='home_mode' and item->>'value' in ('complete','essential'))
            or (item->>'key'='medication_density' and item->>'value' in ('compact','comfortable'))
            or (item->>'key'='medication_layout' and item->>'value' in ('list','groups')))
       or item->>'revision' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z[|][0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception using errcode='22023',message='Invalid experience preference fields';
    end if;
    stamp:=split_part(item->>'revision','|',1);
    if to_char(stamp::timestamptz at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')<>stamp then
      raise exception using errcode='22023',message='Invalid experience preference revision';
    end if;
    select value into previous from jsonb_array_elements(prior) where value->>'key'=item->>'key';
    if previous is not null and previous=item then continue; end if;
    if previous is not null and previous->>'revision'=item->>'revision' then
      raise exception using errcode='PT409',message='Conflicting experience preference revision';
    end if;
    if previous is not null and (previous->>'revision') collate "C" > (item->>'revision') collate "C" then continue; end if;
    select coalesce(jsonb_agg(value),'[]'::jsonb) into result from jsonb_array_elements(result) where value->>'key'<>item->>'key';
    result:=result||jsonb_build_array(item);
  end loop;
  select coalesce(jsonb_agg(value order by value->>'key'),'[]'::jsonb) into new.experience_preferences from jsonb_array_elements(result);
  return new;
end $$;
revoke execute on function public.vault_settings_experience_preferences_guard() from public;
-- Alphabetical order: validate choice revisions before the existing ledger CAS clears its proof.
create trigger vault_settings_experience_preferences_guard before insert or update on public.settings
for each row execute function public.vault_settings_experience_preferences_guard();
