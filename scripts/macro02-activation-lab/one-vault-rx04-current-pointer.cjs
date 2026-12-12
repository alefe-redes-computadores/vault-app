'use strict';
// Isolated PG17.5/PGlite, existing R5 source and synthetic records only.
// Proves the proposed narrow contract before client activation/migration.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const {PGlite}=require(path.join(process.env.VAULT_PGLITE_MODULES,'node_modules/@electric-sql/pglite'));
const p='scripts/macro02-activation-lab/';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const uid=id(1),pid=id(2),ep=id(3),mid=id(9701),rid=id(9702),oldDoc=id(9703),newDoc=id(9704),foreignDoc=id(9705),wrongDate=id(9706),wrongDose=id(9707);
const at='2026-11-26T12:00:00Z',later='2026-11-26T12:02:00Z',day='2026-11-26';
(async()=>{
 const out=fs.mkdtempSync(path.join(os.tmpdir(),'vault-rx04-pointer-')),db=new PGlite();
 try {
  cp.execFileSync(process.execPath,[p+'active-fixtures-r7.cjs',out]);
  const run=async(name,sql)=>{try{await db.exec(sql);console.log('PASS '+name)}catch(e){console.error('FAIL '+name,e.message,e.code,e.detail);throw e}};
  await run('fixture schema',fs.readFileSync(p+'active-fixture-r7.sql','utf8').replace(/^CREATE ROLE postgres .*;\n/m,''));
  for(const file of ['20261126184838_vault_evolution_macro02_r6_expand_inactive.sql','20261126184907_vault_evolution_macro02_r6_writers_inactive.sql','20261126212304_vault_evolution_macro02_r2_dormant_capability_receipts.sql'])await run(file,fs.readFileSync('supabase/migrations/'+file,'utf8'));
  await run('seed',fs.readFileSync(path.join(out,'seed.sql'),'utf8'));
  for(const [doc,med,issued,dosage] of [[oldDoc,mid,day,'1mg'],[newDoc,mid,day,'1mg'],[foreignDoc,id(104),day,'1mg'],[wrongDate,mid,'2026-11-25','1mg'],[wrongDose,mid,day,'different']]){
   await db.query("INSERT INTO public.documents(id,user_id,person_id,category_id,type,title,metadata,entidade_tipo,entidade_id) VALUES($1,$2,$3,'saude','receita','Synthetic RX04',$4::jsonb,'medicamento',$5)",[doc,uid,pid,JSON.stringify({medicamento_id:med,prescription_date:issued,dosage}),med]);
  }
  await db.query("INSERT INTO public.medicamentos SELECT (jsonb_populate_record(NULL::public.medicamentos,to_jsonb(m)||jsonb_build_object('id',$1::text,'document_id',$2::text,'data_receita',$3::text))).* FROM public.medicamentos m WHERE id=$4",[mid,oldDoc,day,id(104)]);
  await db.query("INSERT INTO public.renovacoes(id,user_id,person_id,medicamento_id,document_id,data,created_at,updated_at,exige_nova_receita) VALUES($1,$2,$3,$4,$5,$6,$7,$7,false)",[rid,uid,pid,mid,oldDoc,day,at]);
  await run('activation install',fs.readFileSync(p+'migration-03-r6-candidate.sql','utf8').split('-- CAS R04 / Macro02 interoperability:')[0]+'\nCOMMIT;');
  const enrollment=fs.readFileSync(p+'active-enrollment-r7-tests.sql','utf8').replace(/^\\(?:set|echo).*\n/gm,'').replace(" OR (SELECT rolsuper FROM pg_roles WHERE rolname=current_user)","");
  await run('activation synthetic enrollment',enrollment);
  await run('P01 historical compatibility',fs.readFileSync('supabase/migrations/20261202232641_one_vault_metadata_legacy_treatment_cas.sql','utf8'));
  const read=async()=>({med:(await db.query("select to_jsonb(m)-'synced' as row from public.medicamentos m where id=$1",[mid])).rows[0].row,rx:(await db.query("select to_jsonb(r)-'synced' as row from public.renovacoes r where id=$1",[rid])).rows[0].row});
  // Preserve immutable baseline evidence; every adversarial request gets
  // independent before/after images so test mutation cannot alter the oracle.
  const before=await read();const baselineIdentity=JSON.stringify(before);
  assert.equal(before.med.document_id,oldDoc);assert.equal(before.rx.document_id,oldDoc);assert.equal(before.med.dosagem,'1mg');
  const request=(doc,op,source=before)=>({format:'macro02-metadata-r3',account_id:uid,epoch:ep,operation_id:id(op),changes:[{table:'medicamentos',kind:'medication-metadata',before:structuredClone(source.med),after:{...structuredClone(source.med),document_id:doc,updated_at:later}},{table:'renovacoes',kind:'prescription-edit',before:structuredClone(source.rx),after:{...structuredClone(source.rx),document_id:doc,anexo_url:null,updated_at:later}}]});
  const call=async i=>{await db.exec("SET ROLE authenticated;SELECT set_config('request.jwt.claim.sub','"+uid+"',false);");try{return (await db.query('select public.vault_macro02_commit_metadata_r5($1::jsonb) as ack',[JSON.stringify(i)])).rows[0].ack}finally{await db.exec('RESET ROLE;')}};
  const policy=async i=>(await db.query('SELECT vault_macro02_private.metadata_intent_policy_r4($1::jsonb,$2::uuid,$3::uuid) AS allowed',[JSON.stringify(i),uid,ep])).rows[0].allowed;
  const reject=async(name,i,code,allowed)=>{
   if(allowed!==undefined)assert.equal(await policy(i),allowed,name+' route/row policy');
   await assert.rejects(call(i),e=>e.message===code,name+' expected '+code);
   assert.equal(JSON.stringify(before),baselineIdentity,name+' immutable baseline evidence');
   assert.deepEqual(await read(),before,name+' atomic rollback');
   console.log('PASS '+name);
  };
  const correct=request(newDoc,9710);
  await reject('original route denies mixed replacement',correct,'M02_R5_POLICY',false);
  console.log('PASS original policy rejects mixed replacement');
  const acl=async()=> (await db.query("select proname,proacl::text acl,pg_get_userbyid(proowner) owner,prosecdef,md5(pg_get_functiondef(oid)) body from pg_proc where oid IN ('vault_macro02_private.commit_metadata_r5(jsonb)'::regprocedure,'vault_macro02_private.metadata_route_r4(jsonb)'::regprocedure) order by proname")).rows;
  const prior=await acl();
  const patch=fs.readFileSync(p+'rx04-current-pointer-r5-candidate.sql','utf8');
  await run('narrow laboratory candidate',patch);
  const post=await acl();assert.deepEqual(post.map(({body,...x})=>x),prior.map(({body,...x})=>x));assert.notDeepEqual(post.map(x=>x.body),prior.map(x=>x.body));
  await run('idempotent candidate installation',patch);assert.deepEqual(await acl(),post);
  await db.exec("SET ROLE authenticated;SELECT set_config('request.jwt.claim.sub','"+uid+"',false);");
  assert.deepEqual((await db.query('select public.vault_macro02_rx04_contract_v1() AS contract')).rows[0].contract,{contract:'rx04-current-pointer-v1',account_id:uid});
  await db.exec('RESET ROLE;');assert.equal((await db.query("SELECT has_function_privilege('anon','public.vault_macro02_rx04_contract_v1()','EXECUTE') AS allowed")).rows[0].allowed,false);
  assert.deepEqual((await db.query("SELECT has_function_privilege('authenticated','vault_macro02_private.rx04_lock_document(uuid,uuid)','EXECUTE') AS client,has_function_privilege('vault_macro02_worker','vault_macro02_private.rx04_lock_document(uuid,uuid)','EXECUTE') AS worker")).rows[0],{client:false,worker:true});
  const docAcl=(await db.query("SELECT has_any_column_privilege('vault_macro02_worker','public.documents','INSERT,UPDATE') AS writable,has_table_privilege('vault_macro02_worker','public.documents','DELETE,TRUNCATE') AS destructive,has_column_privilege('vault_macro02_worker','public.documents','metadata','SELECT') AS scoped_read,relrowsecurity FROM pg_class WHERE oid='public.documents'::regclass")).rows[0];
  assert.deepEqual(docAcl,{writable:false,destructive:false,scoped_read:true,relrowsecurity:true});
  assert.equal(await policy(correct),true,'valid mixed route must pass independently of its storage CAS');
  const wrongAttachment=request(newDoc,9722);wrongAttachment.changes[1].after.anexo_url='synthetic-missing-attachment';
  await reject('missing attachment exact relation',wrongAttachment,'RX04_CURRENT_DOCUMENT_RELATION',true);
  for(const [name,doc,op] of [['wrong medication document',foreignDoc,9711],['wrong prescription date',wrongDate,9712],['wrong dosage',wrongDose,9713]]){
   await reject(name,request(doc,op),'RX04_CURRENT_DOCUMENT_RELATION',true);
  }
  const stock=request(newDoc,9714);stock.changes[0].after.estoque_quantidade=999;
  await reject('protected stock delta',stock,'M02_R5_POLICY',false);
  const mismatch=request(newDoc,9715);mismatch.changes[1].after.document_id=foreignDoc;
  await reject('inconsistent pointer pair',mismatch,'M02_R5_POLICY',false);
  // A change in only the before observation is itself a forbidden medication
  // metadata delta under this narrow route, so it must be rejected by policy.
  // Exercise that negative separately; the CAS fixture must have an allowed
  // delta but a stale preimage, i.e. preserve the stale field in both images.
  const unrelated=request(newDoc,9723);unrelated.changes[0].before.observacoes='stale';
  await reject('unrelated medication field delta',unrelated,'M02_R5_POLICY',false);
  const stale=request(newDoc,9716);stale.changes[0].before.observacoes='stale';stale.changes[0].after.observacoes='stale';
  await reject('valid route with stale medication preimage',stale,'M02_R5_PREIMAGE_CAS',true);
  const late=request(newDoc,9717);late.changes[1].before.observacoes='stale receipt';
  await reject('valid route with late stale receipt rolls back first row',late,'M02_R5_PREIMAGE_CAS',true);
  const historic=request(newDoc,9718);historic.changes[1].before.data='2026-11-25';historic.changes[1].after.data='2026-11-25';
  await reject('historical prescription cannot move current pointer',historic,'M02_R5_POLICY',false);
  const badAccount={...correct,operation_id:id(9719),account_id:id(9)};
  await assert.rejects(call(badAccount));
  const badEpoch={...correct,operation_id:id(9720),epoch:id(999)};
  await assert.rejects(call(badEpoch));assert.deepEqual(await read(),before);
  console.log('PASS account and epoch rejection');
  // Independent duplicate old-pointer row must not select a current receipt.
  // The enrolled account correctly rejects direct fixture writes. Use
  // the actual compatible canonical writer for the second synthetic receipt.
  const duplicate={...structuredClone(before.rx),id:id(9750)};
  const duplicateRequest={format:'macro02-metadata-r3',account_id:uid,epoch:ep,operation_id:id(9753),changes:[{table:'renovacoes',kind:'prescription-create',before:null,after:duplicate}]};
  assert.equal((await call(duplicateRequest)).committed,true);
  await reject('ambiguous current pointer',request(newDoc,9751),'RX04_CURRENT_DOCUMENT_AMBIGUOUS',true);
  const duplicateSaved=(await db.query("select to_jsonb(r)-'synced' as row from public.renovacoes r where id=$1",[id(9750)])).rows[0].row;
  assert.equal((await call({...duplicateRequest,operation_id:id(9754),changes:[{table:'renovacoes',kind:'prescription-delete',before:duplicateSaved,after:null}]})).committed,true);
  const ack=await call(correct);assert.equal(ack.committed,true);assert.deepEqual(ack.request,correct);assert.deepEqual(await call(correct),ack);
  const after=await read();assert.equal(after.med.document_id,newDoc);assert.equal(after.rx.document_id,newDoc);
  const rest=({document_id,updated_at,...x})=>x;
  assert.deepEqual(rest(after.med),rest(before.med));assert.deepEqual(rest(after.rx),rest(before.rx));
  const changed=structuredClone(correct);changed.changes[1].after.observacoes='changed replay';await assert.rejects(call(changed),e=>e.message==='M02_R5_REPLAY_CHANGED');
  const clear=request(null,9721,after);clear.changes.forEach(c=>{c.after.updated_at='2026-11-26T12:03:00Z';});
  assert.equal((await call(clear)).committed,true);const cleared=await read();assert.equal(cleared.med.document_id,null);assert.equal(cleared.rx.document_id,null);assert.deepEqual(rest(cleared.med),rest(before.med));assert.deepEqual(rest(cleared.rx),rest(before.rx));
  assert.deepEqual(await call(correct),ack); // immutable prior receipt after a later valid edit
  const attach=request(oldDoc,9752,cleared);attach.changes.forEach(c=>{c.after.updated_at='2026-11-26T12:04:00Z';});
  assert.equal((await call(attach)).committed,true);const attached=await read();assert.equal(attached.med.document_id,oldDoc);assert.equal(attached.rx.document_id,oldDoc);
  assert.deepEqual(rest(attached.med),rest(before.med));assert.deepEqual(rest(attached.rx),rest(before.rx));
  assert.equal((await db.query('select count(*)::int n from public.documents where id in ($1,$2)',[oldDoc,newDoc])).rows[0].n,2);
  console.log('RX04_CURRENT_POINTER_PG17_LAB_PASS: exact reference replacement and explicit detach, old documents retained, stock/other fields unchanged; ACL, stale CAS, late rollback, account, epoch, replay and unrelated document refusal.');
 }finally{await db.close();fs.rmSync(out,{recursive:true,force:true});}
})().catch(e=>{console.error(e.stack??e.message);process.exitCode=1});
