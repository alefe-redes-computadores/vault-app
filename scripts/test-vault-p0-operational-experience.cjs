'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
require('fake-indexeddb/auto');
const {default:Dexie,liveQuery}=require('dexie');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
function load(p,imports={}){const m={exports:{}};new Function('module','exports','require',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>imports[n]??{});return m.exports;}
const uid='00000000-0000-4000-8000-000000000001',pid='00000000-0000-4000-8000-000000000002',other='00000000-0000-4000-8000-000000000003',mid='00000000-0000-4000-8000-000000000004';
async function reactive(){
 const db=new Dexie('p0-reactive-'+Date.now());db.version(1).stores({medicamentos:'id,person_id'});
 await db.medicamentos.bulkPut([{id:mid,user_id:uid,person_id:pid,estoque_quantidade:51},{id:'foreign',user_id:other,person_id:pid,estoque_quantidade:900}]);
 const {readMedicationRowsForOwner,readMedicationRowForOwner}=load('lib/repositories/medicamentos.ts',{'@/lib/db':{db}});
 const seen=[];
 let sub,timer;
 try{
  await new Promise((resolve,reject)=>{
   timer=setTimeout(()=>reject(Error('P14 liveQuery did not observe stock update')),5000);
   sub=liveQuery(()=>readMedicationRowsForOwner(uid,pid)).subscribe({error:reject,next(rows){
    try{assert.equal(rows.length,1);assert.equal(rows[0].id,mid);seen.push(rows[0].estoque_quantidade);
     if(seen.length===1){assert.equal(seen[0],51);db.medicamentos.update(mid,{estoque_quantidade:48}).catch(reject);}
     else if(seen.at(-1)===48)resolve();
    }catch(e){reject(e);}
   }});
  });
  assert.equal((await readMedicationRowForOwner(uid,pid,mid)).estoque_quantidade,48);
  assert.equal(await readMedicationRowForOwner(other,pid,mid),undefined);
  assert.deepEqual(await readMedicationRowsForOwner('',pid),[]);
  assert.equal((await db.medicamentos.get(mid)).estoque_quantidade,48);
 }finally{clearTimeout(timer);sub?.unsubscribe();db.close();await db.delete();}
 console.log('P14 actual Dexie liveQuery: 51 -> 48; owner-scoped read, no second debit');
}
async function enrollment(){
 const authority=load('lib/dose-premium/cutover-enrollment-authority.ts');
 let calls=0,rpcs=0,unsub=0,authUser=uid,listener,fail=false,release;
 let pause=null;
 const supabase={auth:{onAuthStateChange(fn){listener=fn;return {data:{subscription:{unsubscribe(){unsub++;}}}};},async getUser(){calls++;if(fail)throw Error('transport');return {data:{user:{id:authUser}}};}},async rpc(name){assert.equal(name,'vault_macro02_read_enrollment_r5');rpcs++;if(pause)await pause;return {data:{format:'macro02-enrollment-r3',account_id:uid,state:'legacy',epoch:null,minimum_protocol:3,generation:1}};}};
 const {readMacro02EnrollmentR5:readEnrollment}=load('lib/sync/macro02-enrollment-r5.ts',{'@/lib/supabase/client':{supabase},'@/lib/dose-premium/cutover-enrollment-authority':authority,'@/lib/dose-premium/cutover-auth-lifecycle':load('lib/dose-premium/cutover-auth-lifecycle.ts')});
 pause=new Promise(r=>release=r);const first=readEnrollment(uid),second=readEnrollment(uid);assert.equal(first,second);release();await Promise.all([first,second]);pause=null;
 assert.equal(calls,2);assert.equal(rpcs,1);assert.equal(unsub,1);
 await readEnrollment(uid);assert.equal(calls,4);assert.equal(rpcs,2);
 fail=true;await assert.rejects(readEnrollment(uid),/transport/);fail=false;await readEnrollment(uid);
 pause=new Promise(r=>release=r);const interrupted=readEnrollment(uid);
 await Promise.resolve();await Promise.resolve();listener('SIGNED_OUT');release();await assert.rejects(interrupted,/M02_R5_/);pause=null;
 authUser=other;await assert.rejects(readEnrollment(uid),/AUTH/);authUser=uid;await readEnrollment(uid);
 console.log('P16: concurrent read coalesced, completed read never cached, transport failure recoverable, identity change rejected');
}
function recoveryAndDiagnostics(){
 const store=new Map();
 const previous={window:global.window,localStorage:global.localStorage,CustomEvent:global.CustomEvent};
 global.window={dispatchEvent(){}};global.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 global.CustomEvent=class{constructor(type){this.type=type}};
 try{
  const journal=load('lib/medications/creation-recovery.ts'),scope=JSON.stringify([uid,pid]),otherScope=JSON.stringify([other,pid]);
  journal.reserveMedicationCreationPointer(scope,mid);
  assert.equal(journal.readMedicationCreationPointer(scope).id,mid);
  assert.equal(journal.readMedicationCreationPointer(otherScope),null);
  assert.throws(()=>journal.reserveMedicationCreationPointer(scope,other),/cadastro anterior/);
  const restarted=load('lib/medications/creation-recovery.ts');
  assert.equal(restarted.readMedicationCreationPointer(scope).id,mid);
  restarted.clearMedicationCreationPointer(scope,other);
  assert.equal(restarted.readMedicationCreationPointer(scope).id,mid);
  restarted.clearMedicationCreationPointer(scope,mid);
  assert.equal(restarted.readMedicationCreationPointer(scope),null);
  const d=load('lib/sync/diagnostics.ts');
  d.beginPullDiagnostics();d.recordPullTable('fixture',10,false);d.finishPullDiagnostics(uid,{cause:{code:'PGRST003',message:'private test'},result:'failed'});
  d.beginPullDiagnostics();d.recordPullTable('fixture',12,true);d.finishPullDiagnostics(uid);
  assert(d.readOperationEvidence(uid).some(e=>e.operation==='pull'&&e.result==='failed'&&e.reason==='timeout'));
  assert(d.readOperationEvidence(uid).some(e=>e.operation==='pull'&&e.result==='confirmed'));
  assert.equal(d.readOperationEvidence(other).length,0);
  assert(!JSON.stringify(d.readOperationEvidence(uid)).includes('private test'));
  const storage=global.localStorage;global.localStorage={getItem(){throw Error('denied')},setItem(){throw Error('denied')},removeItem(){}};
  d.beginPullDiagnostics();d.recordPullTable('fixture',10,false);d.finishPullDiagnostics(uid);
  assert(d.getPullFailureMessage(),'partial read cannot become green if diagnostic storage fails');
  global.localStorage=storage;
  d.beginPullDiagnostics();d.recordPullTable('first-failure',1,false);
  for(let i=0;i<100;i++)d.recordPullTable('table-'+i,1,true);
  d.finishPullDiagnostics(uid);
  assert.equal(d.getPullFailureCount(d.getPullDiagnostics()),1);
  assert(d.getPullFailureMessage(),'bounded sample cannot erase an earlier table failure');
  d.beginPullDiagnostics();d.finishPullDiagnostics(uid,{cause:Error('transport timeout'),result:'failed'});
  assert(d.getPullFailureMessage(),'fatal read without table metrics cannot become green');
  console.log('P0 recovery pointer survives module restart; account isolation; prior pull failure survives retry and storage-denied partial read stays non-green');
 }finally{Object.assign(global,previous)}
}
(async()=>{await reactive();await enrollment();recoveryAndDiagnostics();
 const sheet=read('app/saude/medicamentos/page.tsx'),startup=read('components/SplashScreen.tsx'),provider=read('components/Providers.tsx'),quick=read('components/saude/QuickDoseModal.tsx'),form=read('app/saude/medicamentos/novo/page.tsx');
 assert(sheet.includes('stockLabel:sheetStock.state')&&sheet.includes('value={reactiveSheet360}'));
 assert(!startup.includes('setTimeout')&&startup.includes('motion-safe:animate-spin')&&/phase\s*===\s*"error"/.test(startup)&&startup.includes('phase === "error" ? "alert" : "status"'));
 assert(provider.includes('phase={!isOnline?"offline":pullError?"error":"cloud"}'));
 assert(quick.includes('Última tomada documentada')&&quick.includes('describeHistoricalDose(lastDocumentedDose)')&&quick.includes('!log.ignorado_em')&&quick.includes('Date.parse(log.tomado_em)<=now'));
 assert(quick.includes('não indica que outra dose seja segura'));
 assert(form.includes('row.synced!==true')&&form.includes('countedCurrentStock:quantidadeEstoqueFinal')&&form.includes('expectedStockCycleSnapshot:captureStockCount(confirmed)')&&form.includes('partialSaveP0?.scope===catalogScopeKey')&&form.includes('reserveMedicationCreationPointer(catalogScopeKey,nextId)')&&form.includes('id:reservedId')&&form.includes('somenteAquisicao:true'));
 console.log('P0_OPERATIONAL_DIRECTED_PASS — IndexedDB emulator and transport doubles; not browser or Android certification');
})().catch(e=>{console.error(e);process.exitCode=1;});
