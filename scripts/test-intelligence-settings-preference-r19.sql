-- ONLY execute in a new disposable PostgreSQL database. No production connection.
\set ON_ERROR_STOP on
begin;
create table public.persons(id uuid primary key,user_id uuid not null);
create table public.settings(id uuid primary key,user_id uuid not null,default_person_id uuid references public.persons(id) on delete set null,updated_at timestamptz,brain_v5_alert_ledger jsonb not null default '[]');
insert into public.persons values
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001'),
('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001'),
('20000000-0000-4000-8000-000000000099','10000000-0000-4000-8000-000000000099');
insert into public.settings(id,user_id,default_person_id,updated_at) values
('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','2026-11-01Z'),
('30000000-0000-4000-8000-000000000099','10000000-0000-4000-8000-000000000099','20000000-0000-4000-8000-000000000099','2026-11-01Z');
\i supabase/migrations/20261130201000_intelligence_settings_preference_revision.sql
do $$
declare
  uid constant uuid := '10000000-0000-4000-8000-000000000001';
  sid constant uuid := '30000000-0000-4000-8000-000000000001';
  a constant uuid := '20000000-0000-4000-8000-000000000001';
  b constant uuid := '20000000-0000-4000-8000-000000000002';
  foreign_id constant uuid := '20000000-0000-4000-8000-000000000099';
  r1 constant text := '2026-11-30T12:00:00.000Z|aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  r2 constant text := '2026-11-30T12:00:00.000Z|bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  prior timestamptz;
  currentrow public.settings%rowtype;
  affected integer;
begin
  select * into currentrow from public.settings where id=sid;
  if currentrow.default_person_revision is not null then raise exception 'invented legacy timestamp'; end if;
  update public.settings set default_person_id=b,default_person_revision=r1 where id=sid and user_id=uid;
  select updated_at into prior from public.settings where id=sid;
  -- Legacy writer with a stale person and valid independent ledger update.
  update public.settings set default_person_id=a,brain_v5_alert_ledger='[{"key":"preserved"}]',updated_at='2099-01-01Z' where id=sid;
  select * into currentrow from public.settings where id=sid;
  if currentrow.default_person_id<>b or currentrow.default_person_revision<>r1 or currentrow.brain_v5_alert_ledger<>'[{"key":"preserved"}]' or currentrow.updated_at<=prior then raise exception 'legacy mutation broke preference or ledger'; end if;
  -- Stale CAS cannot update after the intervening writer.
  update public.settings set default_person_id=a,default_person_revision=r2 where id=sid and updated_at=prior;
  get diagnostics affected=row_count;
  if affected<>0 then raise exception 'stale CAS accepted'; end if;
  update public.settings set default_person_id=a,default_person_revision=r2 where id=sid and user_id=uid;
  update public.settings set default_person_id=b,default_person_revision=r1 where id=sid;
  select * into currentrow from public.settings where id=sid;
  if currentrow.default_person_id<>a or currentrow.default_person_revision<>r2 or currentrow.brain_v5_alert_ledger<>'[{"key":"preserved"}]' then raise exception 'concurrent preference failed'; end if;
  begin
    update public.settings set default_person_id=foreign_id,default_person_revision='2026-12-01T12:00:00.000Z|cccccccc-cccc-4ccc-8ccc-cccccccccccc' where id=sid;
    raise exception 'foreign preference accepted';
  exception when others then
    if sqlerrm<>'Settings preference outside account scope' then raise; end if;
  end;
  delete from public.persons where id=a;
  select * into currentrow from public.settings where id=sid;
  if currentrow.default_person_id is not null or currentrow.default_person_revision is not null or currentrow.brain_v5_alert_ledger<>'[{"key":"preserved"}]' then raise exception 'person cascade or ledger broken'; end if;
  if (select default_person_id from public.settings where id='30000000-0000-4000-8000-000000000099')<>foreign_id then raise exception 'foreign row changed'; end if;
  raise notice 'R19 PostgreSQL: legacy chronology, concurrent revisions, stale CAS, foreign person and cascade PASS';
end $$;
rollback;
