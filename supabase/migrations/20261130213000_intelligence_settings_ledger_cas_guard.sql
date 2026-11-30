-- Prepared for Guardian approval only; additive to R19. No data backfill, no new ledger.
-- The ephemeral proof is not authentication; RLS continues to authorize account access.
-- Legacy direct authenticated writers must not receive ACKs, even when an old V4
-- client omitted its queued decision from the HTTP payload. Existing FK cascades
-- remain allowed; changes to ledgers always require a CAS proof.
begin;
alter table public.settings add column settings_ledger_cas text;
create function public.vault_settings_ledger_cas_guard() returns trigger
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare
  prior_v4 jsonb := '[]'::jsonb;
  prior_v5 jsonb := '[]'::jsonb;
  changed boolean;
  item jsonb;
begin
  if tg_op='DELETE' then
    -- Preserve ordinary account deletion through existing FK cascades; reject
    -- direct authenticated Settings deletion (including obsolete alias cleanup).
    if auth.uid() is not null and pg_trigger_depth()=1 then
      raise exception using errcode='55000',message='VAULT_SETTINGS_LEDGER_GUARD: direct settings deletion refused';
    end if;
    return old;
  end if;
  if tg_op='UPDATE' then
    if new.user_id is distinct from old.user_id or new.id is distinct from old.id then
      raise exception using errcode='42501',message='VAULT_SETTINGS_LEDGER_GUARD: immutable identity';
    end if;
    prior_v4:=old.health_intelligence_decisions;
    prior_v5:=old.brain_v5_alert_ledger;
  end if;
  if new.default_person_id is not null and
     (tg_op='INSERT' or new.default_person_id is distinct from old.default_person_id) and
     not exists(select 1 from public.persons p where p.id=new.default_person_id and p.user_id=new.user_id) then
    raise exception using errcode='42501',message='VAULT_SETTINGS_LEDGER_GUARD: preference outside account/person scope';
  end if;
  changed:=new.health_intelligence_decisions is distinct from prior_v4 or new.brain_v5_alert_ledger is distinct from prior_v5;
  if changed or new.settings_ledger_cas is not null or (auth.uid() is not null and pg_trigger_depth()=1) then
    if new.settings_ledger_cas is null then
      raise exception using errcode='55000',message='VAULT_SETTINGS_LEDGER_GUARD: obsolete writer; ledger not acknowledged';
    end if;
    if tg_op='INSERT' then
      if new.settings_ledger_cas<>'insert' then
        raise exception using errcode='40001',message='VAULT_SETTINGS_LEDGER_GUARD: stale insert proof';
      end if;
    elsif (case when new.settings_ledger_cas='null' then old.updated_at is null
                 when new.settings_ledger_cas='insert' then false
                 else new.settings_ledger_cas::timestamptz is not distinct from old.updated_at end) is not true then
      raise exception using errcode='40001',message='VAULT_SETTINGS_LEDGER_GUARD: stale CAS proof';
    end if;
    if jsonb_typeof(new.health_intelligence_decisions) is distinct from 'array' or jsonb_typeof(new.brain_v5_alert_ledger) is distinct from 'array' then
      raise exception using errcode='22023',message='VAULT_SETTINGS_LEDGER_GUARD: invalid ledger';
    end if;
    -- Previously stored historical entries (including deleted persons) survive.
    -- Only a new or modified entry requires an existing owned person.
    for item in select incoming.value from jsonb_array_elements(new.health_intelligence_decisions) incoming where not exists(select 1 from jsonb_array_elements(prior_v4) old_item where old_item.value = incoming.value)
                union all select incoming.value from jsonb_array_elements(new.brain_v5_alert_ledger) incoming where not exists(select 1 from jsonb_array_elements(prior_v5) old_item where old_item.value = incoming.value)
    loop
      if jsonb_typeof(item)<>'object' or not exists(select 1 from public.persons p where p.id::text=item->>'person_id' and p.user_id=new.user_id) then
        raise exception using errcode='42501',message='VAULT_SETTINGS_LEDGER_GUARD: entry outside account/person scope';
      end if;
    end loop;
  end if;
  new.settings_ledger_cas:=null;
  return new;
end $$;
revoke execute on function public.vault_settings_ledger_cas_guard() from public;
create trigger vault_settings_ledger_cas_guard before insert or update or delete on public.settings
for each row execute function public.vault_settings_ledger_cas_guard();
alter table public.settings add constraint settings_ledger_cas_transient check(settings_ledger_cas is null);
comment on column public.settings.settings_ledger_cas is 'Transient transport CAS proof; reset by trigger before storage. Not a ledger, timestamp of choice, or authentication token.';
commit;
