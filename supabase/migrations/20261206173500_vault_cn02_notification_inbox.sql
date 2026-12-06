-- CN02 additive; no backfill, no change to Brain ledger or reminder rules.
-- Existing settings CAS and RLS remain mandatory. No clinical state mutation.
begin;
alter table public.settings add column if not exists notification_inbox jsonb not null default '[]'::jsonb;
alter table public.settings add constraint settings_notification_inbox_array check(jsonb_typeof(notification_inbox)='array');
create function public.vault_cn02_inbox_guard() returns trigger
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare prior jsonb:='[]'::jsonb; item jsonb; previous jsonb; field text;
begin
 if tg_op='UPDATE' then prior:=old.notification_inbox; end if;
 if new.notification_inbox is not distinct from prior then return new; end if;
 if new.settings_ledger_cas is null then raise exception using errcode='55000',message='CN02 requires existing settings CAS'; end if;
 if jsonb_typeof(new.notification_inbox) is distinct from 'array' then raise exception using errcode='22023',message='CN02 invalid array'; end if;
 if exists(select 1 from jsonb_array_elements(new.notification_inbox) x group by x->>'id' having count(*)>1) then raise exception using errcode='22023',message='CN02 duplicate identity'; end if;
 for item in select value from jsonb_array_elements(new.notification_inbox) loop
  if jsonb_typeof(item) is distinct from 'object' or coalesce(item->>'id','') !~ '^cn02-[0-9a-f]{64}$' or item->>'user_id' is distinct from new.user_id::text then raise exception using errcode='42501',message='CN02 invalid identity'; end if;
  if not exists(select 1 from jsonb_array_elements(prior) p where p=item) and not exists(select 1 from public.persons p where p.user_id=new.user_id and p.id::text=item->>'person_id') then raise exception using errcode='42501',message='CN02 person outside scope'; end if;
 end loop;
 for previous in select value from jsonb_array_elements(prior) loop
  select value into item from jsonb_array_elements(new.notification_inbox) where value->>'id'=previous->>'id';
  if not found then raise exception using errcode='55000',message='CN02 historical communication cannot be silently removed'; end if;
  if (item - array['created_at','produced_at','accepted_at','delivered_at','viewed_at','read_at','dismissed_at','cancelled_at']) is distinct from (previous - array['created_at','produced_at','accepted_at','delivered_at','viewed_at','read_at','dismissed_at','cancelled_at']) then raise exception using errcode='55000',message='CN02 original communication immutable'; end if;
  foreach field in array array['created_at','produced_at','accepted_at','delivered_at','viewed_at','read_at','dismissed_at','cancelled_at'] loop
   if previous ? field and (not item ? field or (item->>field)::timestamptz > (previous->>field)::timestamptz) then raise exception using errcode='55000',message='CN02 existing evidence cannot be removed or advanced'; end if;
  end loop;
 end loop;
 return new;
end $$;
revoke execute on function public.vault_cn02_inbox_guard() from public;
-- PostgreSQL runs same-kind triggers alphabetically. This guard reads the transient
-- CAS proof before vault_settings_ledger_cas_guard validates and clears it.
create trigger vault_cn02_inbox_guard before insert or update on public.settings for each row execute function public.vault_cn02_inbox_guard();
commit;
