'use strict';
// Focused PostgreSQL 17.5 (PGlite 0.3.14) reproduction; no network, patient data,
// production writes or device certification. Run from repo root with
// VAULT_PGLITE_MODULES pointing at a directory containing the pinned package.
const fs=require('fs'),assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const {PGlite}=require(process.env.VAULT_PGLITE_MODULES?path.join(process.env.VAULT_PGLITE_MODULES,'node_modules/@electric-sql/pglite'):'@electric-sql/pglite');
const p='scripts/macro02-activation-lab/';
const migration='supabase/migrations/20261202232641_one_vault_metadata_legacy_treatment_cas.sql';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
(async()=>{
 const out=fs.mkdtempSync(path.join(os.tmpdir(),'vault-p01-'));
 cp.execFileSync(process.execPath,[p+'active-fixtures-r7.cjs',out]);
 const db=new PGlite();
 try{
 const run=async(name,sql)=>{try{await db.exec(sql);console.log('PASS '+name)}catch(e){console.error('FAIL '+name,e.message,e.code,e.detail);throw e}};
 await run('fixture schema',fs.readFileSync(p+'active-fixture-r7.sql','utf8').replace(/^CREATE ROLE postgres .*;\n/m,''));
 for(const file of ['20261126184838_vault_evolution_macro02_r6_expand_inactive.sql','20261126184907_vault_evolution_macro02_r6_writers_inactive.sql','20261126212304_vault_evolution_macro02_r2_dormant_capability_receipts.sql'])await run(file,fs.readFileSync('supabase/migrations/'+file,'utf8'));
 await run('seed',fs.readFileSync(path.join(out,'seed.sql'),'utf8'));
 await run('legacy projection fixture',`INSERT INTO public.tratamentos(id,user_id,person_id,nome) VALUES('${id(810)}','${id(1)}','${id(2)}','Synthetic P01');
 INSERT INTO public.medicamentos SELECT (jsonb_populate_record(NULL::public.medicamentos,to_jsonb(m)||jsonb_build_object('id','${id(811)}','tratamento_ids',NULL))).* FROM public.medicamentos m WHERE id='${id(104)}';
 INSERT INTO public.medicamento_tratamentos(id,medicamento_id,tratamento_id) VALUES('${id(812)}','${id(811)}','${id(810)}');
 INSERT INTO public.medicamentos SELECT (jsonb_populate_record(NULL::public.medicamentos,to_jsonb(m)||jsonb_build_object('id','${id(818)}','tratamento_ids',NULL))).* FROM public.medicamentos m WHERE id='${id(104)}';`);
 // The separate visual R04 bridge has external fixture dependencies; the
 // full metadata, scope, epoch, stock, RLS and ACL installation runs unchanged.
 await run('activation install',fs.readFileSync(p+'migration-03-r6-candidate.sql','utf8').split('-- CAS R04 / Macro02 interoperability:')[0]+'\nCOMMIT;');
 // PGlite's bootstrap role is a superuser; all RPC calls below run as
 // authenticated, and the installed SECURITY DEFINER owner stays NOLOGIN/NOBYPASSRLS.
 const enrollment=fs.readFileSync(p+'active-enrollment-r7-tests.sql','utf8').replace(/^\\(?:set|echo).*\n/gm,'').replace(" OR (SELECT rolsuper FROM pg_roles WHERE rolname=current_user)","");
 await run('activation synthetic enrollment',enrollment);
 await run('reset admin','RESET ROLE;');
 const original=(await db.query("select to_jsonb(m) as row from public.medicamentos m where id=$1",[id(811)])).rows[0].row;
 assert.equal(original.tratamento_ids,null);
 const before={...original,tratamento_ids:[id(810)]},after={...before,contexto_clinico_m1:{dose_habitual_r02:{unit:{unidade_dose:'tablet'},presentation:['Synthetic','1mg','','']}},updated_at:'2026-11-26T12:01:00Z'};
 delete before.synced;delete after.synced;
 const intent=(a,b,op)=>({format:'macro02-metadata-r3',account_id:id(1),epoch:id(3),operation_id:id(op),changes:[{table:'medicamentos',kind:'medication-metadata',before:a,after:b}]});
 const call=async i=>{await db.exec(`SET ROLE authenticated;SELECT set_config('request.jwt.claim.sub','${id(1)}',false);`);try{return (await db.query('select public.vault_macro02_commit_metadata_r5($1::jsonb) as ack',[JSON.stringify(i)])).rows[0].ack}finally{await db.exec('RESET ROLE;')}};
 const request=intent(before,after,813);
 await assert.rejects(call(request),e=>e.message==='M02_R5_PREIMAGE_CAS');console.log('PASS original writer reproduces legacy CAS');
 const acl=async()=> (await db.query("select proacl::text acl,pg_get_userbyid(proowner) owner,md5(pg_get_functiondef(oid)) body from pg_proc where oid='vault_macro02_private.commit_metadata_r5(jsonb)'::regprocedure")).rows[0];
 const prior=await acl();
 await run('migration',fs.readFileSync(migration,'utf8'));const post=await acl();assert.equal(post.acl,prior.acl);assert.equal(post.owner,prior.owner);assert.notEqual(post.body,prior.body);
 await run('migration repeated',fs.readFileSync(migration,'utf8'));assert.deepEqual(await acl(),post);
 for(const [label,a,b,detail,op] of [
  ['wrong relation set',{...before,tratamento_ids:[id(899)]},{...after,tratamento_ids:[id(899)]},'tratamento_ids',814],
  ['different stock',{...before,estoque_quantidade:999},{...after,estoque_quantidade:999},'estoque_quantidade',815],
  ['different revision',{...before,updated_at:'2026-11-26T11:59:00Z'},after,'updated_at',816],
  ['duplicate links',{...before,tratamento_ids:[id(810),id(810)]},{...after,tratamento_ids:[id(810),id(810)]},'tratamento_ids',817],
 ]){await assert.rejects(call(intent(a,b,op)),e=>e.message==='M02_R5_PREIMAGE_CAS'||e.message==='M02_R5_POLICY');console.log('PASS rejects '+label)}
 const ack=await call(request);assert.equal(ack.committed,true);assert.deepEqual(ack.request,request);assert.deepEqual(await call(request),ack);
 const persisted=(await db.query('select tratamento_ids,estoque_quantidade,estoque_ciclo_id,contexto_clinico_m1 from public.medicamentos where id=$1',[id(811)])).rows[0];
 assert.deepEqual(persisted.tratamento_ids,[id(810)]);assert.equal(String(persisted.estoque_quantidade),String(original.estoque_quantidade));assert.equal(persisted.estoque_ciclo_id,original.estoque_ciclo_id);
 assert.deepEqual(persisted.contexto_clinico_m1,after.contexto_clinico_m1);
 const links=(await db.query('select id,tratamento_id from public.medicamento_tratamentos where medicamento_id=$1',[id(811)])).rows;assert.deepEqual(links,[{id:id(812),tratamento_id:id(810)}]);
 console.log('PASS same immutable original request, exact ACK and idempotent replay; stock, cycle and relation identity unchanged');
 const empty=(await db.query('select to_jsonb(m) as row from public.medicamentos m where id=$1',[id(818)])).rows[0].row;
 delete empty.synced;
 const emptyBefore={...empty,tratamento_ids:[]},emptyAfter={...emptyBefore,contexto_clinico_m1:after.contexto_clinico_m1,updated_at:after.updated_at};
 assert.equal((await call(intent(emptyBefore,emptyAfter,819))).committed,true);
 assert.deepEqual((await db.query('select tratamento_ids from public.medicamentos where id=$1',[id(818)])).rows[0].tratamento_ids,[]);
 console.log('PASS legacy NULL with proven empty relation set');
 await assert.rejects(call({...request,operation_id:id(820),account_id:id(9)}));
 await assert.rejects(call({...request,operation_id:id(821),epoch:id(999)}));
 console.log('PASS cross-account and wrong epoch refused');
 console.log('ONE_VAULT_P01_PG17_PASS');
 }finally{await db.close();fs.rmSync(out,{recursive:true,force:true})}
})().catch(e=>{console.error(e.message);process.exitCode=1})
