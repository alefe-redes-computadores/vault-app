// Isolated PG17 evidence + actual Dexie persistence and production finalizers.
// Only network/auth transport is a fixture. Enrollment is never changed.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
require('fake-indexeddb/auto');
const {Dexie}=require('dexie');
const dir=process.argv[2];if(!dir)throw Error('isolated PG17 evidence required');
const read=name=>JSON.parse(fs.readFileSync(path.join(dir,name+'.json'),'utf8'));
const intent=read('v51-dose'),enrollment=Object.freeze(read('p0-enrollment')),ledger=read('p0-ledger'),absent=read('p0-absent');
const uid=intent.stockBefore.user_id,epoch=enrollment.epoch,scope=intent.stockAfter,person=scope.person_id;
assert.equal(enrollment.account_id,uid);assert.equal(enrollment.state,'premium');assert.equal(ledger.rows[0].status,'committed');
const enrollmentIdentity=JSON.stringify(enrollment);
const db=new Dexie('vault-p0-persistent-'+Date.now());
db.version(1).stores({syncQueue:'id,chave,table,[payload.user_id+payload.person_id+payload.id],[payload.user_id+payload.person_id+payload.medicamento_id]',medicamentos:'id',doseLogs:'id',persons:'id',renovacoes:'id',retiradas:'id',fornecimento_ciclos:'id',fornecimento_itens:'id,ciclo_id',macro02_device_enrollment:'account_id'});
const marker={format:'macro02-device-r5',account_id:uid,epoch,generation:enrollment.generation,local_sha256:'a'.repeat(64),remote_sha256:'b'.repeat(64)};
const session={user:{id:uid},access_token:'synthetic-p0-token'};
const listeners=new Set();let response=ledger,mode='normal',reads=0;
const supabase={auth:{getSession:async()=>({data:{session},error:null}),getUser:async()=>({data:{user:session.user},error:null}),onAuthStateChange(cb){listeners.add(cb);cb('INITIAL_SESSION',session);return {data:{subscription:{unsubscribe(){listeners.delete(cb)}}}};}},rpc(name,args){
 if(name==='vault_macro02_read_enrollment_r5')return {setHeader(k,v){assert.equal(v,'Bearer '+session.access_token);return Promise.resolve({data:enrollment,error:null});}};
 if(name==='vault_macro02_read_active_receipts_r7')return {setHeader(k,v){assert.equal(v,'Bearer '+session.access_token);return {abortSignal:async()=>{reads++;assert.equal(args.p_epoch,epoch);assert.deepEqual(args.p_ids,[response.rows[0].operation_id]);if(mode==='session')for(const cb of [...listeners])cb('SIGNED_OUT',null);return {data:structuredClone(response),error:null};}};}};
 throw Error('unexpected RPC (mutation forbidden): '+name);
}};
const root=path.resolve(__dirname,'..'),cache=new Map();let testAuthority;
function load(rel){const filename=path.resolve(root,rel);if(cache.has(filename))return cache.get(filename).exports;const mod=new Module(filename,module);cache.set(filename,mod);mod.filename=filename;mod.paths=Module._nodeModulePaths(path.dirname(filename));const req=mod.require.bind(mod);mod.require=id=>{
 if(id==='@/lib/db')return {db};
 if(id==='@/lib/sync/macro02-authority')return {prepareMacro02ClinicalWrite:uid=>testAuthority.prepareWrite(uid)};
 if(id==='@/lib/supabase/client')return {supabase};
 if(id==='@/lib/supabase/local-auth')return {getLocalFirstAuthUser:async()=>({data:{user:session.user},error:null})};
 if(id==='@/lib/sync/macro02-atomic')return load('lib/sync/macro02-atomic.ts');
 if(id.startsWith('@/')||id.startsWith('.')){const base=id.startsWith('@/')?path.join(root,id.slice(2)):path.resolve(path.dirname(filename),id);for(const f of [base,base+'.ts',base+'.tsx',path.join(base,'index.ts')])if(fs.existsSync(f)&&fs.statSync(f).isFile())return f.endsWith('.json')?{__esModule:true,default:JSON.parse(fs.readFileSync(f,'utf8'))}:load(f);}
 return req(id);
};mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename);return mod.exports;}
const {atomicQueueKey}=load('lib/dose-premium/atomic-envelope.ts');
const {recoverBlockedReceiptR9}=load('lib/sync/persistent-authority-recovery-r9.ts');
const {verifyPersistentReceiptR9}=load('lib/dose-premium/persistent-authority-recovery-r9.ts');
const {readMacro02EnrollmentR5}=load('lib/sync/macro02-enrollment-r5.ts');
const {createMacro02DeviceAuthorityR5}=load('lib/dose-premium/cutover-device-authority-r5.ts');
const {runQueueDispatchR5}=load('lib/sync/queue-dispatch-eligibility-r5.ts');
const {readMacro02AuthorityQueue}=load('lib/sync/macro02-authority-queue.ts');
const item={id:'00000000-0000-4000-8000-000000009901',chave:atomicQueueKey(intent),table:'doseLogs',operation:'update',payload:{...intent.after,macro02_atomic:intent},created_at:intent.stockRevisionAfter,updated_at:intent.stockRevisionAfter,retry_count:0,failed:false,eligibility_block:'authority'};
const dose={...intent.after,synced:false},med={id:scope.medicationId,user_id:uid,person_id:person,estoque_ciclo_id:scope.basis,estoque_unidade_medida:'comprimido',estoque_quantidade:scope.balance,updated_at:intent.stockRevisionAfter,synced:false};
async function reset(row=item,medicine=med){await db.transaction('rw',db.tables,async()=>{for(const t of db.tables)await t.clear();await db.persons.put({id:person,user_id:uid});await db.medicamentos.put(medicine);await db.doseLogs.put(dose);await db.syncQueue.put(row);await db.macro02_device_enrollment.put(marker);});response=ledger;mode='normal';}
const snapshot=async()=>Promise.all(db.tables.map(t=>t.toArray()));
async function rejectCase(label,row=item,medicine=med,reply=ledger,fault='normal'){await reset(row,medicine);response=reply;mode=fault;const before=await snapshot();assert.equal(await recoverBlockedReceiptR9(row,uid,enrollment),false,label);assert.deepEqual(await snapshot(),before,label+' changed persistent data');assert.equal(listeners.size,0);}
(async()=>{
 await reset();
 await db.close();await db.open();assert.deepEqual(await db.syncQueue.get(item.id),item);
 const authority=testAuthority=createMacro02DeviceAuthorityR5({localAccount:async()=>uid,online:()=>true,readRemote:readMacro02EnrollmentR5,readDevice:id=>db.macro02_device_enrollment.get(id),queue:readMacro02AuthorityQueue});
 assert.equal((await authority.resolve(uid)).mode,'hold');await assert.rejects(()=>authority.prepareWrite(uid),/REVIEW_REQUIRED/);
 assert.equal(verifyPersistentReceiptR9(item,uid,enrollment,ledger).kind,'committed');
 const outcome=await runQueueDispatchR5(item,uid,{readEnrollment:()=>readMacro02EnrollmentR5(uid),readAuthorityRows:readMacro02AuthorityQueue,pendingPredecessor:async()=>{throw Error('unexpected dispatch');},recoverBlocked:e=>recoverBlockedReceiptR9(item,uid,e),dispatch:async()=>{throw Error('unexpected dispatch');}});
 assert.deepEqual(outcome,{kind:'attempted',finalized:true});
 assert.equal(await db.syncQueue.count(),0);assert.deepEqual(await db.doseLogs.get(dose.id),{...dose,synced:true});assert.deepEqual(await db.medicamentos.get(med.id),{...med,synced:true});assert.deepEqual(await db.macro02_device_enrollment.get(uid),marker);
 assert.equal((await authority.resolve(uid)).mode,'premium');await (await authority.prepareWrite(uid)).assertFinalQueue();
 assert.equal(JSON.stringify(enrollment),enrollmentIdentity);
 console.log('P0_PERSISTENT_SAME_ENROLLMENT_PG17_DEXIE_RECOVERY_PASS');
 // Actual producer previously wrote a legacy row without asking Macro02.
 // Use the same authority instance, real Dexie transaction and canonical staging.
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const common={user_id:uid,person_id:person,created_at:'2026-11-26T12:00:00Z',updated_at:'2026-11-26T12:00:00Z',synced:true};
 const withdrawal={...common,id:id(9911),medicamento_id:med.id,data:'2026-12-26',tipo:'sus',status:'agendada'};
 const cycle={...common,id:id(9912),processo_id:id(9913)};
 await db.retiradas.put(withdrawal);await db.fornecimento_ciclos.put(cycle);await db.fornecimento_itens.put({...common,id:id(9914),ciclo_id:cycle.id,medicamento_id:med.id});
 const supply=load('lib/repositories/healthSupply.ts').healthSupplyRepository;
 const beforeLink=await snapshot();
 const fail=()=>{throw Error('synthetic P0 outbox interruption');};
 db.syncQueue.hook('creating',fail);
 try{await assert.rejects(supply.linkWithdrawal(person,withdrawal.id,cycle.id),/synthetic P0 outbox interruption/);}finally{db.syncQueue.hook('creating').unsubscribe(fail);}
 assert.deepEqual(await snapshot(),beforeLink);
 await supply.linkWithdrawal(person,withdrawal.id,cycle.id);
 const generated=await db.syncQueue.toArray();assert.equal(generated.length,1);
 const {countMacro02ActivePending}=load('lib/dose-premium/cutover-active-queue-r5.ts');
 assert.deepEqual(countMacro02ActivePending(generated,uid,epoch),{legacy:0,premium:1,unclassified:0});
 const metadata=generated[0].payload.macro02_metadata;assert.equal(metadata.epoch,epoch);assert.equal(metadata.changes.length,1);assert.equal(metadata.changes[0].kind,'withdrawal-plan');assert.equal(metadata.changes[0].before.fornecimento_id,null);assert.equal(metadata.changes[0].after.fornecimento_id,cycle.processo_id);assert.equal(metadata.changes[0].after.fornecimento_ciclo_id,cycle.id);
 assert.deepEqual(await db.medicamentos.get(med.id),{...med,synced:true});assert.deepEqual(await db.doseLogs.get(dose.id),{...dose,synced:true});assert.deepEqual(await db.macro02_device_enrollment.get(uid),marker);
 assert.equal((await authority.resolve(uid)).mode,'premium');
 console.log('P0_SUPPLY_PRODUCER_CANONICAL_OUTBOX_ROLLBACK_PASS');

 const different={...item,payload:{...item.payload,macro02_epoch:'00000000-0000-4000-8000-000000009998'}};
 await rejectCase('explicit different epoch',different);
 await rejectCase('invalid epoch',{...item,payload:{...item.payload,macro02_epoch:null}});
 const noIntent={...intent,operationId:absent.rows[0].operation_id};
 const absentItem={...item,chave:atomicQueueKey(noIntent),payload:{...item.payload,macro02_atomic:noIntent}};
 assert.equal(verifyPersistentReceiptR9(absentItem,uid,enrollment,absent).kind,'absent');
 await rejectCase('actual absent ledger',absentItem,med,absent);
 const wrong=structuredClone(ledger);wrong.rows[0].request={...intent,delta:999};await rejectCase('different request',item,med,wrong);
 const malformed=structuredClone(ledger);delete malformed.rows[0].request;await rejectCase('malformed request',item,med,malformed);
 await rejectCase('session invalidated',item,med,ledger,'session');
 await rejectCase('local stock changed',item,{...med,estoque_quantidade:999});
 await reset({...item,updated_at:'2030-01-01T00:00:00Z'});const changed=await snapshot();assert.equal(await recoverBlockedReceiptR9(item,uid,enrollment),false);assert.deepEqual(await snapshot(),changed);
 assert(reads>0);assert.equal(JSON.stringify(enrollment),enrollmentIdentity);
 console.log('P0_NEGATIVE_PRESERVATION_PASS');
})().finally(()=>db.delete()).catch(e=>{console.error(e);process.exitCode=1;});
