'use strict';
// Real VaultDB schema, repository and enqueue adapter; synthetic account and
// explicit fake Premium grant. Never imports real Supabase credentials.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),Module=require('node:module');
require('fake-indexeddb/auto');
if(typeof global.CustomEvent==='undefined')global.CustomEvent=class CustomEvent extends Event{constructor(t,o){super(t);this.detail=o?.detail;}};
global.window=new EventTarget();global.document=new EventTarget();
const root=path.resolve(__dirname,'../..'),cache=new Map(),id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const uid=id(1),pid=id(2),mid=id(3),epoch=id(4),foreign=id(5),stamp='2026-11-26T12:00:00Z';
let checks=0,failAt=0,dispatched=0,remote=null,remoteReads=0,authListener=null,interrupt=false;
const e={format:'macro02-enrollment-r3',account_id:uid,state:'premium',epoch,generation:2,minimum_protocol:3};
const session={user:{id:uid},access_token:'synthetic-only'};
const client={auth:{getSession:async()=>({data:{session},error:null}),getUser:async()=>({data:{user:session.user},error:null}),onAuthStateChange:fn=>{authListener=fn;fn('INITIAL_SESSION',session);return {data:{subscription:{unsubscribe(){}}}};}},from:table=>{assert.equal(table,'medicamentos');const query={select:()=>query,eq:()=>query,setHeader:()=>query,abortSignal:()=>query,maybeSingle:async()=>{remoteReads++;if(interrupt)authListener('SIGNED_OUT',null);return {data:structuredClone(remote),error:null};}};return query;},rpc:async()=>{throw Error('UNEXPECTED_REMOTE_WRITE');}};
const auth={writer:'premium',epoch,assertCurrent:async()=>{if(++checks===failAt)throw Error('SYNTHETIC_SESSION_CHANGED');}};
function load(rel){const f=path.resolve(root,rel);if(cache.has(f))return cache.get(f).exports;const m=new Module(f,module);m.paths=Module._nodeModulePaths(path.dirname(f));cache.set(f,m);m.require=n=>{
 if(n==='@/lib/supabase/storage')return {deleteFile:async()=>{throw Error('UNEXPECTED_STORAGE');}};
 if(n==='@/lib/supabase/client')return {supabase:client};
 if(n==='./macro02-enrollment-r5')return {readMacro02EnrollmentR5:async u=>{assert.equal(u,uid);return e;}};
 if(n==='@/lib/supabase/local-auth')return {getLocalFirstAuthUser:async()=>({data:{user:{id:uid}},error:null})};
 if(n==='@/lib/sync/macro02-authority')return {prepareMacro02ClinicalWrite:async u=>{assert.equal(u,uid);return auth;}};
 if(n==='@/lib/sync/enfileirarOperacao'){const actual=load('lib/sync/enfileirarOperacao.ts');return {...actual,solicitarProcessamentoSync:()=>{assert.equal(require('dexie').default.currentTransaction,null);dispatched++;}};}
 if(n.startsWith('@/')||n.startsWith('.')){const p=n.startsWith('@/')?path.resolve(root,n.slice(2)):path.resolve(path.dirname(f),n);for(const t of [p,p+'.ts',path.join(p,'index.ts')])if(fs.existsSync(t)&&fs.statSync(t).isFile())return load(t);throw Error('IMPORT_NOT_FOUND:'+n);}
 return require(n);
};m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);return m.exports;}
(async()=>{
 const {db}=load('lib/db/index.ts'),{projectResidualMetadataRow}=load('lib/dose-premium/cutover-metadata-batch.ts'),{readLegacyMedicationReviewR5,stageReviewedLegacyMedicationR5,stageEquivalentLegacyMedicationR5}=load('lib/sync/macro02-legacy-update-recovery-r5.ts'),{finalizeMacro02MetadataR5}=load('lib/sync/macro02-metadata-r5.ts');
 const marker={format:'macro02-device-r5',account_id:uid,epoch,generation:2,local_sha256:'a'.repeat(64),remote_sha256:'b'.repeat(64)},archive=db.table('macro02_legacy_recovery_archive');
 await db.open();try{
  await db.persons.add({id:pid,user_id:uid,name:'Synthetic',synced:true});
  await db.table('macro02_device_enrollment').add(marker);
  const tid=id(8),local={id:mid,user_id:uid,person_id:pid,nome:'Synthetic',dosagem:'1 mg',estoque_quantidade:9,macro02_stock_managed:true,estoque_ciclo_id:id(7),tratamento_ids:[tid],created_at:stamp,updated_at:'2026-11-26T13:00:00Z',synced:false};
  await db.tratamentos.add({id:tid,user_id:uid,person_id:pid,nome:'Synthetic reference',status:'ativo',synced:true});
  await db.medicamentos.add(local);remote={...projectResidualMetadataRow('medicamentos',local),tratamento_ids:[],updated_at:stamp};
  const {synced,...payload}=local;
  const original={id:id(9),chave:'medicamentos:'+mid,table:'medicamentos',operation:'update',payload,created_at:stamp,updated_at:stamp,failed:true,retry_count:5,eligibility_block:'authority'};
  const unrelated={id:id(10),chave:'settings:'+id(11),table:'settings',operation:'update',payload:{id:id(11),user_id:uid},created_at:stamp,updated_at:stamp};
  await db.syncQueue.bulkAdd([original,unrelated]);
  const snapshot=async()=>JSON.stringify([await db.medicamentos.toArray(),await db.syncQueue.toArray(),await archive.toArray(),await db.table('macro02_device_enrollment').toArray()]);
  const before=await snapshot(),goodRemote=structuredClone(remote);
  remote.estoque_quantidade=8;await assert.rejects(readLegacyMedicationReviewR5(uid),/REVIEW_REQUIRED/);assert.equal(await snapshot(),before);remote=goodRemote;
  interrupt=true;await assert.rejects(readLegacyMedicationReviewR5(uid),/SESSION/);interrupt=false;assert.equal(await snapshot(),before);
  assert.equal(await stageEquivalentLegacyMedicationR5(uid),'review');assert.equal(await snapshot(),before);
  const review=await readLegacyMedicationReviewR5(uid);assert.equal(review.lines.length,1);assert.equal(review.lines[0].local,'Synthetic reference');assert.equal(await snapshot(),before);
  remote={...goodRemote,observacoes:'Divergent synthetic'};await assert.rejects(stageReviewedLegacyMedicationR5(uid,review));assert.equal(await snapshot(),before);remote=goodRemote;
  const repo=load('lib/repositories/doseLogs.ts').doseLogsRepository;
  const independent=id(42);
  await db.medicamentos.add({...local,id:independent,tratamento_ids:[],tipo_uso:'continuo',status:'ativo',estoque_unidade_medida:'comprimido',estoque_unidade_por_dose:1,estoque_ciclo_id:id(43),synced:true});
  await repo.setStatus({personId:pid,medicamentoId:independent,data:'2026-11-26',horario:'14:00',status:'ignored',motivo:'nao_realizada',expected:null,onlyIfPending:true,adjustStock:false});
  const sibling=(await db.syncQueue.toArray()).find(q=>q.table==='doseLogs');
  assert(sibling?.payload.macro02_atomic);
  const changed=await snapshot();
  await assert.rejects(stageReviewedLegacyMedicationR5(uid,review));
  assert.equal(await snapshot(),changed);
  const {readAuthorityConflictDiagnosticR5}=load('lib/sync/macro02-authority-recovery-r5.ts');
  const categories=await readAuthorityConflictDiagnosticR5(uid);
  assert(categories.includes('Tipo: cadastro · alteração · anterior'));
  assert(!categories.join(' ').includes(mid));
  const fresh=await readLegacyMedicationReviewR5(uid);
  await stageReviewedLegacyMedicationR5(uid,fresh);
  assert.deepEqual(await db.syncQueue.get(sibling.id),sibling);
  assert.equal(await db.syncQueue.get(original.id),undefined);assert.deepEqual(await db.syncQueue.get(unrelated.id),unrelated);
  const saved=await archive.get(original.id);assert.deepEqual(saved.original,original);assert.equal(saved.state,'staged');assert.deepEqual(await db.medicamentos.get(mid),local);
  db.close();await db.open();
  const next=(await db.syncQueue.toArray()).find(q=>q.table==='medicamentos'),i=next.payload.macro02_metadata;
  assert.equal(next.payload.legacy_recovery_id,original.id);assert.equal(i.operation_id,fresh.operationId);assert.equal(i.epoch,epoch);assert.equal((await archive.get(original.id)).state,'staged');
  const ack={format:'macro02-metadata-ack-r5',account_id:uid,epoch,operation_id:i.operation_id,request:i,committed:true};
  const staged=await snapshot();await assert.rejects(finalizeMacro02MetadataR5(next,{...ack,operation_id:id(50)}));assert.equal(await snapshot(),staged);
  assert.equal(await finalizeMacro02MetadataR5(next,ack),true);assert.equal(await db.syncQueue.get(next.id),undefined);assert.deepEqual(await db.syncQueue.get(unrelated.id),unrelated);
  assert.equal((await db.medicamentos.get(mid)).synced,true);assert.equal((await db.medicamentos.get(mid)).estoque_quantidade,9);
  assert.equal((await archive.get(original.id)).state,'confirmed');assert.deepEqual((await archive.get(original.id)).receipt,ack);assert.deepEqual((await archive.get(original.id)).original,original);assert.deepEqual(await db.table('macro02_device_enrollment').get(uid),marker);
  assert.deepEqual(await db.syncQueue.get(sibling.id),sibling);
  // Same semantic postimage: explicit manual sync may stage a new CAS
  // without a pointless review, including with an independent pending sibling.
  const current=await db.medicamentos.get(mid);
  const equalLocal={...current,synced:false};
  await db.medicamentos.put(equalLocal);
  const equalOriginal={...original,id:id(51),payload:{...original.payload},failed:true,retry_count:5};
  await db.syncQueue.add(equalOriginal);
  remote=projectResidualMetadataRow('medicamentos',equalLocal);
  const equivalentBefore=await snapshot();
  remote.estoque_quantidade=8;assert.equal(await stageEquivalentLegacyMedicationR5(uid),'preserved');assert.equal(await snapshot(),equivalentBefore);
  remote=projectResidualMetadataRow('medicamentos',equalLocal);
  assert.equal(await stageEquivalentLegacyMedicationR5(uid),'staged');
  assert.equal(await db.syncQueue.get(equalOriginal.id),undefined);
  assert.deepEqual((await archive.get(equalOriginal.id)).original,equalOriginal);
  assert.deepEqual(await db.medicamentos.get(mid),equalLocal);
  assert.deepEqual(await db.syncQueue.get(sibling.id),sibling);
  const replacement=(await db.syncQueue.toArray()).find(q=>q.payload.legacy_recovery_id===equalOriginal.id),intent=replacement.payload.macro02_metadata;
  assert.equal((await archive.get(equalOriginal.id)).state,'staged');
  const {runQueueDispatchR5}=load('lib/sync/queue-dispatch-eligibility-r5.ts');
  const {readMacro02AuthorityQueue}=load('lib/sync/macro02-authority-queue.ts');
  const result=await runQueueDispatchR5(replacement,uid,{readEnrollment:async()=>e,readAuthorityRows:readMacro02AuthorityQueue,pendingPredecessor:async()=>false,dispatch:()=>finalizeMacro02MetadataR5(replacement,{format:'macro02-metadata-ack-r5',account_id:uid,epoch,operation_id:intent.operation_id,request:intent,committed:true})});
  assert.deepEqual(result,{kind:'attempted',finalized:true});
  assert.equal((await archive.get(equalOriginal.id)).state,'confirmed');
  assert.deepEqual(await db.syncQueue.get(sibling.id),sibling);
  assert.equal(await stageEquivalentLegacyMedicationR5(uid),'not-applicable');
  console.log('P0_EQUIVALENT_RECONCILIATION_AND_CONCURRENT_DIAGNOSTIC_PASS');
  assert(remoteReads>=4);
  console.log('P0_CONCURRENT_REVIEW_SIBLING_CAS_PASS');
  console.log('XXII_P0_LEGACY_REVIEW_EXACT_CAS_ARCHIVE_REAL_DEXIE_PASS');
 }finally{db.close();await db.delete();}
})().catch(e=>{console.error(e.name,e.message);process.exitCode=1;});
