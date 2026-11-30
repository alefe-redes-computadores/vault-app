-- Disposable only: modeled base table from versioned settings contracts, not a production snapshot.
\set ON_ERROR_STOP on
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('vault_lab.uid',true),'')::uuid$$;
create role vault_preint_authenticated nologin;
create role vault_preint_anon nologin;
create table auth.users(id uuid primary key);
create table public.persons(id uuid primary key,user_id uuid not null references auth.users(id) on delete cascade);
create table public.settings(id uuid primary key,user_id uuid not null unique references auth.users(id) on delete cascade,default_person_id uuid references public.persons(id) on delete set null,updated_at timestamptz default now());
\i supabase/migrations/20260905_add_health_intelligence_decisions_to_settings.sql
\i supabase/migrations/20261005_brain_v5_alert_ledger.sql
create function public.update_updated_at_column() returns trigger language plpgsql set search_path='' as $$begin new.updated_at=pg_catalog.now();return new;end$$;
create trigger settings_updated_at before update on public.settings for each row execute function public.update_updated_at_column();
alter table public.persons enable row level security;
alter table public.settings enable row level security;
grant usage on schema public,auth to vault_preint_authenticated,vault_preint_anon;
grant select on public.persons to vault_preint_authenticated;
grant select,insert,update,delete on public.settings to vault_preint_authenticated;
create policy person_owner_read on public.persons for select to vault_preint_authenticated using(user_id=auth.uid());
create policy settings_owner_read on public.settings for select to vault_preint_authenticated using(user_id=auth.uid());
create policy settings_owner_insert on public.settings for insert to vault_preint_authenticated with check(user_id=auth.uid());
create policy settings_owner_update on public.settings for update to vault_preint_authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy settings_owner_delete on public.settings for delete to vault_preint_authenticated using(user_id=auth.uid());
insert into auth.users values ('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000099'),('10000000-0000-4000-8000-000000000003');
insert into public.persons values
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001'),
('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001'),
('20000000-0000-4000-8000-000000000099','10000000-0000-4000-8000-000000000099');
insert into public.settings(id,user_id,default_person_id,updated_at,brain_v5_alert_ledger,health_intelligence_decisions) values
('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','2026-11-01Z','[{"key":"v5","person_id":"20000000-0000-4000-8000-000000000001"}]','[{"key":"v4","person_id":"20000000-0000-4000-8000-000000000001"}]'),
('30000000-0000-4000-8000-000000000099','10000000-0000-4000-8000-000000000099','20000000-0000-4000-8000-000000000099','2026-11-01Z','[]','[]');
\i supabase/migrations/20261130201000_intelligence_settings_preference_revision.sql
\i supabase/migrations/20261130213000_intelligence_settings_ledger_cas_guard.sql
begin;
set local role vault_preint_authenticated;
select set_config('vault_lab.uid','10000000-0000-4000-8000-000000000001',true);
do $$
declare
 sid constant uuid:='30000000-0000-4000-8000-000000000001';
 a constant uuid:='20000000-0000-4000-8000-000000000001';
 b constant uuid:='20000000-0000-4000-8000-000000000002';
 f constant uuid:='20000000-0000-4000-8000-000000000099';
 r1 constant text:='2026-11-30T12:00:00.000Z|aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 r2 constant text:='2026-11-30T12:00:00.000Z|bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 base_v4 jsonb; base_v5 jsonb; next_v4 jsonb; next_v5 jsonb;
 clock_a timestamptz; clock_b timestamptz; clock_c timestamptz; v public.settings%rowtype;n integer;
begin
 select * into strict v from public.settings where id=sid;
 base_v4:=v.health_intelligence_decisions;base_v5:=v.brain_v5_alert_ledger;
 if v.settings_ledger_cas is not null or v.default_person_revision is not null or jsonb_array_length(base_v4)<>1 or jsonb_array_length(base_v5)<>1 then raise exception 'legacy data changed';end if;
 -- A legacy V4-only client may send only updated_at. No false ACK for that request.
 begin update public.settings set updated_at=now() where id=sid;raise exception 'legacy empty V4 transport accepted';exception when sqlstate '55000' then null;end;
 begin update public.settings set default_person_id=b where id=sid;raise exception 'legacy preference writer accepted';exception when sqlstate '55000' then null;end;
 update public.settings set default_person_id=b,settings_ledger_cas=v.updated_at::text where id=sid returning updated_at into clock_a;
 update public.settings set default_person_id=a,default_person_revision=r1,settings_ledger_cas=clock_a::text where id=sid returning updated_at into clock_a;
 next_v4:=base_v4||jsonb_build_array(jsonb_build_object('key','offline-v4','person_id',b));
 next_v5:=base_v5||jsonb_build_array(jsonb_build_object('key','device-b-v5','person_id',b));
 -- Device B commits an independent V5 intent after A captured its read.
 update public.settings set brain_v5_alert_ledger=next_v5,settings_ledger_cas=clock_a::text where id=sid and updated_at=clock_a returning updated_at into clock_b;
 if clock_b<=clock_a then raise exception 'non-monotonic CAS';end if;
 -- Old full snapshot and V4-only writes must fail loudly, without clearing pending client work.
 begin update public.settings set brain_v5_alert_ledger=base_v5 where id=sid;raise exception 'legacy V5 accepted';exception when sqlstate '55000' then null;end;
 begin update public.settings set health_intelligence_decisions='[]' where id=sid;raise exception 'legacy V4 accepted';exception when sqlstate '55000' then null;end;
 begin delete from public.settings where id=sid;raise exception 'legacy delete accepted';exception when sqlstate '55000' then null;end;
 begin update public.settings set default_person_id=f where id=sid;raise exception 'foreign legacy preference accepted';exception when insufficient_privilege then null;end;
 -- Even a legacy mixed request with identical V5 must not ACK an omitted V4.
 begin update public.settings set default_person_id=b,brain_v5_alert_ledger=next_v5 where id=sid;raise exception 'legacy mixed request accepted';exception when sqlstate '55000' then null;end;
 -- New preference-only transport with older revision cannot regress explicit selection.
 update public.settings set default_person_id=b,settings_ledger_cas=clock_b::text where id=sid returning updated_at into clock_c;
 if clock_c<=clock_b then raise exception 'new preference-only CAS did not advance clock';end if;
 select * into strict v from public.settings where id=sid;
 if v.default_person_id<>a or v.default_person_revision<>r1 or v.brain_v5_alert_ledger<>next_v5 then raise exception 'legacy regression';end if;
 -- Stale CAS with SQL predicate and with direct proof both fail.
 update public.settings set health_intelligence_decisions=next_v4,settings_ledger_cas=clock_a::text where id=sid and updated_at=clock_a;
 get diagnostics n=row_count;if n<>0 then raise exception 'stale predicate accepted';end if;
 begin update public.settings set health_intelligence_decisions=next_v4,settings_ledger_cas=clock_a::text where id=sid;raise exception 'stale proof accepted';exception when serialization_failure then null;end;
 -- Replay the offline intent on a freshly read clock, with both snapshots preserved.
 update public.settings set health_intelligence_decisions=next_v4,brain_v5_alert_ledger=next_v5,default_person_id=b,default_person_revision=r2,settings_ledger_cas=clock_c::text where id=sid and updated_at=clock_c returning updated_at into clock_b;
 if clock_b<=clock_c then raise exception 'replay failed';end if;
 select * into strict v from public.settings where id=sid;
 if v.health_intelligence_decisions<>next_v4 or v.brain_v5_alert_ledger<>next_v5 or v.default_person_id<>b or v.default_person_revision<>r2 or v.settings_ledger_cas is not null then raise exception 'replay data lost';end if;
 -- Retry same operation after fresh read is idempotent as to clinical memory.
 update public.settings set health_intelligence_decisions=next_v4,brain_v5_alert_ledger=next_v5,settings_ledger_cas=clock_b::text where id=sid returning updated_at into clock_c;
 select * into strict v from public.settings where id=sid;
 if v.health_intelligence_decisions<>next_v4 or v.brain_v5_alert_ledger<>next_v5 then raise exception 'replay duplicated or lost entries';end if;
 begin update public.settings set brain_v5_alert_ledger=next_v5||jsonb_build_array(jsonb_build_object('key','foreign','person_id',f)),settings_ledger_cas=clock_c::text where id=sid;raise exception 'foreign person accepted';exception when insufficient_privilege then null;end;
 update public.settings set brain_v5_alert_ledger='[]' where user_id='10000000-0000-4000-8000-000000000099';
 get diagnostics n=row_count;if n<>0 then raise exception 'foreign account writable';end if;
 raise notice 'SETTINGS compatibility PASS: old writer, V4/V5, CAS, offline replay, preference, scope, idempotence';
end$$;
reset role;
set local role vault_preint_anon;
do $$begin
 begin perform count(*) from public.settings;raise exception 'anon read accepted';exception when insufficient_privilege then null;end;
end$$;
reset role;
-- Account removal remains an intentional privileged/cascade operation.
delete from auth.users where id='10000000-0000-4000-8000-000000000099';
do $$begin if exists(select 1 from public.settings where user_id='10000000-0000-4000-8000-000000000099') then raise exception 'account cascade failed';end if;end$$;
rollback;
-- Transaction rollback must restore all pre-existing facts and preferences.
do $$begin
 if not exists(select 1 from public.settings where id='30000000-0000-4000-8000-000000000001' and default_person_revision is null and jsonb_array_length(health_intelligence_decisions)=1 and jsonb_array_length(brain_v5_alert_ledger)=1 and settings_ledger_cas is null) then raise exception 'rollback lost original memory';end if;
 if not exists(select 1 from public.settings where user_id='10000000-0000-4000-8000-000000000099') then raise exception 'rollback lost account';end if;
 raise notice 'SETTINGS rollback PASS';
end$$;
