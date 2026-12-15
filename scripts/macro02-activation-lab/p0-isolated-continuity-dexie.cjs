'use strict';
// Real VaultDB schema, repository and enqueue adapter; synthetic account and
// explicit fake Premium grant. Never imports real Supabase credentials.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),Module=require('node:module');
require('fake-indexeddb/auto');
if(typeof global.CustomEvent==='undefined')global.CustomEvent=class CustomEvent extends Event{constructor(t,o){super(t);this.detail=o?.detail;}};
global.window=new EventTarget();global.document=new EventTarget();
const root=path.resolve(__dirname,'../..'),cache=new Map(),id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const uid=id(1),pid=id(2),mid=id(3),epoch=id(4),foreign=id(5),stamp='2026-11-26T12:00:00Z';
let checks=0,failAt=0,dispatched=0;
let runtime,remoteState='premium',connected=true,remoteReads=0;
const marker={format:'macro02-device-r5',account_id:uid,epoch,generation:2,local_sha256:'a'.repeat(64),remote_sha256:'b'.repeat(64)};
const enrollment=()=>({format:'macro02-enrollment-r3',account_id:uid,epoch,minimum_protocol:3,generation:2,state:remoteState});
Object.defineProperty(global,'navigator',{configurable:true,value:{get onLine(){return connected;}}});
function load(rel){const f=path.resolve(root,rel);if(cache.has(f))return cache.get(f).exports;const m=new Module(f,module);m.paths=Module._nodeModulePaths(path.dirname(f));cache.set(f,m);m.require=n=>{
 if(n==='@/lib/supabase/storage')return {deleteFile:async()=>{throw Error('UNEXPECTED_STORAGE');}};
 if(n==='@/lib/supabase/client')return {supabase:{auth:{getUser:async()=>({data:{user:{id:uid}},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},rpc:async()=>{throw Error('UNEXPECTED_REMOTE_RPC');}}};
 if(n==='@/lib/dose-notifications')return {cancelDoseNotifications:async()=>{},scheduleDoseNotifications:async()=>{}};
 if(n==='@/lib/notifications')return {cancelMedicationRenewalNotification:async()=>{},scheduleMedicationRenewalNotification:async()=>{}};
 if(n==='@/lib/supabase/local-auth')return {getLocalFirstAuthUser:async()=>({data:{user:{id:uid}},error:null})};
 if(n==='@/lib/sync/macro02-authority')return {prepareMacro02ClinicalWrite:async(u,scope)=>{assert.equal(u,uid);return runtime.prepareWrite(u,scope);}};
 if(n==='@/lib/sync/enfileirarOperacao'){const actual=load('lib/sync/enfileirarOperacao.ts');return {...actual,solicitarProcessamentoSync:()=>{assert.equal(require('dexie').default.currentTransaction,null);dispatched++;}};}
 if(n.startsWith('@/')||n.startsWith('.')){const p=n.startsWith('@/')?path.resolve(root,n.slice(2)):path.resolve(path.dirname(f),n);for(const t of [p,p+'.ts',path.join(p,'index.ts')])if(fs.existsSync(t)&&fs.statSync(t).isFile())return load(t);throw Error('IMPORT_NOT_FOUND:'+n);}
 return require(n);
};m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);return m.exports;}
(async()=>{
 const {db}=load('lib/db/index.ts');
 const {createMacro02DeviceAuthorityR5}=load('lib/dose-premium/cutover-device-authority-r5.ts');
 const {exactMacro02ValueIdentity}=load('lib/dose-premium/cutover-storage-codec.ts');
 const {readMacro02AuthorityQueue}=load('lib/sync/macro02-authority-queue.ts');
 const {canDispatchIsolatedDoseR5}=load('lib/sync/macro02-device-r5.ts');
 const {incompletePullCandidateR5,incompletePullClinicalScopeR5,partitionIsolatedRegistrationR5}=load('lib/dose-premium/cutover-isolated-dose-r5.ts');
 const {runQueueDispatchR5}=load('lib/sync/queue-dispatch-eligibility-r5.ts');
 const {finalizeMacro02Atomic,pendingAtomicPredecessor}=load('lib/sync/macro02-atomic.ts');
 const repo=load('lib/repositories/doseLogs.ts').doseLogsRepository;
 const target=id(20),other=id(21);
 const makeRuntime=()=>createMacro02DeviceAuthorityR5({
  localAccount:async()=>uid,online:()=>connected,readRemote:async()=>{remoteReads++;return enrollment();},
  readDevice:u=>db.table('macro02_device_enrollment').get(u),queue:readMacro02AuthorityQueue,
  readScopedRecord:async(u,s,allowMissing=false)=>{const [row,person]=await Promise.all([db.medicamentos.get(s.medicationId),db.persons.get(s.personId)]);if(person?.user_id!==u)return null;if(allowMissing)return row?null:exactMacro02ValueIdentity({row:null,person:{id:person.id,user_id:person.user_id}});return row?.user_id===u&&row.person_id===s.personId?exactMacro02ValueIdentity({row,person:{id:person.id,user_id:person.user_id}}):null;}
 });
 await db.open();try{
 await db.persons.add({id:pid,user_id:uid,name:'Synthetic',synced:true});
 await db.table('macro02_device_enrollment').add(marker);
 const base={user_id:uid,person_id:pid,nome:'Synthetic',dosagem:'synthetic',tipo_uso:'continuo',status:'ativo',estoque_quantidade:9,estoque_unidade_medida:'comprimido',estoque_unidade_por_dose:1,macro02_stock_managed:true,estoque_ciclo_id:id(7),created_at:stamp,updated_at:stamp,synced:true};
 await db.medicamentos.bulkAdd([{...base,id:mid,synced:false},{...base,id:target},{...base,id:other}]);
 const original={id:id(30),table:'medicamentos',chave:'medicamentos:'+mid,operation:'update',payload:{...base,id:mid,synced:false},created_at:stamp,updated_at:stamp,failed:true,retry_count:5,eligibility_block:'authority'};
 await db.syncQueue.add(original);
 runtime=makeRuntime();
 const s=await runtime.resolve(uid);assert.equal(s.mode,'hold');assert.equal(s.isolated.medicationId,mid);
 const input=(m,h='08:00')=>({personId:pid,medicamentoId:m,data:'2026-11-26',horario:h,status:'ignored',motivo:'nao_realizada',expected:null,onlyIfPending:true,adjustStock:false});
 await assert.rejects(runtime.prepareWrite(uid),/REVIEW_REQUIRED/);
 await assert.rejects(repo.setStatus(input(mid)),/REVIEW_REQUIRED/);
 assert.deepEqual(await db.syncQueue.toArray(),[original]);assert.equal(await db.doseLogs.count(),0);
 connected=false;runtime.invalidate();await assert.rejects(repo.setStatus(input(target)),/REVIEW_REQUIRED/);connected=true;runtime.invalidate();
 remoteState='hold';await assert.rejects(repo.setStatus(input(target)),/REVIEW_REQUIRED/);remoteState='premium';runtime.invalidate();
 const before=await db.medicamentos.get(mid);
 const logId=await repo.setStatus(input(target));
 const log=await db.doseLogs.get(logId);assert(log.ignorado_em);assert.equal(log.synced,false);assert.equal((await db.medicamentos.get(target)).estoque_quantidade,9);
 assert.deepEqual(await db.syncQueue.get(original.id),original);assert.deepEqual(await db.medicamentos.get(mid),before);
 assert.equal(dispatched,1);assert.equal(await db.syncQueue.count(),2);
 db.close();await db.open();runtime=makeRuntime();
 assert.equal((await runtime.resolve(uid)).isolated.medicationId,mid);
 const second=await repo.setStatus(input(other,'09:00'));assert(await db.doseLogs.get(second));
 assert.equal(await db.syncQueue.count(),3);assert.deepEqual(await db.syncQueue.get(original.id),original);
 const rows=await readMacro02AuthorityQueue(),item=rows.find(q=>q.table==='doseLogs'&&q.payload.medicamento_id===target);
 assert(item);assert.equal(await canDispatchIsolatedDoseR5(original,uid,enrollment()),false);
 assert.equal(await canDispatchIsolatedDoseR5(item,uid,enrollment()),true);
 let sends=0;const run=q=>runQueueDispatchR5(q,uid,{readEnrollment:async()=>enrollment(),readAuthorityRows:readMacro02AuthorityQueue,pendingPredecessor:()=>pendingAtomicPredecessor(q),allowIsolatedDose:e=>canDispatchIsolatedDoseR5(q,uid,e),dispatch:async()=>{
  sends++;const i=q.payload.macro02_atomic;return finalizeMacro02Atomic(q,{version:1,operationId:i.operationId,dose:i.after,stock:i.stockAfter,stockRevision:i.stockRevisionAfter,stockReference:i.stockReferenceAfter,deleted:i.after===null});
 }});
 assert.deepEqual(await run(original),{kind:'blocked',reason:'authority'});assert.equal(sends,0);
 assert.deepEqual(await run(item),{kind:'attempted',finalized:true});assert.equal(sends,1);assert.equal((await db.doseLogs.get(logId)).synced,true);
 assert.deepEqual(await db.syncQueue.get(original.id),original);assert.deepEqual(await db.medicamentos.get(mid),before);
 assert.deepEqual(await db.table('macro02_device_enrollment').get(uid),marker);
 // Two independent real stock debits. The review never authorizes its
 // sibling, and one authenticated read covers both concurrent preparations.
 const scope={user_id:uid,person_id:pid},ids=[id(40),id(41)];
 await db.medicamentos.bulkAdd(ids.map((m,n)=>({...base,id:m,estoque_ciclo_id:id(50+n)})));
 const unit={unidade_dose:'tablet',unidade_dose_rotulo:null,fonte_unidade:'declared'};
 const taken=ids.map(m=>({personId:pid,medicamentoId:m,data:'2026-11-26',horario:'12:01',status:'taken',quantidade:1,tomadoEm:'2026-11-26T12:01:00.000Z',requireRegisteredStock:true,automaticStock:true,onlyIfPending:true,expected:null,unit,adjustStock:true}));
 await assert.rejects(repo.prepareCollectiveStatusWave(scope,[taken[0],input(mid)]),/REVIEW_REQUIRED/);
 const priorReads=remoteReads,priorDispatch=dispatched;
 const tickets=await repo.prepareCollectiveStatusWave(scope,taken);
 assert.equal(remoteReads-priorReads,1);
 try{
  for(const [n,t] of tickets.entries()){
   const saved=await repo.setStatus({...taken[n],collectivePreparation:t});
   assert.equal((await db.doseLogs.get(saved)).estoque_movimento.state,'applied');
   assert.equal((await db.medicamentos.get(ids[n])).estoque_quantidade,8);
   await assert.rejects(repo.setStatus({...taken[n],collectivePreparation:t}));
  }
 }finally{repo.releaseCollectiveStatusWave(tickets);}
 assert(dispatched>priorDispatch);
 assert.deepEqual(await db.syncQueue.get(original.id),original);
 assert.deepEqual(await db.medicamentos.get(mid),before);
 assert.equal(await db.syncQueue.count(),4);
 const retry=input(ids[1],'13:01');
 const interrupted=await repo.prepareCollectiveStatusWave(scope,[retry]);
 await db.table('macro02_device_enrollment').put({...marker,generation:3});
 const unchanged=await db.syncQueue.toArray();
 try{await assert.rejects(repo.setStatus({...retry,collectivePreparation:interrupted[0]}));}
 finally{repo.releaseCollectiveStatusWave(interrupted);}
 assert.deepEqual(await db.syncQueue.toArray(),unchanged);
 assert.equal(await db.doseLogs.count(),4);
 await db.table('macro02_device_enrollment').put(marker);
 db.close();await db.open();runtime=makeRuntime();
 assert.deepEqual(await db.syncQueue.get(original.id),original);
 assert.equal((await runtime.resolve(uid)).isolated.medicationId,mid);
 for(const m of ids)assert.equal((await db.medicamentos.get(m)).estoque_quantidade,8);
 console.log('P0_SCOPED_WAVE_STOCK_RESTART_PASS');
 // Real medication repository: two fresh registrations plus edit with
 // existing unrelated atomic siblings, while the historical row remains held.
 const {medicamentosRepository:meds}=load('lib/repositories/medicamentos.ts');
 const {finalizeMacro02MetadataR5}=load('lib/sync/macro02-metadata-r5.ts');
 const created=id(70),created2=id(71);
 const draft={person_id:pid,nome:'Synthetic independent registration',dosagem:'Synthetic',medico:'',tipo_uso:'sos',tipo_receita:'comum',status:'ativo'};
 assert.equal(await meds.create({...draft,id:created}),created);
 assert.equal(await meds.create({...draft,id:created2,nome:'Synthetic independent second'}),created2);
 assert.deepEqual(await db.syncQueue.get(original.id),original);
 const pending=await readMacro02AuthorityQueue(),first=pending.find(q=>q.payload.id===created),secondCreated=pending.find(q=>q.payload.id===created2);
 assert(first?.payload.macro02_metadata&&secondCreated?.payload.macro02_metadata);
 assert.equal(await canDispatchIsolatedDoseR5(first,uid,enrollment()),true);
 assert.equal(incompletePullCandidateR5(first,uid),true);assert.equal(incompletePullCandidateR5(original,uid),false);
 assert.equal(await canDispatchIsolatedDoseR5(first,uid,enrollment(),true),true);
 assert.equal(await canDispatchIsolatedDoseR5(secondCreated,uid,enrollment(),true),true);
 assert.equal(await canDispatchIsolatedDoseR5(first,foreign,enrollment(),true),false);
 const conflict=partitionIsolatedRegistrationR5(pending,uid,epoch);assert(conflict);
 const sameScope={...first,id:id(93)};
 assert.equal(incompletePullClinicalScopeR5(first,[...pending,sameScope],uid,epoch,conflict),null);
 const parent={id:id(94),table:'persons',chave:'persons:'+pid,operation:'update',payload:{id:pid,user_id:uid},created_at:stamp,updated_at:stamp,failed:true,retry_count:5};
 await db.syncQueue.add(parent);
 assert.equal(await canDispatchIsolatedDoseR5(first,uid,enrollment(),true),false);
 assert.equal(await canDispatchIsolatedDoseR5(secondCreated,uid,enrollment(),true),false);
 await db.syncQueue.delete(parent.id); // synthetic fixture only
 assert.equal(await canDispatchIsolatedDoseR5(first,uid,enrollment(),true),true);
 const sendMetadata=q=>runQueueDispatchR5(q,uid,{readEnrollment:async()=>enrollment(),readAuthorityRows:readMacro02AuthorityQueue,pendingPredecessor:async()=>false,requireIsolated:true,allowIsolatedDose:e=>canDispatchIsolatedDoseR5(q,uid,e,true),dispatch:async()=>{
  const i=q.payload.macro02_metadata;return finalizeMacro02MetadataR5(q,{format:'macro02-metadata-ack-r5',account_id:uid,epoch,operation_id:i.operation_id,request:i,committed:true});
 }});
 assert.deepEqual(await sendMetadata(first),{kind:'attempted',finalized:true});
 assert.equal((await db.medicamentos.get(created)).synced,true);
 await meds.update(created,pid,{nome:'Synthetic later edit'});
 const edit=(await readMacro02AuthorityQueue()).find(q=>q.payload.id===created);assert(edit?.payload.macro02_metadata);
 await assert.rejects(meds.update(mid,pid,{nome:'Forbidden blocked edit'}),/REVIEW_REQUIRED/);
 assert.deepEqual(await db.syncQueue.get(original.id),original);assert.deepEqual(await db.medicamentos.get(mid),before);
 db.close();await db.open();runtime=makeRuntime();
 assert.deepEqual(await sendMetadata(secondCreated),{kind:'attempted',finalized:true});
 assert.deepEqual(await sendMetadata(edit),{kind:'attempted',finalized:true});
 assert.equal((await db.medicamentos.get(created)).nome,'Synthetic later edit');assert.equal((await db.medicamentos.get(created)).synced,true);
 assert.deepEqual(await db.syncQueue.get(original.id),original);assert.deepEqual(await db.medicamentos.get(mid),before);
 console.log('P0_SCOPED_REGISTRATION_EDIT_WITH_INDEPENDENT_RECEIPTS_PASS');
 // Synthetic purchase uses the real R6 compound path while the old row and
 // unrelated atomic doses remain pending. Confirm only the exact receipt.
 const {renovacoesRepository:rx}=load('lib/repositories/renovacoes.ts');
 const {compoundFromQueueR6}=load('lib/dose-premium/cutover-compound-r6.ts');
 const {finalizeCompoundR6}=load('lib/sync/macro02-compound-r6.ts');
 const acquisitionMed=id(72),day=new Date().toISOString().slice(0,10);
 await db.medicamentos.add({...base,id:acquisitionMed,nome:'Synthetic acquisition',estoque_ciclo_id:id(73),estoque_data_referencia:day});
 const acquisitionInput={person_id:pid,medicamento_id:acquisitionMed,data:day,data_aquisicao:day,quantidade:3,tipo_aquisicao:'comprado'};
 const receiptId=await rx.create(acquisitionInput,{somenteAquisicao:true});
 const purchase=(await readMacro02AuthorityQueue()).find(q=>compoundFromQueueR6(q)?.stock?.acquisition?.id===receiptId);
 assert(purchase);const compound=compoundFromQueueR6(purchase);
 assert.equal((await db.medicamentos.get(acquisitionMed)).estoque_quantidade,12);
 assert.equal(await canDispatchIsolatedDoseR5(purchase,uid,enrollment()),true);
 assert.equal(await canDispatchIsolatedDoseR5(purchase,uid,enrollment(),true),true);
 const denied=await runQueueDispatchR5(original,uid,{readEnrollment:async()=>enrollment(),readAuthorityRows:readMacro02AuthorityQueue,pendingPredecessor:async()=>false,requireIsolated:true,allowIsolatedDose:async()=>false,dispatch:async()=>{throw Error('UNAUTHORIZED_SEND');}});
 assert.deepEqual(denied,{kind:'blocked',reason:'authority'});assert.deepEqual(await db.syncQueue.get(original.id),original);
 assert.deepEqual(await db.syncQueue.get(original.id),original);
 const ack={format:'macro02-compound-ack-r6',account_id:uid,epoch,operation_id:compound.operation_id,request:compound,committed:true,stock:{version:2,operationId:compound.stock.operationId,stock:compound.stock.stockAfter,stockRevision:compound.stock.stockRevisionAfter,stockReference:compound.stock.stockReferenceAfter,stockSnapshot:compound.stock.afterCount,acquisition:compound.stock.acquisition,medicationPatch:compound.stock.medicationPatch??{},withdrawal:compound.stock.withdrawalAfter??null},metadata:compound.metadata.map(m=>({format:'macro02-metadata-ack-r5',account_id:uid,epoch,operation_id:m.operation_id,request:m,committed:true}))};
 await assert.rejects(finalizeCompoundR6(purchase,{...ack,operation_id:id(99)}));
 assert.deepEqual(await db.syncQueue.get(purchase.id),purchase);
 db.close();await db.open();runtime=makeRuntime();
 assert.deepEqual(await runQueueDispatchR5(purchase,uid,{readEnrollment:async()=>enrollment(),readAuthorityRows:readMacro02AuthorityQueue,pendingPredecessor:()=>pendingAtomicPredecessor(purchase),requireIsolated:true,allowIsolatedDose:e=>canDispatchIsolatedDoseR5(purchase,uid,e,true),dispatch:()=>finalizeCompoundR6(purchase,ack)}),{kind:'attempted',finalized:true});
 assert.equal((await db.renovacoes.get(receiptId)).synced,true);
 assert.equal((await db.medicamentos.get(acquisitionMed)).estoque_quantidade,12);
 assert.deepEqual(await db.syncQueue.get(original.id),original);
 assert.deepEqual(await db.medicamentos.get(mid),before);
 console.log('P0_SCOPED_ACQUISITION_COMPOUND_EXACT_RECEIPT_PASS');
 // Concurrently observed unknown origin must still block every scoped grant.
 const unknown={...original,id:id(31),payload:{...original.payload,user_id:undefined}};
 await db.syncQueue.add(unknown);
 const snapshot=await db.syncQueue.toArray();await assert.rejects(repo.setStatus(input(target,'10:00')),/REVIEW_REQUIRED/);assert.deepEqual(await db.syncQueue.toArray(),snapshot);
 console.log('XXII_P0_ISOLATED_INDEPENDENT_REPOSITORY_DISPATCH_RESTART_PASS');
 }finally{db.close();await db.delete();}
})().catch(e=>{console.error(e.name,e.message);process.exitCode=1;});
