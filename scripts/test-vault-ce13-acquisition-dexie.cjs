'use strict';
// Actual acquisition repository, Dexie transaction, R6 outbox/transport adapter and Brain.
// Only authentication/authority and remote RPC are synthetic; no live patient or cloud write.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
process.env.TZ='UTC';
require('fake-indexeddb/auto');const Dexie=require('dexie').default;
const db=new Dexie('vault-ce13-acquisition');
const id=n=>'20000000-0000-4000-8000-'+String(n).padStart(12,'0'),uid=id(1),pid=id(2),epoch=id(3),mid=id(4),wid=id(5);
const stores=['persons','medicamentos','renovacoes','retiradas','a1_prescription_links','fornecimentos','fornecimento_ciclos','fornecimento_itens','fornecimento_documentos','farmacias','medicos','locais','syncQueue','doseLogs','tratamentos','registros_saude','consultas','exames','cirurgias','cids','documents','vital_drafts','macro02_device_enrollment'];
db.version(1).stores(Object.fromEntries(stores.map(t=>[t,t==='macro02_device_enrollment'?'account_id':'id,user_id,person_id,[user_id+person_id],renovacao_origem_id,document_id,renovacao_atual_id,ciclo_id,chave,[payload.user_id+payload.person_id+payload.id],[payload.user_id+payload.person_id+payload.medicamento_id]'])));
let failQueue=false,failRemote=false,badAck=false,physicalDeletes=0,rx04Compatible=false;const accepted=new Map();let p0Ledger=null,p0Enrollment=null,p0ReceiptReads=0,p0BeforeReceipt=null;const p0AuthListeners=new Set();
db.syncQueue.hook('creating',()=>{if(failQueue)throw Error('synthetic outbox failure');});
const ack=c=>({format:'macro02-compound-ack-r6',account_id:uid,epoch,operation_id:c.operation_id,request:c,committed:true,stock:c.stock?{version:2,operationId:c.stock.operationId,stock:c.stock.stockAfter,stockRevision:c.stock.stockRevisionAfter,stockReference:c.stock.stockReferenceAfter,stockSnapshot:c.stock.afterCount,acquisition:c.stock.acquisition,medicationPatch:c.stock.medicationPatch??{},withdrawal:c.stock.withdrawalAfter??null}:null,metadata:c.metadata.map(m=>({format:'macro02-metadata-ack-r5',account_id:uid,epoch,operation_id:m.operation_id,request:m,committed:true}))});
const supabase={auth:{onAuthStateChange:f=>{p0AuthListeners.add(f);return {data:{subscription:{unsubscribe(){p0AuthListeners.delete(f)}}}};},getUser:async()=>({data:{user:{id:uid}},error:null}),getSession:async()=>({data:{session:{user:{id:uid},access_token:'synthetic-rx04-token'}},error:null})},rpc(name,args){if(name==='vault_macro02_read_enrollment_r5')return {setHeader:async()=>({data:p0Enrollment,error:null})};if(name==='vault_macro02_read_active_receipts_r7')return {setHeader:()=>({abortSignal:async()=>{p0ReceiptReads++;assert.equal(args.p_epoch,epoch);assert.equal(args.p_ids.length,1);if(p0BeforeReceipt)await p0BeforeReceipt();return {data:structuredClone(p0Ledger),error:null};}})};if(name==='vault_macro02_rx04_contract_v1')return {setHeader:async(k,v)=>{assert.equal(k,'Authorization');assert.equal(v,'Bearer synthetic-rx04-token');return {data:rx04Compatible?{contract:'rx04-current-pointer-v1',account_id:uid}:null,error:rx04Compatible?null:{message:'not installed'}};}};const {p_intent:c}=args;assert.equal(name,'vault_macro02_commit_compound_r6');return {async abortSignal(){if(!accepted.has(c.operation_id))accepted.set(c.operation_id,structuredClone(ack(c)));else assert.deepEqual(accepted.get(c.operation_id).request,c);if(failRemote)throw Error('lost response');const data=structuredClone(accepted.get(c.operation_id));if(badAck)data.operation_id=id(99);return {data,error:null,status:200};}};}};
const cache=new Map();
function load(file){file=path.resolve(file);if(!/\.tsx?$/.test(file))return require(file);if(cache.has(file))return cache.get(file).exports;const m=new Module(file,module);cache.set(file,m);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m.require=name=>{
 if(name==='@/lib/db')return {db};
 if(name==='@/lib/sync/macro02-authority')return {prepareMacro02ClinicalWrite:async()=>({writer:'premium',epoch,assertCurrent:async()=>{},assertFinalQueue:async()=>{}})};
 if(name==='@/lib/supabase/local-auth')return {getLocalFirstAuthUser:async()=>({data:{user:{id:uid}},error:null})};
 if(name==='@/lib/supabase/client')return {supabase};
 if(name==='@/lib/supabase/storage')return {deleteFile:async()=>{physicalDeletes++;return {error:null};}};
 if(name==='@/lib/sync/enfileirarOperacao'){const real=load('lib/sync/enfileirarOperacao.ts');return {...real,enfileirarOperacao:async(...args)=>{return real.enfileirarOperacao(...args);}};}
 if(name.startsWith('@/')||name.startsWith('.')){const base=name.startsWith('@/')?path.resolve(name.slice(2)):path.resolve(path.dirname(file),name);const resolved=[base+'.ts',base+'.tsx',path.join(base,'index.ts'),base].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());if(!resolved)throw Error('Unknown dependency '+name);return load(resolved);}
 return require(name);};m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);return m.exports;}

(async()=>{
 const repo=load('lib/repositories/renovacoes.ts').renovacoesRepository,transport=load('lib/sync/macro02-compound-r6.ts'),{compoundFromQueueR6}=load('lib/dose-premium/cutover-compound-r6.ts'),{loadHealthInsightContext}=load('lib/health-intelligence/context.ts'),{gerarInsightsSaude}=load('lib/health-insights.ts'),{reconcileBrainV5}=load('lib/health-intelligence/brain-v5.ts');
 const day=new Date().toISOString().slice(0,10),at=day+'T00:00:00Z',common={user_id:uid,person_id:pid,created_at:at,updated_at:at,synced:true};
 const med={...common,id:mid,nome:'Medicamento QA',dosagem:'1 unidade QA',status:'ativo',tipo_uso:'continuo',estoque_quantidade:0,estoque_unidade_medida:'comprimidos',estoque_unidade_por_dose:1,estoque_horarios:['08:00'],formato:'comprimido',cores:['#AABBCC'],estoque_ciclo_id:id(8),estoque_data_referencia:day,macro02_stock_managed:true};
 await db.persons.add({id:pid,user_id:uid});await db.medicamentos.add(med);
 // Reproduce the historical coalescing mechanism without a real session.
 {
  const {enfileirarOperacao:enqueue}=load('lib/sync/enfileirarOperacao.ts');
  const sample={...med,id:id(810),document_id:id(811),data_receita:'2026-01-01',proxima_renovacao:'2026-02-01'};
  const put=row=>enqueue('medicamentos','update',row,{dispatchSync:false});
  await db.medicamentos.add(sample);await put(sample);
  const prior=await db.syncQueue.toArray();
  const {document_id,...detached}=sample;
  for(const key of ['document_id','data_receita','proxima_renovacao']){
   const next={...sample};delete next[key];
   await assert.rejects(db.transaction('rw',db.medicamentos,db.syncQueue,async()=>{
    await db.medicamentos.put(next);await put(next);
   }),/documento ou as datas/);
   assert.deepEqual(await db.medicamentos.get(sample.id),sample);
   assert.deepEqual(await db.syncQueue.toArray(),prior);
  }
  await assert.rejects(put({...sample,person_id:id(812)}),/outro contexto/);
  await assert.rejects(put({...sample,user_id:id(813)}),/identidade conflitante/);
  await put({...detached,document_id:undefined});
  assert.equal((await db.syncQueue.get(prior[0].id)).payload.document_id,document_id);
  await db.transaction('rw',db.medicamentos,db.syncQueue,async()=>{
   await db.medicamentos.put(detached);await put({...detached,document_id:null});
  });
  db.close();await db.open();
  await put(detached); // a later edit must not erase the queued clear
  const current=await db.syncQueue.get(prior[0].id);
  assert.equal(current.payload.document_id,null);
  assert.equal(current.payload.data_receita,sample.data_receita);
  assert.equal(current.payload.proxima_renovacao,sample.proxima_renovacao);
  assert.equal((await db.medicamentos.get(sample.id)).document_id,undefined);
  await db.syncQueue.delete(current.id);await db.medicamentos.delete(sample.id);
  console.log('XXIII_HA_SNAPSHOT_SCOPE_NULL_RESTART_PASS');
 }
 if(process.env.VAULT_XXII_INDEPENDENT_FIXTURE==='1'){
 const journal=load('lib/care-continuity/draft-journal.ts'),scope={user_id:uid,person_id:pid},today='2098-01-02',stamp=Date.now();
 const draft={id:id(250),scope,medicationId:mid,day:'2098-01-01',hour:'08:00',status:'reviewed'};
 const empty=await journal.readCareDraftJournal(scope,today,()=>true,stamp);assert.equal(empty.revision,null);
 const rev=await journal.writeCareDraftJournal(scope,today,()=>true,empty.revision,[draft],stamp);
 db.close();await db.open();
 const loaded=await journal.readCareDraftJournal(scope,today,()=>true,stamp+1);
 assert.deepEqual(loaded.drafts,[{...draft,status:'draft'}]);assert.equal(loaded.revision,rev);
 await assert.rejects(journal.writeCareDraftJournal(scope,today,()=>true,null,[],stamp+1));
 await assert.rejects(journal.readCareDraftJournal({...scope,user_id:id(99)},today,()=>true,stamp));
 await assert.rejects(journal.readCareDraftJournal({...scope,person_id:id(99)},today,()=>true,stamp));
 await assert.rejects(journal.writeCareDraftJournal(scope,today,()=>false,rev,[],stamp));
 const expired=await journal.readCareDraftJournal(scope,today,()=>true,stamp+8*86400000);
 assert.equal(expired.expired,true);assert.deepEqual(expired.drafts,[]);
 assert.equal(await db.doseLogs.count(),0);assert.equal(await db.syncQueue.count(),0);
 await journal.writeCareDraftJournal(scope,today,()=>true,rev,[{...draft,status:'persisted',receipt:{id:'synthetic',day:draft.day,hour:draft.hour}}],stamp+2);
 assert.deepEqual((await journal.readCareDraftJournal(scope,today,()=>true,stamp+3)).drafts,[]);
 console.log('XXII_CARE_DRAFT_JOURNAL_REOPEN_SCOPE_CAS_EXPIRY_NO_CLINICAL_WRITE_PASS');
 // Exercise the actual transaction boundary with no fixture clinical authority:
 // the helper is not a writer and must fail without a verified local fact.
 const paused={accountId:uid,personId:pid,medicationId:mid,day:draft.day,hour:draft.hour,now:false,quantity:1,extra:false,reason:'QA',unitChoice:null};
 const freshRev=await journal.writeCareDraftJournal(scope,today,()=>true,rev+1,[{...draft,paused,status:'draft'}],stamp+4);
 const slot={medicationId:mid,day:draft.day,hour:draft.hour},token={id:draft.id,revision:freshRev};
 const fakeId=id(251),consume=()=>journal.consumeCareDraftJournal(token,scope,today,slot,fakeId);
 await assert.rejects(db.transaction('rw',[db.persons,db.table('vital_drafts'),db.doseLogs],consume));
 assert.equal((await journal.readCareDraftJournal(scope,today,()=>true)).drafts.length,1);
 // Synthetic fact in one transaction, then fail: journal and fact both roll back.
 await assert.rejects(db.transaction('rw',[db.persons,db.table('vital_drafts'),db.doseLogs],async()=>{
  await db.doseLogs.add({id:fakeId,...common,medicamento_id:mid,data:draft.day,horario:draft.hour,quantidade:1,tomado_em:draft.day+'T08:00:00Z'});
  await consume();throw Error('QA interruption before commit');
 }),/QA interruption/);
 assert.equal(await db.doseLogs.count(),0);assert.equal((await journal.readCareDraftJournal(scope,today,()=>true)).revision,freshRev);
 // This test is scoped to the journal primitive. The browser exercises the
 // real canonical writer + stock + outbox with its existing isolated ports.
 await journal.writeCareDraftJournal(scope,today,()=>true,freshRev,[],stamp+5);
 console.log('XXII_CARE_DRAFT_CONSUMPTION_ROLLBACK_NO_FACT_PASS');
 // P0 persistent historical binding loss: create exact synthetic stock
 // intent without an epoch from the outset. The marker and enrollment remain
 // unchanged across close/reopen, refusal, positive receipt and local CAS.
 const {parseStockAtomicIntent,atomicQueueKey}=load('lib/dose-premium/atomic-envelope.ts');
 const {captureStockCount}=load('lib/dose-premium/stock-cycle.ts'),{observedStockContext}=load('lib/dose-premium/stock-context.ts');
 const p0Med={...med,id:id(260),estoque_quantidade:10,estoque_ciclo_id:id(261)};
 const p0After={...p0Med,estoque_quantidade:9,estoque_ciclo_id:id(262),updated_at:new Date(Date.parse(at)+3600000).toISOString(),synced:false};
 const p0Scope={user_id:uid,person_id:pid,medicationId:p0Med.id};
 const p0Intent=parseStockAtomicIntent({version:2,mode:'count',operationId:id(263),sequence:1,predecessor:null,stockBefore:observedStockContext(p0Med,p0Scope),stockAfter:observedStockContext(p0After,p0Scope),stockRevisionBefore:p0Med.updated_at,stockRevisionAfter:p0After.updated_at,stockReferenceAfter:day,previous:null,after:null,beforeCount:captureStockCount(p0Med),afterCount:captureStockCount(p0After),acquisition:null,countedCurrentStock:9,initialStockQuantity:null});
 const p0Row={id:id(264),table:'medicamentos',operation:'update',chave:atomicQueueKey(p0Intent),payload:{id:p0Med.id,user_id:uid,person_id:pid,macro02_atomic:p0Intent},created_at:at,updated_at:at,retry_count:0,failed:false,eligibility_block:'authority'};
 const p0Ack={version:2,operationId:p0Intent.operationId,stock:p0Intent.stockAfter,stockRevision:p0Intent.stockRevisionAfter,stockReference:day,stockSnapshot:p0Intent.afterCount,acquisition:null,medicationPatch:{},withdrawal:null};
 p0Enrollment={format:'macro02-enrollment-r3',account_id:uid,state:'premium',epoch,minimum_protocol:3,generation:2};
 const p0Marker={format:'macro02-device-r5',account_id:uid,epoch,generation:2,local_sha256:'a'.repeat(64),remote_sha256:'b'.repeat(64)};
 const {selectMacro02DeviceR5}=load('lib/dose-premium/cutover-device-authority-r5.ts');
 const {recoverCommittedAuthorityIntentR5}=load('lib/sync/macro02-authority-recovery-r5.ts');
 const p0LedgerFor=row=>({account_id:uid,fence_id:'m02-active-receipts-r7:'+uid+':'+epoch,complete:true,rows:[row]});
 const committed={operation_id:p0Intent.operationId,status:'committed',request:p0Intent,ack:p0Ack};
 await db.table('macro02_device_enrollment').put(p0Marker);await db.medicamentos.add(p0After);await db.syncQueue.add(p0Row);db.close();await db.open();
 const currentMode=async()=>selectMacro02DeviceR5({uid,online:true,remote:p0Enrollment,device:p0Marker,queue:await db.syncQueue.toArray()}).mode;
 assert.equal(await currentMode(),'hold');
 const p0Gate=load('lib/sync/queue-dispatch-eligibility-r5.ts');
 const p0Run=async()=>p0Gate.runQueueDispatchR5(await db.syncQueue.get(p0Row.id),uid,{readEnrollment:async()=>p0Enrollment,readAuthorityRows:()=>db.syncQueue.toArray(),pendingPredecessor:async()=>false,dispatch:async()=>{throw Error('recovery must not send')},recoverCommitted:e=>recoverCommittedAuthorityIntentR5(p0Row,uid,e)});
 p0Ledger=p0LedgerFor({operation_id:p0Intent.operationId,status:'absent_at_fence'});
 assert.deepEqual(await p0Run(),{kind:'blocked',reason:'authority'});assert.deepEqual(await db.syncQueue.get(p0Row.id),p0Row);assert.equal(await currentMode(),'hold');
 p0Ledger=p0LedgerFor({...committed,request:{...p0Intent,countedCurrentStock:8}});
 assert.deepEqual(await p0Run(),{kind:'blocked',reason:'authority'});assert.deepEqual(await db.syncQueue.get(p0Row.id),p0Row);
 p0Ledger=p0LedgerFor(committed);
 await db.medicamentos.update(p0Med.id,{estoque_quantidade:8});
 assert.deepEqual(await p0Run(),{kind:'blocked',reason:'authority'});assert.deepEqual(await db.syncQueue.get(p0Row.id),p0Row);
 await db.medicamentos.put(p0After);
 assert.deepEqual(await p0Run(),{kind:'attempted',finalized:true});
 assert.equal(await db.syncQueue.get(p0Row.id),undefined);assert.equal(await currentMode(),'premium');
 assert.deepEqual(await db.medicamentos.get(p0Med.id),{...p0After,synced:true});
 assert.equal(p0ReceiptReads,4);assert.equal(accepted.size,0);assert.equal(p0Enrollment.generation,2);assert.equal(p0Marker.generation,2);
 console.log('XXII_P0_PERSISTENT_UNBOUND_ATOMIC_EXACT_R7_RECEIPT_RECOVERY_NO_REENROLL_NO_REPLAY_PASS');
 // Separate negative replay fixture: exact receipt cannot finalize after a
 // concurrent device marker or auth change, nor without current authorization.
 await db.syncQueue.add(p0Row);await db.medicamentos.put(p0After);
 p0BeforeReceipt=async()=>{await db.table('macro02_device_enrollment').put({...p0Marker,generation:3});};
 assert.deepEqual(await p0Run(),{kind:'blocked',reason:'authority'});assert.deepEqual(await db.syncQueue.get(p0Row.id),p0Row);assert.deepEqual(await db.medicamentos.get(p0Med.id),p0After);
 p0BeforeReceipt=null;assert.deepEqual(await p0Run(),{kind:'blocked',reason:'authority'});assert.equal(p0ReceiptReads,5);
 await db.table('macro02_device_enrollment').put(p0Marker);
 p0BeforeReceipt=async()=>{for(const f of [...p0AuthListeners])f('SIGNED_OUT',null);};
 assert.deepEqual(await p0Run(),{kind:'blocked',reason:'authority'});assert.deepEqual(await db.syncQueue.get(p0Row.id),p0Row);assert.deepEqual(await db.medicamentos.get(p0Med.id),p0After);
 p0BeforeReceipt=null;assert.equal(p0ReceiptReads,6);assert.equal(accepted.size,0);
 // Fixture-only cleanup after verifying refusal; no application reset path.
 await db.syncQueue.delete(p0Row.id);await db.medicamentos.put({...p0After,synced:true});
 console.log('XXII_P0_RECEIPT_MARKER_CAS_AND_AUTH_REVOCATION_PRESERVE_INTENT_PASS');
 // Independent purchase: actual repository + exact R6 envelope/ACK. All rows synthetic.
 const independentMed={...med,id:id(70),nome:'Registro QA independente',tipo_aquisicao:'sus',farmacia:'Local habitual QA',data_retorno_sus:'2098-02-01',estoque_quantidade:10,estoque_ciclo_id:id(71)};
 const independentPlan={...common,id:id(72),medicamento_id:independentMed.id,tipo:'sus',status:'agendada',data:independentMed.data_retorno_sus};
 await db.medicamentos.add(independentMed);await db.retiradas.add(independentPlan);
 const supplyNote=load('lib/health-supply/independent-acquisition.ts');
 const independentInput={person_id:pid,medicamento_id:independentMed.id,data:day,data_aquisicao:day,quantidade:3,tipo_aquisicao:'comprado',preco:5,observacoes:'QA'};
 const independentOpts={somenteAquisicao:true,preservarOrigemPontual:true};
 const queueBeforeIndependent=await db.syncQueue.count();
 failQueue=true;await assert.rejects(repo.create(independentInput,independentOpts),/synthetic outbox failure/);failQueue=false;
 assert.deepEqual(await db.medicamentos.get(independentMed.id),independentMed);assert.deepEqual(await db.retiradas.get(independentPlan.id),independentPlan);assert.equal(await db.syncQueue.count(),queueBeforeIndependent);
 const independentId=await repo.create(independentInput,independentOpts);
 const independentReceipt=await db.renovacoes.get(independentId),savedIndependentMed=await db.medicamentos.get(independentMed.id);
 assert.equal(independentReceipt.tipo_aquisicao,'comprado');assert.equal(independentReceipt.preco,5);assert(supplyNote.hasIndependentAcquisitionDecision(independentReceipt.observacoes));
 assert.equal(savedIndependentMed.estoque_quantidade,13);
 for(const field of supplyNote.HABITUAL_SUPPLY_FIELDS)assert.equal(savedIndependentMed[field],independentMed[field]);
 assert.deepEqual(await db.retiradas.get(independentPlan.id),independentPlan);
 const independentQueue=(await db.syncQueue.toArray()).find(q=>compoundFromQueueR6(q)?.stock?.acquisition?.id===independentId);
 assert(independentQueue);
 const independentCompound=compoundFromQueueR6(independentQueue);
 assert.equal(independentCompound.stock.acquisition.observacoes,independentReceipt.observacoes);
 for(const field of supplyNote.HABITUAL_SUPPLY_FIELDS)assert(!Object.hasOwn(independentCompound.stock.medicationPatch,field));
 const pendingReceipt=await db.renovacoes.get(independentId),pendingRows=await db.syncQueue.toArray();
 const {classifyMacro02QueueEligibilityR5}=load('lib/dose-premium/cutover-active-queue-r5.ts');
 const activeEnrollment={format:'macro02-enrollment-r3',account_id:uid,state:'premium',epoch,minimum_protocol:3,generation:2};
 assert.equal(classifyMacro02QueueEligibilityR5(activeEnrollment,independentQueue,pendingRows,uid),null);
 assert.equal(classifyMacro02QueueEligibilityR5({...activeEnrollment,epoch:id(999)},independentQueue,pendingRows,uid),'authority');
 assert.equal(classifyMacro02QueueEligibilityR5(null,independentQueue,pendingRows,uid),'transport');
 assert.equal(classifyMacro02QueueEligibilityR5(activeEnrollment,independentQueue,[...pendingRows,{...independentQueue,payload:{}}],uid),'ambiguous');
 assert.equal(classifyMacro02QueueEligibilityR5(activeEnrollment,{...independentQueue,payload:{...independentQueue.payload,user_id:undefined}},pendingRows,uid),'ambiguous');
 await assert.rejects(repo.update(independentId,pid,{observacoes:'QA pending edit'}),/M02_RESIDUAL_CLINICAL_PENDING/);
 assert.deepEqual(await db.renovacoes.get(independentId),pendingReceipt);assert.deepEqual(await db.syncQueue.toArray(),pendingRows);
 const {runQueueDispatchR5,recordQueueFailureR5}=load('lib/sync/queue-dispatch-eligibility-r5.ts');
 const dispatchOne=async(current,enrollment)=>runQueueDispatchR5(current,uid,{
  readEnrollment:async()=>enrollment,readAuthorityRows:()=>db.syncQueue.toArray(),
  pendingPredecessor:async()=>false,
  dispatch:async()=>transport.finalizeCompoundR6(current,await transport.sendCompoundR6(current,uid))
 });
 const blocked=await dispatchOne(independentQueue,{...activeEnrollment,epoch:id(999)});
 assert.deepEqual(blocked,{kind:'blocked',reason:'authority'});
 const preserved=await db.syncQueue.get(independentQueue.id);
 assert.deepEqual(preserved.payload,independentQueue.payload);
 assert.equal(preserved.updated_at,independentQueue.updated_at);
 assert.equal(preserved.retry_count,independentQueue.retry_count);
 assert.equal(preserved.eligibility_block,'authority');
 assert.equal(accepted.size,0);
 const {getSyncQueueState}=load('lib/sync/queue-health.ts');
 assert.equal(getSyncQueueState(preserved),'deferred');
 const failure=load('lib/sync/queue-health.ts').buildSyncFailureUpdate(1,'synthetic transport failure');
 await db.syncQueue.update(preserved.id,{payload:{...preserved.payload,qa_revision:'changed'}});
 const superseding=await db.syncQueue.get(preserved.id);
 assert.equal(await recordQueueFailureR5(preserved,failure),false);
 assert.deepEqual(await db.syncQueue.get(preserved.id),superseding);
 await db.syncQueue.put(preserved);
 assert.equal(await recordQueueFailureR5(preserved,failure),true);
 const failedAttempt=await db.syncQueue.get(preserved.id);
 assert.equal(failedAttempt.retry_count,1);assert.equal(failedAttempt.eligibility_block,null);
 assert.deepEqual(failedAttempt.payload,preserved.payload);assert.equal(failedAttempt.updated_at,preserved.updated_at);
 assert.equal(await recordQueueFailureR5(preserved,failure),false,'stale retry must not overwrite new attempt');
 await db.syncQueue.put(preserved);
 console.log('XXII_QUEUE_FAILURE_METADATA_CAS_NO_STALE_RETRY_PASS');
 // Real recovery and UI lifecycle over this one actual Dexie queue row.
 // Only auth/remote snapshot evidence and React mounting ports are synthetic.
 const recoveryHarness=require('./guardian-xxii-one-item-recovery.cjs');
 await recoveryHarness({db,load,uid,epoch,activeEnrollment,dispatchOne,itemId:independentQueue.id});
 assert.equal(accepted.size,1);
 assert.equal(await db.syncQueue.count(),0);
 assert.equal((await db.renovacoes.get(independentId)).synced,true);
 await repo.update(independentId,pid,{observacoes:'QA edited'});
 assert(supplyNote.hasIndependentAcquisitionDecision((await db.renovacoes.get(independentId)).observacoes));
 assert.deepEqual(await db.retiradas.get(independentPlan.id),independentPlan);
 await assert.rejects(repo.update(independentId,pid,{tipo_aquisicao:'sus'}),/independente/);
 console.log('XXII independent supply + R6 synthetic ACK + edit provenance PASS');
 // New isolated case: a private purchase awaiting its exact receipt does not
 // prevent administrative closure of a separate public commitment.
 const editQueue=(await db.syncQueue.toArray()).find(q=>q.payload.macro02_metadata);
 const metaTransport=load('lib/sync/macro02-metadata-r5.ts');
 const ackMetadata=q=>{const i=q.payload.macro02_metadata;return {format:'macro02-metadata-ack-r5',account_id:uid,epoch,operation_id:i.operation_id,request:i,committed:true};};
 assert(editQueue);assert.equal(await metaTransport.finalizeMacro02MetadataR5(editQueue,ackMetadata(editQueue)),true);
 const closureMed={...independentMed,id:id(73),estoque_ciclo_id:id(74)},closurePlan={...independentPlan,id:id(75),medicamento_id:closureMed.id};
 await db.medicamentos.add(closureMed);await db.retiradas.add(closurePlan);
 const closureReceipt=await repo.create({...independentInput,medicamento_id:closureMed.id},independentOpts);
 const closurePurchase=(await db.syncQueue.toArray()).find(q=>compoundFromQueueR6(q)?.stock?.acquisition?.id===closureReceipt);
 assert(closurePurchase);const beforeClosure=await db.medicamentos.get(closureMed.id);
 const withdrawalRepo=load('lib/repositories/retiradas.ts').retiradasRepository;
 // A reschedule that would mutate the pending purchase's medication image
 // remains blocked. No broad same-chain exemption or artificial ACK.
 await assert.rejects(withdrawalRepo.update(closurePlan.id,pid,{data:'2098-02-02'}),/M02_RESIDUAL_CLINICAL_PENDING/);
 assert.deepEqual(await db.retiradas.get(closurePlan.id),closurePlan);assert.deepEqual(await db.medicamentos.get(closureMed.id),beforeClosure);assert.deepEqual(await db.syncQueue.get(closurePurchase.id),closurePurchase);
 // Failed outbox creation cannot close the commitment or alter the purchase.
 failQueue=true;await assert.rejects(withdrawalRepo.update(closurePlan.id,pid,{status:'cancelada',realizada_em:null}),/synthetic outbox failure/);failQueue=false;
 assert.deepEqual(await db.retiradas.get(closurePlan.id),closurePlan);assert.deepEqual(await db.syncQueue.get(closurePurchase.id),closurePurchase);
 await withdrawalRepo.update(closurePlan.id,pid,{status:'cancelada',realizada_em:null});
 const closed=await db.retiradas.get(closurePlan.id),closureQueue=(await db.syncQueue.toArray()).find(q=>q.payload.macro02_metadata);
 assert.equal(closed.status,'cancelada');assert.equal(closed.renovacao_realizada_id,undefined);assert.equal(closed.realizada_em,null);
 assert.deepEqual(await db.medicamentos.get(closureMed.id),beforeClosure);assert.deepEqual(await db.syncQueue.get(closurePurchase.id),closurePurchase);
 assert.equal(closureQueue.payload.macro02_metadata.changes.length,1);assert.equal(closureQueue.payload.macro02_metadata.changes[0].kind,'withdrawal-plan');
 // A completely independent new registration is also not held by the purchase.
 const otherMed={...med,id:id(76),nome:'Synthetic independent registration',estoque_ciclo_id:null,macro02_stock_managed:false};
 const residual=load('lib/sync/macro02-residual-write.ts');
 await residual.runMacro02ResidualWrite({writer:'premium',epoch,assertCurrent:async()=>{}},uid,[db.medicamentos,db.syncQueue],async()=>{
  await db.medicamentos.add({...otherMed,synced:false});await load('lib/sync/enfileirarOperacao.ts').enfileirarOperacao('medicamentos','add',{...otherMed,synced:false},{dispatchSync:false});
 },'medication-create');
 const otherQueue=(await db.syncQueue.toArray()).find(q=>q.payload.id===otherMed.id);assert(otherQueue);
 db.close();await db.open();assert.equal(await db.syncQueue.count(),3);
 assert.equal(await metaTransport.finalizeMacro02MetadataR5(closureQueue,ackMetadata(closureQueue)),true);
 assert.equal(await transport.finalizeCompoundR6(closurePurchase,await transport.sendCompoundR6(closurePurchase,uid)),true);
 assert.equal(await metaTransport.finalizeMacro02MetadataR5(otherQueue,ackMetadata(otherQueue)),true);
 assert.equal(await db.syncQueue.count(),0);assert.equal((await db.retiradas.get(closurePlan.id)).status,'cancelada');assert.equal((await db.medicamentos.get(closureMed.id)).estoque_quantidade,13);
 console.log('H INDEPENDENT ADMINISTRATIVE CLOSURE AND REGISTRATION — REOPEN, ROLLBACK, EXACT LOCAL FINALIZERS PASS');

 return;
 }
 const journal=load('lib/health-documents/prescription-request-rx04.ts'),jscope={user_id:uid,person_id:pid};
 const request={id:id(90),signature:JSON.stringify([mid,med.dosagem,'',day,'','','','qa.pdf','','','renovacao']),returnTo:'/saude/renovacao',file:new File(['synthetic bytes'],'qa.pdf',{type:'application/pdf',lastModified:123})};
 assert.equal(await journal.loadPrescriptionRequestRX04(jscope,()=>true),null);
 await journal.reservePrescriptionRequestRX04(jscope,()=>true,request);
 db.close();await db.open();
 const restored=await journal.loadPrescriptionRequestRX04(jscope,()=>true);
 assert.equal(restored.id,request.id);assert.equal(restored.signature,request.signature);assert.equal(await restored.file.text(),'synthetic bytes');assert.equal(restored.file.name,'qa.pdf');assert.equal(restored.file.lastModified,123);
 await assert.rejects(journal.reservePrescriptionRequestRX04(jscope,()=>true,{...request,id:id(91)}));
 // Same name, size, MIME and modification time is NOT the same attachment.
 const alteredFile=new File(['synthetic byteS'],'qa.pdf',{type:'application/pdf',lastModified:123});
 assert.equal(alteredFile.size,request.file.size);
 await assert.rejects(journal.reservePrescriptionRequestRX04(jscope,()=>true,{...request,file:alteredFile}));
 assert.equal(await (await journal.loadPrescriptionRequestRX04(jscope,()=>true)).file.text(),'synthetic bytes');
 await assert.rejects(journal.loadPrescriptionRequestRX04({...jscope,user_id:id(99)},()=>true));
 await assert.rejects(journal.loadPrescriptionRequestRX04(jscope,()=>false));
 const uploaded={...request,uploadedUrl:'synthetic-private-reference'};
 await journal.reservePrescriptionRequestRX04(jscope,()=>true,uploaded);
 assert.equal((await journal.loadPrescriptionRequestRX04(jscope,()=>true)).uploadedUrl,uploaded.uploadedUrl);
 await assert.rejects(journal.completePrescriptionRequestRX04(jscope,()=>true,id(91)));
 await journal.completePrescriptionRequestRX04(jscope,()=>true,request.id);
 assert.equal(await journal.loadPrescriptionRequestRX04(jscope,()=>true),null);
 const editScope={...jscope,record_id:id(95)},edit={...request,id:id(96),signature:JSON.stringify([mid,med.dosagem,'',day,'','','','qa.pdf',id(95),at,'edit',day,'comprado','','false','','notes','','','false'])};
 await assert.rejects(journal.reservePrescriptionRequestRX04(editScope,()=>true,edit));
 await db.renovacoes.add({...common,id:editScope.record_id,medicamento_id:mid,data:day});
 await journal.reservePrescriptionRequestRX04(editScope,()=>true,edit);
 await assert.rejects(repo.delete(editScope.record_id,pid),/edição interrompida/);
 assert(await db.renovacoes.get(editScope.record_id));assert.equal(await db.syncQueue.count(),0);
 assert.equal(await journal.loadPrescriptionRequestRX04(jscope,()=>true),null);
 db.close();await db.open();
 assert.equal((await journal.loadPrescriptionRequestRX04(editScope,()=>true)).id,edit.id);
 assert.equal(await (await journal.loadPrescriptionRequestRX04(editScope,()=>true)).file.text(),'synthetic bytes');
 assert.equal(await journal.loadPrescriptionRequestRX04({...jscope,record_id:id(97)},()=>true),null);
 await journal.completePrescriptionRequestRX04(editScope,()=>true,edit.id);
 await db.renovacoes.delete(editScope.record_id); // synthetic fixture teardown
 console.log('RX04 local durable request + byte identity + reopen + scope + deletion serialization PASS');
 const genericDocRepo=load('lib/repositories/documents.ts').documentsRepository;
 const genericDoc={id:id(92),person_id:pid,category_id:'saude',type:'receita',title:'Synthetic generic prescription',metadata:{prescription_date:day,dosage:med.dosagem,medicamento_id:mid},attachments:[],is_favorite:false,entidade_tipo:'medicamento',entidade_id:mid};
 const genericBefore=await db.medicamentos.get(mid);
 failQueue=true;await assert.rejects(genericDocRepo.create(genericDoc),/synthetic outbox failure/);failQueue=false;
 assert.equal(await db.documents.get(genericDoc.id),undefined);assert.deepEqual(await db.medicamentos.get(mid),genericBefore);assert.equal(await db.syncQueue.count(),0);
 await genericDocRepo.create(genericDoc);
 assert.equal((await db.medicamentos.get(mid)).document_id,genericDoc.id);
 assert.equal((await db.medicamentos.get(mid)).estoque_quantidade,genericBefore.estoque_quantidade);
 const genericQueue=await db.syncQueue.toArray(),genericMetadata=genericQueue.find(q=>q.payload.macro02_metadata);
 assert.equal(genericQueue.length,2);assert(genericMetadata);assert.equal(genericMetadata.payload.macro02_metadata.changes[0].kind,'medication-metadata');
 const classifiedGeneric=load('lib/dose-premium/cutover-active-queue-r5.ts').countMacro02ActivePending(genericQueue,uid,epoch);
 assert.equal(classifiedGeneric.legacy,0);assert.equal(classifiedGeneric.unclassified,0);
 await assert.rejects(genericDocRepo.delete(genericDoc.id,pid),/vinculado/);assert(await db.documents.get(genericDoc.id));assert.deepEqual(await db.syncQueue.toArray(),genericQueue);
 // A detached local pointer is not proof that a pending canonical preimage
 // no longer references the document. Exercise the actual repository guard.
 const linkedGeneric=await db.medicamentos.get(mid);
 await db.medicamentos.put({...linkedGeneric,document_id:null}); // synthetic fixture only
 await assert.rejects(genericDocRepo.delete(genericDoc.id,pid),/confirmação dos vínculos pendentes/);
 assert(await db.documents.get(genericDoc.id));assert.deepEqual(await db.syncQueue.toArray(),genericQueue);
 await db.medicamentos.put(linkedGeneric);
 console.log('RX04 pending-only document reference deletion guard PASS');
 // Reset this isolated synthetic fixture only; production has no such reset.
 await db.syncQueue.clear();await db.documents.delete(genericDoc.id);await db.medicamentos.put(genericBefore);
 const storedDoc={...genericDoc,id:id(98),type:'outro',entidade_tipo:undefined,entidade_id:undefined,metadata:{},attachments:[{id:id(99),url:'https://synthetic.invalid/storage/v1/object/public/vault-attachments/synthetic/qa.pdf',name:'qa.pdf',type:'pdf',uploaded_at:at}]};
 await genericDocRepo.create(storedDoc);
 const beforeStorageUpdate=await db.documents.get(storedDoc.id);
 failQueue=true;
 // Queue creation for a fresh revision is checked below after isolated ACK simulation.
 failQueue=false;await db.syncQueue.clear();
 failQueue=true;await assert.rejects(genericDocRepo.update(storedDoc.id,pid,{attachments:[]}),/synthetic outbox failure/);failQueue=false;
 assert.deepEqual(await db.documents.get(storedDoc.id),beforeStorageUpdate);
 assert.equal(physicalDeletes,0);
 await genericDocRepo.update(storedDoc.id,pid,{attachments:[]});assert.equal(physicalDeletes,0);
 await assert.rejects(genericDocRepo.delete(storedDoc.id,pid),/confirmação do envio/);
 assert(await db.documents.get(storedDoc.id));assert.equal(physicalDeletes,0);
 await db.syncQueue.clear();await db.documents.update(storedDoc.id,{synced:true}); // isolated confirmed fixture
 await genericDocRepo.delete(storedDoc.id,pid);assert.equal(physicalDeletes,0);
 assert.equal((await db.syncQueue.where('chave').equals('documents:'+storedDoc.id).first()).document_before.id,storedDoc.id);
 await db.syncQueue.clear(); // isolated fixture only
 // Exact ordinary document ACK: use the real Dexie queue/row transaction,
 // preserve newer same-timestamp changes and never clear a mismatched return.
 const docAck=load('lib/sync/document-ack.ts'),ackDoc={...storedDoc,id:id(100)};
 await genericDocRepo.create(ackDoc);
 const queuedDoc=await db.syncQueue.where('chave').equals('documents:'+ackDoc.id).first();
 const localDoc=await db.documents.get(ackDoc.id),remoteDoc=docAck.documentWire(localDoc);
 const host={assertSession:()=>{},transaction:run=>db.transaction('rw',[db.documents,db.syncQueue],run),readQueue:id=>db.syncQueue.get(id),readDocument:id=>db.documents.get(id),hasOtherQueue:async(key,id)=>!!await db.syncQueue.where('chave').equals(key).filter(q=>q.id!==id).first(),markSynced:id=>db.documents.update(id,{synced:true}),deleteQueue:id=>db.syncQueue.delete(id)};
 await assert.rejects(docAck.finalizeDocumentAck(host,queuedDoc,uid,[{...remoteDoc,title:'wrong'}]));
 await assert.rejects(docAck.finalizeDocumentAck(host,queuedDoc,uid,[{...remoteDoc,person_id:id(777)}]));
 await assert.rejects(docAck.finalizeDocumentAck(host,queuedDoc,uid,[]));
 assert(await db.syncQueue.get(queuedDoc.id));assert.equal((await db.documents.get(ackDoc.id)).synced,false);
 await db.documents.update(ackDoc.id,{title:'same timestamp newer content'});
 assert.equal(await docAck.finalizeDocumentAck(host,queuedDoc,uid,[remoteDoc]),false);assert(await db.syncQueue.get(queuedDoc.id));
 await db.documents.put(localDoc);assert.equal(await docAck.finalizeDocumentAck(host,queuedDoc,uid,[remoteDoc]),true);
 assert.equal(await db.syncQueue.get(queuedDoc.id),undefined);assert.equal((await db.documents.get(ackDoc.id)).synced,true);
 const original=await db.documents.get(ackDoc.id);
 await genericDocRepo.update(ackDoc.id,pid,{title:'First edit'});
 const firstEdit=await db.syncQueue.where('chave').equals('documents:'+ackDoc.id).first();
 assert.equal(firstEdit.document_before.title,original.title);
 const pinned={operation:firstEdit.operation,payload:firstEdit.payload};
 await db.syncQueue.update(firstEdit.id,{document_dispatch:pinned});
 await genericDocRepo.update(ackDoc.id,pid,{title:'Second edit'});
 const secondEdit=await db.syncQueue.get(firstEdit.id);
 assert.deepEqual(secondEdit.document_before,firstEdit.document_before);
 assert.equal(secondEdit.payload.title,'Second edit');
 const editReplay=docAck.documentDispatch(secondEdit,uid);
 assert.equal(editReplay.payload.title,'First edit');
 const editReceipt=[docAck.documentWire(editReplay.payload)];
 assert.throws(()=>docAck.documentSuccessor(secondEdit,editReplay,uid,[{...editReceipt[0],title:'other edit'}]));
 assert.throws(()=>docAck.documentSuccessor(secondEdit,editReplay,id(777),editReceipt));
 const successor=docAck.documentSuccessor(secondEdit,editReplay,uid,editReceipt);
 assert.equal(successor.document_before.title,'First edit');
 assert.equal(successor.operation,'update');
 assert.equal(successor.document_dispatch,undefined);
 assert.equal(docAck.documentSuccessor({...secondEdit,payload:editReplay.payload},editReplay,uid,editReceipt),null);
 assert.equal(docAck.documentSuccessor({...secondEdit,operation:'delete'},editReplay,uid,editReceipt).operation,'delete');
 assert.equal(docAck.documentSuccessor({...secondEdit,operation:'add',document_dispatch:{...pinned,operation:'add'}},{...editReplay,operation:'add'},uid,editReceipt).operation,'update');
 assert.equal(await docAck.finalizeDocumentAck(host,firstEdit,uid,[docAck.documentWire(firstEdit.payload)]),false);
 assert(await db.syncQueue.get(firstEdit.id));
 await db.syncQueue.update(secondEdit.id,successor);
 const advanced=await db.syncQueue.get(secondEdit.id);
 assert.equal(advanced.payload.title,'Second edit');
 assert.equal(await docAck.finalizeDocumentAck(host,advanced,uid,[docAck.documentWire(advanced.payload)]),true);
 await db.exames.add({...common,id:id(101),document_id:ackDoc.id});
 const protectedDoc=await db.documents.get(ackDoc.id);
 await assert.rejects(genericDocRepo.update(ackDoc.id,pid,{type:'receita'}),/vinculado/);
 assert.deepEqual(await db.documents.get(ackDoc.id),protectedDoc);
 await assert.rejects(genericDocRepo.delete(ackDoc.id,pid),/vinculado/);
 assert(await db.documents.get(ackDoc.id));await db.exames.delete(id(101));await db.documents.delete(ackDoc.id);
 console.log('RX04 generic document canonical metadata, exact document ACK and referenced-delete + physical attachment preservation PASS');
 // RX04 real repository integration, gated by compatible server contract.
 const pointerMed={...med,id:id(110),document_id:id(111),data_receita:day};
 const pointerRx={...common,id:id(112),medicamento_id:pointerMed.id,document_id:id(111),data:day};
 const pointerDoc={...genericDoc,id:id(113),user_id:uid,metadata:{prescription_date:day,dosage:pointerMed.dosagem,medicamento_id:pointerMed.id},entidade_id:pointerMed.id};
 await db.medicamentos.add(pointerMed);await db.renovacoes.add(pointerRx);
 await db.documents.add({...pointerDoc,id:id(111)});await db.documents.add(pointerDoc);
 const replace={document_id:pointerDoc.id,anexo_url:null};
 await assert.rejects(repo.update(pointerRx.id,pid,replace),/compatibilidade/);
 assert.deepEqual(await db.renovacoes.get(pointerRx.id),pointerRx);assert.deepEqual(await db.medicamentos.get(pointerMed.id),pointerMed);assert.equal(await db.syncQueue.count(),0);
 rx04Compatible=true;
 await db.renovacoes.add({...pointerRx,id:id(114)});
 await assert.rejects(repo.update(pointerRx.id,pid,replace),/mais de uma receita/);await db.renovacoes.delete(id(114));
 failQueue=true;await assert.rejects(repo.update(pointerRx.id,pid,replace),/synthetic outbox failure/);failQueue=false;
 assert.deepEqual(await db.renovacoes.get(pointerRx.id),pointerRx);assert.deepEqual(await db.medicamentos.get(pointerMed.id),pointerMed);
 await repo.update(pointerRx.id,pid,replace);
 const pointerQueue=(await db.syncQueue.toArray())[0].payload.macro02_metadata;
 assert.equal(pointerQueue.changes.length,2);assert.equal(pointerQueue.changes.find(c=>c.table==='medicamentos').after.document_id,pointerDoc.id);
 assert.equal((await db.medicamentos.get(pointerMed.id)).document_id,pointerDoc.id);assert.equal((await db.renovacoes.get(pointerRx.id)).document_id,pointerDoc.id);assert.equal((await db.medicamentos.get(pointerMed.id)).estoque_quantidade,pointerMed.estoque_quantidade);
 assert(await db.documents.get(id(111)));assert(await db.documents.get(pointerDoc.id));
 await db.syncQueue.clear(); // isolated test simulates prior ACK only; real ACK is independently tested
 await repo.update(pointerRx.id,pid,{document_id:null,anexo_url:null});
 assert.equal((await db.medicamentos.get(pointerMed.id)).document_id,null);assert.equal((await db.renovacoes.get(pointerRx.id)).document_id,null);
 await db.syncQueue.clear();await repo.update(pointerRx.id,pid,replace);assert.equal((await db.medicamentos.get(pointerMed.id)).document_id,pointerDoc.id);
 await db.syncQueue.clear();await db.renovacoes.delete(pointerRx.id);await db.medicamentos.delete(pointerMed.id);await db.documents.bulkDelete([id(111),pointerDoc.id]);rx04Compatible=false;
 console.log('RX04 current pointer actual repository + mixed canonical outbox + compatibility refusal + exact rollback + detach/reattach PASS');
 await db.retiradas.add({...common,id:wid,medicamento_id:mid,medicamento_nome:med.nome,medicamento_dosagem:med.dosagem,data:day,tipo:'sus',status:'agendada',reagendamentos:[],a3_location_changes:[]});
 const manufacturer=load('lib/medications/manufacturer-experience.ts'),transition=load('lib/medications/manufacturer-transition-m129.ts');
 const input={person_id:pid,medicamento_id:mid,data:day,data_aquisicao:day,quantidade:45,tipo_aquisicao:'sus',observacoes:manufacturer.attachManufacturerMetadata('Synthetic receipt',{manufacturer:'Aché'})},opts={somenteAquisicao:true,retiradaId:wid,captureManufacturerAppearance:true};
 const insights=async()=>gerarInsightsSaude(await loadHealthInsightContext(pid,day,uid),{asOf:new Date()});
 const stockId='renovacao-estoque-'+mid,find=rows=>rows.find(i=>i.insight_id===stockId);
 const initial=reconcileBrainV5(pid,await insights(),[],new Date().toISOString());assert(find(initial));assert.equal(find(initial).state,'active');
 await assert.rejects(repo.create({...input,data_aquisicao:'9999-01-01'},opts),/futura/);
 failQueue=true;await assert.rejects(repo.create(input,opts),/synthetic outbox failure/);failQueue=false;
 assert.equal(await db.renovacoes.count(),0);assert.equal((await db.medicamentos.get(mid)).estoque_quantidade,0);assert.equal((await db.retiradas.get(wid)).status,'agendada');assert.equal(await db.syncQueue.count(),0);
 const rid=await repo.create(input,opts);assert.equal((await db.medicamentos.get(mid)).estoque_quantidade,45);assert.equal((await db.retiradas.get(wid)).renovacao_realizada_id,rid);
 const initialReceipt=await db.renovacoes.get(rid),visualSnapshot=transition.readManufacturerTransitionM129(initialReceipt.observacoes,rid);
 assert.deepEqual(visualSnapshot.appearanceBefore,{format:'comprimido',colors:['#AABBCC']});assert.equal(visualSnapshot.startedAt,null);assert.equal(visualSnapshot.assessment,'unknown');assert.equal(manufacturer.stripManufacturerMetadata(initialReceipt.observacoes),'Synthetic receipt');
 assert.equal(await repo.create(input,opts),rid);assert.equal(await db.renovacoes.count(),1);assert.equal(await db.syncQueue.count(),1);assert.deepEqual(await db.renovacoes.get(rid),initialReceipt);
 for(const delta of [{lote:'QA-B'},{validade_produto:'2028-01-01'},{preco:9},{observacoes:'different intention'},{anexo_url:'https://synthetic.invalid/other'},{exige_nova_receita:true}]){
  await assert.rejects(repo.create({...input,...delta},opts),/outros dados/);
  assert.deepEqual(await db.renovacoes.get(rid),initialReceipt);assert.equal(await db.renovacoes.count(),1);assert.equal(await db.syncQueue.count(),1);assert.equal((await db.medicamentos.get(mid)).estoque_quantidade,45);
 }
 const continuation=load('lib/medications/acquisition-continuation.ts');
 const receiptInput={id:rid,userId:uid,personId:pid,medicationId:mid,date:day,quantity:45,kind:'sus',manufacturer:'Aché',today:day};
 assert.equal(continuation.acquisitionReceiptReadback(initialReceipt,{...receiptInput,logistics:{lote:null,farmacia_id:null}}).verified,true);
 assert.equal(continuation.acquisitionReceiptReadback(initialReceipt,{...receiptInput,logistics:{farmacia_id:id(42)}}).verified,false);
 const q=(await db.syncQueue.toArray())[0],c=compoundFromQueueR6(q);assert(c);assert.equal(c.stock.stockAfter.balance,45);assert.equal(c.stock.acquisition.observacoes,initialReceipt.observacoes);
 const closed=reconcileBrainV5(pid,await insights(),initial,new Date().toISOString());assert.equal(find(closed).state,'resolved');
 failRemote=true;await assert.rejects(transport.sendCompoundR6(q,uid),/REMOTE_UNAVAILABLE/);failRemote=false;
 assert.equal(accepted.size,1);assert.deepEqual(await db.syncQueue.get(q.id),q);
 badAck=true;await assert.rejects(transport.sendCompoundR6(q,uid),/ACK/);badAck=false;
 assert.equal(await db.syncQueue.count(),1);assert.equal((await db.medicamentos.get(mid)).synced,false);
 const receipt=await transport.sendCompoundR6(q,uid);assert.equal(await transport.finalizeCompoundR6(q,receipt),true);
 assert.equal(await db.syncQueue.count(),0);assert.equal((await db.medicamentos.get(mid)).synced,true);assert.equal((await db.renovacoes.get(rid)).synced,true);assert.equal((await db.retiradas.get(wid)).synced,true);
 assert.equal(await transport.finalizeCompoundR6(q,receipt),false);assert.equal(accepted.size,1);assert.equal((await db.renovacoes.get(rid)).observacoes,initialReceipt.observacoes);
 assert.equal((await db.medicamentos.get(mid)).estoque_quantidade,45);
 assert.equal(find(reconcileBrainV5(pid,await insights(),closed,new Date().toISOString())).state,'resolved');
 // Physical V24 regression: factual acquisition with no legacy medication
 // snapshot, already linked to a completed withdrawal; metadata-only edits
 // must not generate stock movements, change history or reconcile planning.
 const oldAcquisition=await db.renovacoes.get(rid);
 await db.renovacoes.update(rid,{medicamento_nome:null,medicamento_dosagem:null});
 const beforeEdit=await db.renovacoes.get(rid),beforeStock=await db.medicamentos.get(mid),beforeWithdrawal=await db.retiradas.get(wid);
 const notes=manufacturer.mergeManufacturerAcquisitionEditM128(beforeEdit.observacoes,'Synthetic metadata correction',undefined);
 failQueue=true;
 await assert.rejects(repo.update(rid,pid,{observacoes:notes}),/synthetic outbox failure/);
 failQueue=false;
 assert.deepEqual(await db.renovacoes.get(rid),beforeEdit);
 assert.equal(await db.syncQueue.count(),0);
 await assert.rejects(repo.update(rid,id(99),{observacoes:notes}));
 await assert.rejects(repo.update(rid,pid,{observacoes:notes},{expectedRevision:"stale"}),/registro mudou/);
 assert.deepEqual(await db.renovacoes.get(rid),beforeEdit);
 await repo.update(rid,pid,{observacoes:notes,medicamento_id:mid,data:beforeEdit.data,tipo_aquisicao:beforeEdit.tipo_aquisicao,exige_nova_receita:false},{expectedRevision:beforeEdit.updated_at});
 const edited=await db.renovacoes.get(rid);
 assert.equal(edited.observacoes,notes);assert.equal(manufacturer.stripManufacturerMetadata(edited.observacoes),'Synthetic metadata correction');assert.deepEqual(transition.readManufacturerTransitionM129(edited.observacoes,rid),visualSnapshot);
 const withoutEditable=({observacoes,updated_at,synced,...protectedFields})=>protectedFields;
 assert.deepEqual(withoutEditable(edited),withoutEditable(beforeEdit));
 assert.deepEqual(await db.medicamentos.get(mid),beforeStock);
 assert.deepEqual(await db.retiradas.get(wid),beforeWithdrawal);
 const mq=(await db.syncQueue.toArray())[0],intent=mq.payload.macro02_metadata;
 assert.equal(intent.changes.length,1);
 assert.equal(intent.changes[0].kind,'prescription-edit');
 assert.equal(intent.changes[0].after.quantidade,oldAcquisition.quantidade);
 assert.equal(intent.changes[0].after.medicamento_nome,null);
 assert.equal(await db.renovacoes.count(),1);
 console.log('V24 existing acquisition metadata + real Dexie + rollback + outbox + historical links PASS');
 // RX04: actual document repository first, then the canonical R6 receipt.
 const med2={...med,id:id(40),nome:'Receita QA',estoque_quantidade:7,estoque_ciclo_id:id(41)};
 await db.medicamentos.add(med2);
 const docRepo=load('lib/repositories/documents.ts').documentsRepository;
 const docInput={id:id(42),person_id:pid,category_id:'saude',type:'receita',title:'QA only',metadata:{prescription_date:day,dosage:med2.dosagem,medicamento_id:med2.id},attachments:[],is_favorite:false,entidade_tipo:'medicamento',entidade_id:med2.id};
 const beforeDocMed=await db.medicamentos.get(med2.id),beforeDocQueue=await db.syncQueue.count();
 failQueue=true;await assert.rejects(docRepo.create(docInput,{deferPrescriptionPromotion:true}),/synthetic outbox failure/);failQueue=false;
 assert.equal(await db.documents.get(docInput.id),undefined);assert.deepEqual(await db.medicamentos.get(med2.id),beforeDocMed);
 const documentId=await docRepo.create(docInput,{deferPrescriptionPromotion:true});assert.equal(documentId,docInput.id);
 assert.deepEqual(await db.medicamentos.get(med2.id),beforeDocMed);
 assert.equal(await db.syncQueue.count(),beforeDocQueue+1);
 const {countMacro02ActivePending}=load('lib/dose-premium/cutover-active-queue-r5.ts');
 let classified=countMacro02ActivePending(await db.syncQueue.toArray(),uid,epoch);assert.equal(classified.legacy,0);assert.equal(classified.unclassified,0);
 const rxInput={person_id:pid,medicamento_id:med2.id,document_id:documentId,data:day};
 const rxOptions={somenteReceita:true,canonicalPrescriptionDocument:true};
 failQueue=true;await assert.rejects(repo.create(rxInput,rxOptions),/synthetic outbox failure/);failQueue=false;
 assert(await db.documents.get(documentId));assert.deepEqual(await db.medicamentos.get(med2.id),beforeDocMed);
 assert.equal((await db.renovacoes.where('document_id').equals(documentId).toArray()).length,0);
 const rxId=await repo.create(rxInput,rxOptions),rxMed=await db.medicamentos.get(med2.id);
 assert.equal(rxMed.document_id,documentId);assert.equal(rxMed.estoque_quantidade,7);assert.equal(rxMed.estoque_ciclo_id,med2.estoque_ciclo_id);
 const n=await db.syncQueue.count();assert.equal(await repo.create(rxInput,rxOptions),rxId);assert.equal(await db.syncQueue.count(),n);
 assert.equal((await db.renovacoes.where('document_id').equals(documentId).toArray()).length,1);
 const rxCompound=(await db.syncQueue.toArray()).map(compoundFromQueueR6).find(c=>c?.kind==='prescription');
 assert(rxCompound);assert.equal(rxCompound.stock,null);assert.equal(rxCompound.medication_after.document_id,documentId);
 classified=countMacro02ActivePending(await db.syncQueue.toArray(),uid,epoch);assert.equal(classified.legacy,0);assert.equal(classified.unclassified,0);
 await assert.rejects(repo.create({...rxInput,medicamento_id:mid},rxOptions),/documento/);
 const supply=load('lib/repositories/healthSupply.ts').healthSupplyRepository,cycle=id(51),processId=id(52),withdrawal=id(53);
 await db.fornecimento_ciclos.add({...common,id:cycle,processo_id:processId});
 await db.fornecimento_itens.add({...common,id:id(54),ciclo_id:cycle,medicamento_id:med2.id});
 await db.retiradas.add({...common,id:withdrawal,medicamento_id:med2.id,fornecimento_id:processId,fornecimento_ciclo_id:cycle,status:'agendada'});
 const linkStock=await db.medicamentos.get(med2.id),linkWithdrawal=await db.retiradas.get(withdrawal),linkQueue=await db.syncQueue.count();
 failQueue=true;await assert.rejects(supply.linkDocument(pid,cycle,documentId,'receita',withdrawal),/synthetic outbox failure/);failQueue=false;
 assert.equal(await db.fornecimento_documentos.count(),0);assert.equal(await db.syncQueue.count(),linkQueue);
 const link=await supply.linkDocument(pid,cycle,documentId,'receita',withdrawal);
 assert.equal(await supply.linkDocument(pid,cycle,documentId,'receita',withdrawal),link);
 assert.equal(await db.fornecimento_documentos.count(),1);assert.equal(await db.syncQueue.count(),linkQueue+1);
 assert.deepEqual(await db.medicamentos.get(med2.id),linkStock);assert.deepEqual(await db.retiradas.get(withdrawal),linkWithdrawal);
 await db.documents.add({...docInput,id:id(55),user_id:uid,entidade_id:mid});
 await assert.rejects(supply.linkDocument(pid,cycle,id(55),'receita',withdrawal),/outro medicamento/);
 console.log('RX04_DOCUMENT_ONLY_CANONICAL_RECEIPT_IDEMPOTENT_PASS');
 console.log('CE13 real acquisition + Dexie rollback + withdrawal idempotence + R6 lost response/ACK/finalization + actual Brain closure PASS (synthetic remote)');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>db.delete());
