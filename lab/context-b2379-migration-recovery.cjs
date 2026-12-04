const fs=require('node:fs'),cp=require('node:child_process'),assert=require('node:assert/strict');
const original=fs.readFileSync('scripts/test-context-continuity-postgres.sql','utf8');
const prefix=original.split('\\i sql/context-continuity-home-preferences.lab.sql')[0];
const policy=original.split('-- Replay the actual prior policy migration, then the additive candidate.')[1].split('\\i sql/context-continuity-prescription-policies.lab.sql')[0];
const sql=fs.readFileSync('sql/migration-candidates/context-continuity-360-atomic-reviewed.sql','utf8');
const sourcePaths=["sql/migration-candidates/20261204170000_context_continuity_home_preferences.sql","sql/migration-candidates/20261204170100_context_continuity_prescription_policies.sql"];
const norm=s=>s.replace(/^\s*--[^\n]*$/gm,'').replace(/^\s*(begin|commit);\s*$/gim,'').replace(/\s+/g,' ').trim();
for(let i=0;i<sourcePaths.length;i++){
 const re=new RegExp('EXECUTE \\$ctx_source_'+i+'_(\\d+)\\$([\\s\\S]*?)\\$ctx_source_'+i+'_\\1\\$;','g');
 assert.equal(norm([...sql.matchAll(re)].map(x=>x[2]).join('\n')),norm(fs.readFileSync(sourcePaths[i],'utf8')));
}
const psql=(s,expect=true)=>{const x=cp.spawnSync('psql',['-v','ON_ERROR_STOP=1','-h','127.0.0.1','-U','postgres','-d','vault_context_recovery'],{input:s,encoding:'utf8',env:process.env});if(expect){if(x.status!==0)throw Error(x.stderr);process.stdout.write(x.stdout+x.stderr)}else{assert.notEqual(x.status,0);assert(x.stderr.includes('INTENTIONAL_LATE_ROLLBACK'),x.stderr)}};
psql(prefix+'\n'+policy+`
create schema supabase_migrations;
create table supabase_migrations.schema_migrations(version text primary key,name text);
insert into supabase_migrations.schema_migrations values ('20261118010815','vault_notification_policies_p2'),('20261201172735','vault_r19_settings_preference_revision_ledger_cas_pt409_atomic');
insert into public.notification_policies_p2(id,user_id,person_id,event_kind,event_id,offsets) values ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','consulta','legacy',array[1440]);
create schema recovery_lab;
create table recovery_lab.settings_pre as table public.settings;
create table recovery_lab.policy_pre as table public.notification_policies_p2;
create table recovery_lab.constraints_pre as select conname,pg_get_constraintdef(oid) as definition from pg_constraint where conrelid in ('public.settings'::regclass,'public.notification_policies_p2'::regclass);
`);
const fail=sql.replace("  PERFORM pg_notify('pgrst','reload schema');","  RAISE EXCEPTION 'INTENTIONAL_LATE_ROLLBACK';");
assert.notEqual(fail,sql);psql(fail,false);
psql(`DO $$BEGIN
 IF EXISTS(select 1 from information_schema.columns where table_schema='public' and table_name='settings' and column_name='home_context_preferences') OR to_regprocedure('public.vault_settings_home_context_guard()') IS NOT NULL OR EXISTS((select conname,pg_get_constraintdef(oid) from pg_constraint where conrelid in ('public.settings'::regclass,'public.notification_policies_p2'::regclass)) except (select * from recovery_lab.constraints_pre)) OR EXISTS((select * from recovery_lab.constraints_pre) except (select conname,pg_get_constraintdef(oid) from pg_constraint where conrelid in ('public.settings'::regclass,'public.notification_policies_p2'::regclass))) OR EXISTS((select * from public.settings except select * from recovery_lab.settings_pre) union all (select * from recovery_lab.settings_pre except select * from public.settings)) OR EXISTS((select * from public.notification_policies_p2 except select * from recovery_lab.policy_pre) union all (select * from recovery_lab.policy_pre except select * from public.notification_policies_p2)) THEN RAISE EXCEPTION 'rollback left changes'; END IF;
 RAISE NOTICE 'CONTEXT_ATOMIC_LATE_ROLLBACK_PASS: exact old rows and constraints; neither expansion survived';
 END $$;`);
psql(sql);
psql(`DO $$BEGIN
 IF (select count(*) from public.settings where home_context_preferences is null)<>(select count(*) from recovery_lab.settings_pre) OR EXISTS((select * from public.notification_policies_p2 except select * from recovery_lab.policy_pre) union all (select * from recovery_lab.policy_pre except select * from public.notification_policies_p2)) THEN RAISE EXCEPTION 'commit lost old values'; END IF;
 RAISE NOTICE 'CONTEXT_ATOMIC_COMMIT_PASS';
 END $$;`);
console.log('CONTEXT_RECOVERY_LAB_PASS: source equivalence, deliberate late transaction failure, rollback, successful commit; no production backup or full restore inferred');
