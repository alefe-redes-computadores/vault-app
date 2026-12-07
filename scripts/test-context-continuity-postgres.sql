\set ON_ERROR_STOP on
-- Disposable DB only; synthetic identities; never use a production URI.
create role authenticated nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth,public to authenticated;
create table public.persons(id uuid primary key,user_id uuid not null);
create table public.settings(id uuid primary key,user_id uuid not null,default_person_id uuid references public.persons(id) on delete set null,updated_at timestamptz,brain_v5_alert_ledger jsonb not null default '[]',health_intelligence_decisions jsonb not null default '[]');
alter table public.persons enable row level security;
alter table public.settings enable row level security;
grant select on public.persons to authenticated;
grant select,insert,update on public.settings to authenticated;
create policy persons_own on public.persons for select to authenticated using(user_id=auth.uid());
create policy settings_own on public.settings for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
insert into public.persons values
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001'),
('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001'),
('20000000-0000-4000-8000-000000000099','10000000-0000-4000-8000-000000000099');
insert into public.settings(id,user_id,updated_at) values
('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-11-01Z'),
('30000000-0000-4000-8000-000000000099','10000000-0000-4000-8000-000000000099','2026-11-01Z');
\i supabase/migrations/20261130201000_intelligence_settings_preference_revision.sql
\i supabase/migrations/20261130213000_intelligence_settings_ledger_cas_guard.sql
\i supabase/migrations/20261201153000_intelligence_settings_ledger_cas_http_conflict.sql
\i sql/context-continuity-home-preferences.lab.sql
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$
declare
  sid constant uuid:='30000000-0000-4000-8000-000000000001';
  a constant text:='20000000-0000-4000-8000-000000000001';
  b constant text:='20000000-0000-4000-8000-000000000002';
  foreign_id constant text:='20000000-0000-4000-8000-000000000099';
  r1 constant text:='2026-12-04T12:00:00.000Z|aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  r2 constant text:='2026-12-04T12:00:01.000Z|bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  first jsonb:=jsonb_build_object('person_id',a,'revision',r1,'mode','fixed','primary','supply','secondary','routine');
  second jsonb:=jsonb_build_object('person_id',b,'revision',r1,'mode','auto','primary','symptoms','secondary','pressure');
  latest jsonb:=first||jsonb_build_object('revision',r2,'primary','pressure');
  oldclock text;
  currentrow public.settings%rowtype;
begin
  select * into currentrow from public.settings where id=sid;
  oldclock:=currentrow.updated_at::text;
  update public.settings set home_context_preferences=jsonb_build_array(first,second), settings_ledger_cas=oldclock where id=sid;
  select * into currentrow from public.settings where id=sid;
  if currentrow.home_context_preferences<>jsonb_build_array(first,second) or currentrow.settings_ledger_cas is not null then raise exception 'initial write or CAS transient failure'; end if;
  begin
    update public.settings set home_context_preferences=jsonb_build_array(latest), settings_ledger_cas=oldclock where id=sid;
    raise exception 'stale proof accepted';
  exception when sqlstate 'PT409' then null; end;
  update public.settings set home_context_preferences=jsonb_build_array(latest),settings_ledger_cas=currentrow.updated_at::text where id=sid;
  select * into currentrow from public.settings where id=sid;
  if currentrow.home_context_preferences<>jsonb_build_array(latest,second) then raise exception 'different person lost'; end if;
  update public.settings set home_context_preferences=jsonb_build_array(first),settings_ledger_cas=currentrow.updated_at::text where id=sid;
  select * into currentrow from public.settings where id=sid;
  if currentrow.home_context_preferences<>jsonb_build_array(latest,second) then raise exception 'old revision won'; end if;
  begin
    update public.settings set home_context_preferences=jsonb_build_array(latest||jsonb_build_object('primary','consultations')),settings_ledger_cas=currentrow.updated_at::text where id=sid;
    raise exception 'equal revision conflict accepted';
  exception when sqlstate 'PT409' then null; end;
  begin
    update public.settings set home_context_preferences=jsonb_build_array(first||jsonb_build_object('person_id',foreign_id)),settings_ledger_cas=currentrow.updated_at::text where id=sid;
    raise exception 'foreign preference accepted';
  exception when insufficient_privilege then null; end;
  begin
    update public.settings set home_context_preferences=jsonb_build_array(latest,latest),settings_ledger_cas=currentrow.updated_at::text where id=sid;
    raise exception 'duplicate preference accepted';
  exception when invalid_parameter_value then null; end;
  begin
    update public.settings set home_context_preferences=jsonb_build_array(latest||jsonb_build_object('diagnosis','not allowed')),settings_ledger_cas=currentrow.updated_at::text where id=sid;
    raise exception 'extra clinical field accepted';
  exception when invalid_parameter_value then null; end;
  update public.settings set home_context_preferences=null,settings_ledger_cas=currentrow.updated_at::text where id=sid;
  select * into currentrow from public.settings where id=sid;
  if currentrow.home_context_preferences<>jsonb_build_array(latest,second) then raise exception 'missing field erased choices'; end if;
  if exists(select 1 from public.settings where user_id<>auth.uid()) then raise exception 'RLS leaked another account'; end if;
  raise notice 'CONTEXT_POSTGRES_PASS: scoped CAS, stale proof, independent revisions, missing field, conflict, foreign person, duplicate, private shape and account RLS';
end $$;
rollback;

-- Replay the actual prior policy migration, then the additive candidate.
create role anon nologin;
create table auth.users(id uuid primary key);
insert into auth.users values ('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000099');
\i supabase/migrations/20261117221000_vault_notification_policies_p2.sql
\i sql/context-continuity-prescription-policies.lab.sql
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
insert into public.notification_policies_p2(id,user_id,person_id,event_kind,event_id,offsets) values
('40000000-0000-4000-8000-000000000001',auth.uid(),'20000000-0000-4000-8000-000000000001','consulta','legacy',array[1440]),
('40000000-0000-4000-8000-000000000002',auth.uid(),'20000000-0000-4000-8000-000000000002','receita','synthetic-document',array[21600,10080,0]);
do $$begin
 if (select count(*) from public.notification_policies_p2)<>2 then raise exception 'existing and new event policies incompatible';end if;
 begin
 insert into public.notification_policies_p2(id,user_id,person_id,event_kind,event_id,offsets) values ('40000000-0000-4000-8000-000000000003',auth.uid(),'20000000-0000-4000-8000-000000000099','receita','foreign',array[0]);
 raise exception 'foreign write accepted';
 exception when insufficient_privilege then null;end;
 begin
 update public.notification_policies_p2 set offsets=array[2] where event_kind='receita';
 raise exception 'unsupported offset accepted';
 exception when check_violation then null;end;
 raise notice 'CONTEXT_RX_POLICY_POSTGRES_PASS: legacy + new policy, foreign person, offset constraints';
end$$;
rollback;
