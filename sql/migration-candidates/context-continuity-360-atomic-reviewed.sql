-- Atomic application of the two certified source blobs. No production invocation without approved final gates.
DO $context_atomic$
DECLARE
  before_settings_count bigint; after_settings_count bigint;
  before_policy_count bigint; after_policy_count bigint;
  before_settings_digest bytea; after_settings_digest bytea;
  before_policy_digest bytea; after_policy_digest bytea;
  before_acl jsonb; after_acl jsonb;
  before_rls jsonb; after_rls jsonb;
  before_triggers jsonb; after_triggers jsonb;
  before_policies jsonb; after_policies jsonb;
BEGIN
  PERFORM set_config('lock_timeout','5s',true);
  LOCK TABLE public.settings,public.notification_policies_p2 IN ACCESS EXCLUSIVE MODE;
  IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='settings' AND column_name='home_context_preferences') OR
     to_regprocedure('public.vault_settings_home_context_guard()') IS NOT NULL OR
     EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.settings'::regclass AND tgname='vault_settings_home_context_guard')
     THEN RAISE EXCEPTION 'Context already present or partially applied; no replay'; END IF;
  IF (SELECT count(*) FROM supabase_migrations.schema_migrations WHERE (version='20261118010815' AND name='vault_notification_policies_p2') OR (version='20261201172735' AND name='vault_r19_settings_preference_revision_ledger_cas_pt409_atomic'))<>2
     OR EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version IN ('20261204170000','20261204170100') OR name IN ('context_continuity_home_preferences','context_continuity_prescription_policies','context_continuity_360_atomic'))
     THEN RAISE EXCEPTION 'Context migration history precondition failed'; END IF;
  IF (SELECT count(*) FROM pg_class WHERE oid IN ('public.settings'::regclass,'public.persons'::regclass,'public.notification_policies_p2'::regclass) AND relrowsecurity)<>3
     OR (SELECT count(*) FROM pg_trigger WHERE tgrelid='public.settings'::regclass AND tgname IN ('vault_settings_ledger_cas_guard','vault_settings_preference_revision_guard') AND tgenabled<>'D')<>2
     OR (SELECT count(*) FROM pg_constraint WHERE conrelid='public.notification_policies_p2'::regclass AND conname IN ('notification_policies_p2_event_kind_check','notification_policies_p2_offsets') AND convalidated)<>2
     OR EXISTS(SELECT 1 FROM public.settings WHERE settings_ledger_cas IS NOT NULL)
     OR EXISTS(SELECT 1 FROM public.notification_policies_p2 WHERE event_kind NOT IN ('consulta','cirurgia','exame','retirada','compra','retorno','checkin') OR (offsets IS NOT NULL AND (cardinality(offsets)>4 OR array_position(offsets,NULL) IS NOT NULL OR NOT offsets <@ ARRAY[10080,2880,1440,180,60,30,15,0]::integer[])))
     THEN RAISE EXCEPTION 'Context schema or existing row precondition failed'; END IF;
  SELECT count(*),sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(to_jsonb(s)::text,'UTF8')),'hex'),'' ORDER BY s.id),''),'UTF8')) INTO before_settings_count,before_settings_digest FROM public.settings s;
  SELECT count(*),sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(to_jsonb(p)::text,'UTF8')),'hex'),'' ORDER BY p.id),''),'UTF8')) INTO before_policy_count,before_policy_digest FROM public.notification_policies_p2 p;
  SELECT jsonb_agg(jsonb_build_array(oid,relacl::text) ORDER BY oid),jsonb_agg(jsonb_build_array(oid,relrowsecurity,relforcerowsecurity) ORDER BY oid) INTO before_acl,before_rls FROM pg_class WHERE oid IN ('public.settings'::regclass,'public.persons'::regclass,'public.notification_policies_p2'::regclass);
  SELECT jsonb_agg(jsonb_build_array(tgname,pg_get_triggerdef(oid),tgenabled) ORDER BY tgname) INTO before_triggers FROM pg_trigger WHERE tgrelid='public.settings'::regclass AND NOT tgisinternal;
  SELECT jsonb_agg(to_jsonb(p) ORDER BY tablename,policyname) INTO before_policies FROM pg_policies p WHERE schemaname='public' AND tablename IN ('settings','persons','notification_policies_p2');
-- sql/migration-candidates/20261204170000_context_continuity_home_preferences.sql blob 59b90f39cb30527c61fa1c4295ca8e5edd1780c5
  EXECUTE $ctx_source_0_0$-- LAB ONLY. Do not apply to production before integration approval and RLS verification.
-- Reuses settings, person ownership and the existing settings ledger CAS.
alter table public.settings add column if not exists home_context_preferences jsonb;$ctx_source_0_0$;
  EXECUTE $ctx_source_0_1$alter table public.settings drop constraint if exists settings_home_context_array;$ctx_source_0_1$;
  EXECUTE $ctx_source_0_2$alter table public.settings add constraint settings_home_context_array check (home_context_preferences is null or jsonb_typeof(home_context_preferences)='array');$ctx_source_0_2$;
  EXECUTE $ctx_source_0_3$create or replace function public.vault_settings_home_context_guard() returns trigger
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
end $$;$ctx_source_0_3$;
  EXECUTE $ctx_source_0_4$-- Alphabetical order: this guard checks new preference data before the canonical
-- ledger guard validates the exact CAS proof and clears the transport field.
drop trigger if exists vault_settings_home_context_guard on public.settings;$ctx_source_0_4$;
  EXECUTE $ctx_source_0_5$create trigger vault_settings_home_context_guard before insert or update on public.settings
for each row execute function public.vault_settings_home_context_guard();$ctx_source_0_5$;
-- sql/migration-candidates/20261204170100_context_continuity_prescription_policies.sql blob 716be85005f6d2d10bbd3e0f27fa2ebcdc00a2ae
  EXECUTE $ctx_source_1_0$alter table public.notification_policies_p2 drop constraint if exists notification_policies_p2_event_kind_check;$ctx_source_1_0$;
  EXECUTE $ctx_source_1_1$alter table public.notification_policies_p2 add constraint notification_policies_p2_event_kind_check check(event_kind in ('consulta','cirurgia','exame','retirada','compra','retorno','checkin','receita'));$ctx_source_1_1$;
  EXECUTE $ctx_source_1_2$alter table public.notification_policies_p2 drop constraint if exists notification_policies_p2_offsets;$ctx_source_1_2$;
  EXECUTE $ctx_source_1_3$alter table public.notification_policies_p2 add constraint notification_policies_p2_offsets check(offsets is null or (cardinality(offsets)<=4 and array_position(offsets,null) is null and offsets <@ array[21600,10080,2880,1440,180,60,30,15,0]::integer[]));$ctx_source_1_3$;
  SELECT count(*),sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to((to_jsonb(s)-'home_context_preferences')::text,'UTF8')),'hex'),'' ORDER BY s.id),''),'UTF8')) INTO after_settings_count,after_settings_digest FROM public.settings s;
  SELECT count(*),sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(to_jsonb(p)::text,'UTF8')),'hex'),'' ORDER BY p.id),''),'UTF8')) INTO after_policy_count,after_policy_digest FROM public.notification_policies_p2 p;
  SELECT jsonb_agg(jsonb_build_array(oid,relacl::text) ORDER BY oid),jsonb_agg(jsonb_build_array(oid,relrowsecurity,relforcerowsecurity) ORDER BY oid) INTO after_acl,after_rls FROM pg_class WHERE oid IN ('public.settings'::regclass,'public.persons'::regclass,'public.notification_policies_p2'::regclass);
  SELECT jsonb_agg(jsonb_build_array(tgname,pg_get_triggerdef(oid),tgenabled) ORDER BY tgname) INTO after_triggers FROM pg_trigger WHERE tgrelid='public.settings'::regclass AND NOT tgisinternal AND tgname<>'vault_settings_home_context_guard';
  SELECT jsonb_agg(to_jsonb(p) ORDER BY tablename,policyname) INTO after_policies FROM pg_policies p WHERE schemaname='public' AND tablename IN ('settings','persons','notification_policies_p2');
  IF before_settings_count<>after_settings_count OR before_settings_digest IS DISTINCT FROM after_settings_digest OR before_policy_count<>after_policy_count OR before_policy_digest IS DISTINCT FROM after_policy_digest OR before_acl IS DISTINCT FROM after_acl OR before_rls IS DISTINCT FROM after_rls OR before_triggers IS DISTINCT FROM after_triggers OR before_policies IS DISTINCT FROM after_policies OR EXISTS(SELECT 1 FROM public.settings WHERE home_context_preferences IS NOT NULL OR settings_ledger_cas IS NOT NULL) THEN RAISE EXCEPTION 'Context preservation check failed; rollback all DDL'; END IF;
  IF (SELECT count(*) FROM pg_constraint WHERE conrelid='public.notification_policies_p2'::regclass AND conname IN ('notification_policies_p2_event_kind_check','notification_policies_p2_offsets') AND convalidated)<>2 OR
    (SELECT count(*) FROM pg_trigger WHERE tgrelid='public.settings'::regclass AND tgname='vault_settings_home_context_guard' AND tgenabled<>'D')<>1
    THEN RAISE EXCEPTION 'Context postcondition failed'; END IF;
  PERFORM pg_notify('pgrst','reload schema');
  RAISE NOTICE 'CONTEXT_ATOMIC_PRESERVATION_PASS: both expansions; existing rows, ACL, RLS, policies and previous triggers unchanged';
END;
$context_atomic$;
