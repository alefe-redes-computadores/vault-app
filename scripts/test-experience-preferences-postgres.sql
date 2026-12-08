\set ON_ERROR_STOP on
-- Disposable PostgreSQL only, existing CAS and RLS fixtures first.
\i scripts/test-context-continuity-postgres.sql
\i sql/experience-preferences-r07.lab.sql
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$
declare
  sid constant uuid:='30000000-0000-4000-8000-000000000001';
  r1 constant text:='2026-12-08T12:00:00.000Z|aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  r2 constant text:='2026-12-08T12:00:01.000Z|bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  home jsonb:=jsonb_build_object('key','home_mode','value','essential','revision',r1);
  density jsonb:=jsonb_build_object('key','medication_density','value','comfortable','revision',r1);
  newer jsonb:=home||jsonb_build_object('value','complete','revision',r2);
  currentrow public.settings%rowtype;
  oldclock text;
begin
  select * into currentrow from public.settings where id=sid;
  oldclock:=currentrow.updated_at::text;
  update public.settings set experience_preferences=jsonb_build_array(home,density),settings_ledger_cas=oldclock where id=sid;
  select * into currentrow from public.settings where id=sid;
  if currentrow.experience_preferences is distinct from jsonb_build_array(home,density) or currentrow.settings_ledger_cas is not null then raise exception 'initial preference write failed'; end if;
  begin
    update public.settings set experience_preferences=jsonb_build_array(newer),settings_ledger_cas=oldclock where id=sid;
    raise exception 'stale CAS accepted';
  exception when sqlstate 'PT409' then null; end;
  update public.settings set experience_preferences=jsonb_build_array(newer),settings_ledger_cas=currentrow.updated_at::text where id=sid;
  select * into currentrow from public.settings where id=sid;
  if currentrow.experience_preferences is distinct from jsonb_build_array(newer,density) then raise exception 'independent preference lost'; end if;
  update public.settings set experience_preferences=jsonb_build_array(home),settings_ledger_cas=currentrow.updated_at::text where id=sid;
  select * into currentrow from public.settings where id=sid;
  if currentrow.experience_preferences is distinct from jsonb_build_array(newer,density) then raise exception 'stale revision won'; end if;
  begin
    update public.settings set experience_preferences=jsonb_build_array(newer||jsonb_build_object('value','essential')),settings_ledger_cas=currentrow.updated_at::text where id=sid;
    raise exception 'conflicting revision accepted';
  exception when sqlstate 'PT409' then null; end;
  begin
    update public.settings set experience_preferences=jsonb_build_array(home||jsonb_build_object('private','forbidden')),settings_ledger_cas=currentrow.updated_at::text where id=sid;
    raise exception 'unexpected field accepted';
  exception when invalid_parameter_value then null; end;
  begin
    update public.settings set experience_preferences=jsonb_build_array(home,home),settings_ledger_cas=currentrow.updated_at::text where id=sid;
    raise exception 'duplicate preference accepted';
  exception when invalid_parameter_value then null; end;
  update public.settings set experience_preferences=null,settings_ledger_cas=currentrow.updated_at::text where id=sid;
  select * into currentrow from public.settings where id=sid;
  if currentrow.experience_preferences is distinct from jsonb_build_array(newer,density) then raise exception 'missing field erased preferences'; end if;
  if exists(select 1 from public.settings where user_id<>auth.uid()) then raise exception 'account RLS leaked'; end if;
  update public.settings set experience_preferences=jsonb_build_array(home),settings_ledger_cas='insert' where user_id<>auth.uid();
  if found then raise exception 'foreign preference written'; end if;
  raise notice 'EXPERIENCE_PREFERENCES_POSTGRES_PASS';
end $$;
rollback;
