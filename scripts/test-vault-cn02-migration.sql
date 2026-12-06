\set ON_ERROR_STOP on
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create role authenticated;
create table public.persons(id uuid primary key,user_id uuid not null);
create table public.settings(id uuid primary key,user_id uuid not null,default_person_id uuid,updated_at timestamptz,health_intelligence_decisions jsonb not null default '[]',brain_v5_alert_ledger jsonb not null default '[]');
\i supabase/migrations/20261130213000_intelligence_settings_ledger_cas_guard.sql
\i supabase/migrations/20261201153000_intelligence_settings_ledger_cas_http_conflict.sql
\i supabase/migrations/20261206173500_vault_cn02_notification_inbox.sql
insert into public.persons values ('30000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001'),('30000000-0000-4000-8000-000000000004','30000000-0000-4000-8000-000000000003');
alter table public.persons enable row level security;
alter table public.settings enable row level security;
create policy person_scope on public.persons using(user_id=auth.uid());
create policy settings_scope on public.settings using(user_id=auth.uid()) with check(user_id=auth.uid());
grant usage on schema auth to authenticated;
grant select on public.persons to authenticated;
grant select,insert,update,delete on public.settings to authenticated;
set role authenticated;
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000001',false);
insert into public.settings(id,user_id,updated_at,settings_ledger_cas) values ('30000000-0000-4000-8000-000000000005',auth.uid(),'2026-12-06T10:00:00Z','insert');
do $$
declare row_id uuid:='30000000-0000-4000-8000-000000000005'; item jsonb; before_rows jsonb;
begin
 item:=jsonb_build_object('id','cn02-'||repeat('a',64),'user_id',auth.uid()::text,'person_id','30000000-0000-4000-8000-000000000002','category','exames','title','QA','body','Original QA','destination',jsonb_build_object('kind','exam_session','id','session','parentId','order'),'created_at','2026-12-06T10:00:00.000Z','scheduled_for','2026-12-06T11:00:00.000Z','accepted_at','2026-12-06T10:00:00.000Z');
 update public.settings set notification_inbox=jsonb_build_array(item),settings_ledger_cas='2026-12-06T10:00:00Z',updated_at='2026-12-06T10:01:00Z' where id=row_id;
 if (select settings_ledger_cas is not null from public.settings where id=row_id) then raise exception 'proof persisted'; end if;
 begin update public.settings set notification_inbox=jsonb_build_array(item||'{"read_at":"2026-12-06T11:01:00.000Z"}'),settings_ledger_cas='2026-12-06T10:00:00Z' where id=row_id; raise exception 'stale ACK'; exception when sqlstate 'PT409' then null; end;
 item:=item||'{"read_at":"2026-12-06T11:01:00.000Z"}';
 update public.settings set notification_inbox=jsonb_build_array(item),settings_ledger_cas='2026-12-06T10:01:00Z',updated_at='2026-12-06T10:02:00Z' where id=row_id;
 select notification_inbox into before_rows from public.settings where id=row_id;
 begin update public.settings set notification_inbox='[]',settings_ledger_cas='2026-12-06T10:02:00Z' where id=row_id; raise exception 'removal ACK'; exception when sqlstate '55000' then null; end;
 begin update public.settings set notification_inbox=jsonb_build_array(item||'{"title":"Rewrite"}'),settings_ledger_cas='2026-12-06T10:02:00Z' where id=row_id; raise exception 'rewrite ACK'; exception when sqlstate '55000' then null; end;
 begin update public.settings set notification_inbox=jsonb_build_array(item||'{"read_at":null}'),settings_ledger_cas='2026-12-06T10:02:00Z' where id=row_id; raise exception 'null ACK'; exception when sqlstate '22023' then null; end;
 begin update public.settings set notification_inbox=jsonb_build_array(item,item||jsonb_build_object('id','cn02-'||repeat('b',64),'person_id','30000000-0000-4000-8000-000000000004')),settings_ledger_cas='2026-12-06T10:02:00Z' where id=row_id; raise exception 'foreign ACK'; exception when sqlstate '42501' then null; end;
 update public.settings set settings_ledger_cas='2026-12-06T10:02:00Z',updated_at='2026-12-06T10:03:00Z' where id=row_id;
 if (select notification_inbox from public.settings where id=row_id) is distinct from before_rows then raise exception 'legacy patch erased history'; end if;
end $$;
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000003',false);
do $$ begin if exists(select 1 from public.settings) then raise exception 'RLS leakage'; end if; end $$;
reset role;
select 'CN02_POSTGRES_PASS' as result;
