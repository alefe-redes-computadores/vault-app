-- Disposable only: modeled base table from versioned settings contracts, not a production snapshot.
\set ON_ERROR_STOP on
begin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('vault_lab.uid',true),'')::uuid$$;
create role vault_preint_authenticated nologin;
create role vault_preint_anon nologin;
create table public.persons(id uuid primary key,user_id uuid not null);
create table public.settings(id uuid primary key,user_id uuid not null unique,default_person_id uuid references public.persons(id) on delete set null,updated_at timestamptz default now());
\i supabase/migrations/20260905_add_health_intelligence_decisions_to_settings.sql
\i supabase/migrations/20261005_brain_v5_alert_ledger.sql
create function public.update_updated_at_column() returns trigger language plpgsql set search_path='' as $$begin new.updated_at=pg_catalog.now();return new;end$$;
create trigger settings_updated_at before update on public.settings for each row execute function public.update_updated_at_column();
alter table public.persons enable row level security;
alter table public.settings enable row level security;
grant usage on schema public,auth to vault_preint_authenticated,vault_preint_anon;
grant select on public.persons to vault_preint_authenticated;
grant select,insert,update on public.settings to vault_preint_authenticated;
create policy person_owner_read on public.persons for select to vault_preint_authenticated using(user_id=auth.uid());
create policy settings_owner_read on public.settings for select to vault_preint_authenticated using(user_id=auth.uid());
create policy settings_owner_insert on public.settings for insert to vault_preint_authenticated with check(user_id=auth.uid());
create policy settings_owner_update on public.settings for update to vault_preint_authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
insert into public.persons values
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001'),
('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001'),
('20000000-0000-4000-8000-000000000099','10000000-0000-4000-8000-000000000099');
insert into public.settings(id,user_id,default_person_id,updated_at,brain_v5_alert_ledger,health_intelligence_decisions) values
('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','2026-11-01Z','[{"key":"v5"}]','[{"key":"v4"}]'),
('30000000-0000-4000-8000-000000000099','10000000-0000-4000-8000-000000000099','20000000-0000-4000-8000-000000000099','2026-11-01Z','[]','[]');
\i supabase/migrations/20261130201000_intelligence_settings_preference_revision.sql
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
 r3 constant text:='2026-11-30T12:00:00.000Z|cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 before_clock timestamptz; post_clock timestamptz; v public.settings%rowtype; n integer;
begin
 if (select count(*) from public.settings)<>1 or (select count(*) from public.persons)<>2 then raise exception 'RLS visibility wrong';end if;
 select * into strict v from public.settings where id=sid;
 if v.default_person_revision is not null or v.brain_v5_alert_ledger<>'[{"key":"v5"}]' or v.health_intelligence_decisions<>'[{"key":"v4"}]' then raise exception 'migration changed legacy data';end if;
 update public.settings set default_person_id=b,default_person_revision=r1 where id=sid returning updated_at into before_clock;
 update public.settings set default_person_id=a,brain_v5_alert_ledger='[{"key":"v5-new"}]',updated_at='2099-01-01Z' where id=sid returning updated_at into post_clock;
 select * into strict v from public.settings where id=sid;
 if v.default_person_id<>b or v.default_person_revision<>r1 or post_clock<=before_clock or v.brain_v5_alert_ledger<>'[{"key":"v5-new"}]' or v.health_intelligence_decisions<>'[{"key":"v4"}]' then raise exception 'legacy/clock/ledger compatibility';end if;
 update public.settings set default_person_id=a,default_person_revision=r2 where id=sid and updated_at=before_clock;
 get diagnostics n=row_count;if n<>0 then raise exception 'stale CAS accepted';end if;
 update public.settings set default_person_id=a,default_person_revision=r2 where id=sid and updated_at=post_clock;
 get diagnostics n=row_count;if n<>1 then raise exception 'fresh CAS failed';end if;
 update public.settings set default_person_id=b,default_person_revision=r1 where id=sid;
 select * into strict v from public.settings where id=sid;
 if v.default_person_id<>a or v.default_person_revision<>r2 then raise exception 'stale revision regressed';end if;
 begin update public.settings set default_person_id=f,default_person_revision=r3 where id=sid;raise exception 'foreign person accepted';exception when others then if sqlerrm<>'Settings preference outside account scope' then raise;end if;end;
 update public.settings set brain_v5_alert_ledger='[]' where user_id='10000000-0000-4000-8000-000000000099';
 get diagnostics n=row_count;if n<>0 then raise exception 'foreign account writable';end if;
 begin update public.settings set user_id='10000000-0000-4000-8000-000000000099' where id=sid;raise exception 'foreign ownership accepted';exception when insufficient_privilege then null;when others then if sqlerrm<>'Settings preference outside account scope' then raise;end if;end;
 raise notice 'MODELED RLS authenticated, prior writer, monotonic CAS, ledger V4/V5 and scope PASS';
end$$;
reset role;
set local role vault_preint_anon;
do $$begin
 begin perform count(*) from public.settings;raise exception 'anonymous access accepted';exception when insufficient_privilege then null;end;
end$$;
reset role;
delete from public.persons where id='20000000-0000-4000-8000-000000000001';
do $$begin
 if not exists(select 1 from public.settings where id='30000000-0000-4000-8000-000000000001' and default_person_id is null and default_person_revision is null and brain_v5_alert_ledger='[{"key":"v5-new"}]' and health_intelligence_decisions='[{"key":"v4"}]') then raise exception 'cascade lost preference/ledger';end if;
 raise notice 'MODELED cascade and anonymous denial PASS';
end$$;
-- Rollback rehearsal: preserve additive column and facts; stop using the new client before any guard change.
-- No destructive down migration is authorized. This entire disposable transaction rolls back.
rollback;
