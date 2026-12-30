#!/usr/bin/env node
'use strict';
// Extract the exact merged processor branches, not a separately written approximation.
// Transport/database boundaries are doubles. Real CAS and dose adapter suites remain mandatory.
const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require(process.env.VAULT_TYPESCRIPT||'typescript');
const source=fs.readFileSync('hooks/useSyncQueue.ts','utf8');
const sf=ts.createSourceFile('hooks/useSyncQueue.ts',source,ts.ScriptTarget.Latest,true);
assert.equal(sf.parseDiagnostics.length,0);
function decl(name){let found;function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(sf)===name){assert(!found);found=n;}ts.forEachChild(n,visit);}visit(sf);assert(found,name);return found.getText(sf);}
const memoStart=source.indexOf('let cycleEnrollmentPromise:');
const memoEnd=source.indexOf('for (',memoStart);assert(memoStart>0&&memoEnd>memoStart);
const cycleMemo=source.slice(memoStart,memoEnd);
const start=source.indexOf('const outcome=await runQueueDispatchR5(item,authenticatedUser.id,');
const end=source.indexOf('if (\n                    finalized',start);assert(start>0&&end>start);
const actual=source.slice(start,end);
const code=`const ${decl('syncItem')};const ${decl('finalizeQueueItem')};${cycleMemo}return async function(item,result,addLog){for(let once=0;once<1;once++){${actual}return finalized;}return 'deferred';}`;
const js=ts.transpileModule(`function make(ctx:any){const {db,isMacro02Atomic,isMacro02Metadata,sendMacro02Atomic,sendAndFinalizeMacro02AtomicR5,authenticatedUser,pendingAtomicPredecessor,finalizeMacro02Atomic,vitalTable,finalizeTreatmentVisualIntentR03,syncTreatmentVisualIntentR03,requireSupabase,SyncDependencyDeferredError,syncDoseLog,markLocalAsSynced,runQueueDispatchR5,readMacro02EnrollmentR5,readMacro02AuthorityQueue,independentOwner,recoveryChecked}=ctx;${code}}`,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
// Resolve only the new read-only receipt recovery port in this extracted host.
// Real Dexie and exact R7 receipt validation are exercised by the dedicated P0 fixture.
const make=new Function('require',js+'\nreturn make;')(id=>{
 if(id==='@/lib/sync/macro02-device-r5')return {canDispatchIsolatedDoseR5:async()=>false,readMacro02DispatchEnrollmentR5:async uid=>({account_id:uid})}; // extracted fixture has no verified local marker
 if(id==='@/lib/sync/macro02-authority-recovery-r5')return {recoverCommittedAuthorityIntentR5:async(item,uid,enrollment)=>{
  assert.equal(uid,'u');assert.equal(enrollment.account_id,uid);recoveryCalls.push(item.id);
  if(!recoverExact)return false;
  assert.equal(queued.get(item.id),item);queued.delete(item.id);return true;
 }};
 if(id==='@/lib/sync/persistent-authority-recovery-r9')return {recoverBlockedReceiptR9:async()=>false};
 throw Error('unexpected extracted host dependency '+id);
});
// Execute the real extracted gate as well as the actual dispatch body. Only
// authenticated enrollment and local queue storage are fixture ports.
const gateSource=fs.readFileSync('lib/sync/queue-dispatch-eligibility-r5.ts','utf8');
const gateCode=ts.transpileModule(gateSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const gate={};const owner='00000000-0000-4000-8000-000000000001';
const fixtureDb={transaction:async(_mode,_table,run)=>run(),syncQueue:{get:async id=>queued.get(id),update:async(id,patch)=>queued.set(id,{...queued.get(id),...patch})}};
new Function('exports','require',gateCode)(gate,id=>{
 if(id==='@/lib/db')return {db:fixtureDb};
 if(id==='@/lib/dose-premium/authority-session')return {isMacro02AuthorityTable:t=>['doseLogs','medicamentos'].includes(t)};
 if(id==='@/lib/dose-premium/cutover-active-queue-r5')return {classifyMacro02QueueEligibilityR5:(e,item,rows,uid)=>{assert.equal(e.account_id,uid);assert(rows.some(row=>row.id===item.id));return eligibility;}};
 throw Error('unexpected gate dependency '+id);
});
let recoveryCalls=[],recoverExact=false;
let calls=[],mode='ack',parent=null,predecessor=false,eligibility=null,queued=new Map(),ack={version:1,operationId:'exact-dose-receipt'},stockAck={version:2,operationId:'exact-stock-receipt'};
const visual={id:1,table:'tratamento_visual_identity',chave:'tratamento_visual_identity:t',payload:{id:'t',user_id:'u',person_id:'p'},operation:'update',updated_at:'same'};
const dose={id:2,table:'doseLogs',chave:'dose:2',payload:{id:'d',user_id:'u',person_id:'p',macro02_atomic:{version:1}},operation:'update',updated_at:'same'};
const stock={id:3,table:'medicamentos',chave:'stock:3',payload:{id:'m',user_id:'u',person_id:'p',macro02_atomic:{version:2}},operation:'update',updated_at:'same'};
class Deferred extends Error{}
const processItem=make({independentOwner:undefined,recoveryChecked:new Set(),runQueueDispatchR5:gate.runQueueDispatchR5,readMacro02EnrollmentR5:async uid=>({account_id:uid}),readMacro02AuthorityQueue:async()=>[...queued.values()],db:{syncQueue:{where:()=>({equals:()=>({first:async()=>parent})}),get:async id=>queued.get(id),delete:async id=>{calls.push('ordinary-delete');queued.delete(id)}}},authenticatedUser:{id:'u'},isMacro02Metadata:i=>i.payload.macro02_metadata!==undefined,isMacro02Atomic:i=>i.payload.macro02_atomic!==undefined,sendAndFinalizeMacro02AtomicR5:async(i,uid)=>{assert.equal(uid,'u');calls.push(i.table==='doseLogs'?'dose-send':'stock-send');if(mode==='inactive')throw Error('MACRO02_ACCOUNT_NOT_ACTIVATED');if(mode==='wrong-boolean')throw Error('M02_R5_ATOMIC_ACK');calls.push('clinical-finalize');queued.delete(i.id);return true;},vitalTable:()=>false,pendingAtomicPredecessor:async()=>predecessor,requireSupabase:()=>({auth:{getUser:async()=>({data:{user:{id:'u'}},error:null})}}),SyncDependencyDeferredError:Deferred,
 syncTreatmentVisualIntentR03:async i=>{calls.push('visual-send');if(mode==='conflict')throw Error('CAS conflict');if(mode==='ack'){queued.delete(i.id);return true;}return false;},finalizeTreatmentVisualIntentR03:async()=>{calls.push('visual-finalize');return false;},syncDoseLog:async()=>{calls.push('dose-send');if(mode==='inactive')throw Error('MACRO02_ACCOUNT_NOT_ACTIVATED');return mode==='wrong-boolean'?true:ack;},sendMacro02Atomic:async(i,uid)=>{calls.push('stock-send');assert.equal(uid,'u');if(mode==='inactive')throw Error('MACRO02_ACCOUNT_NOT_ACTIVATED');return stockAck;},finalizeMacro02Atomic:async(i,r)=>{calls.push('clinical-finalize');assert.equal(r,i.table==='doseLogs'?ack:stockAck);queued.delete(i.id);return true;},markLocalAsSynced:async()=>{calls.push('ordinary-sync');}});
function reset(){recoveryCalls=[];recoverExact=false;calls=[];mode='ack';parent=null;predecessor=false;eligibility=null;queued=new Map([[1,visual],[2,dose],[3,stock]]);}
const run=item=>processItem(item,{processed:1},()=>{});let count=0;
async function check(label,fn){reset();await fn();count++;console.log('PASS '+label);}
(async()=>{
 await check('CAS ACK finalizes exactly its own intent, never clinical',async()=>{assert.equal(await run(visual),true);assert.deepEqual(calls,['visual-send']);assert(!queued.has(1)&&queued.has(2)&&queued.has(3));});
 await check('CAS false preserves queue and uses CAS-specific recovery',async()=>{mode='false';assert.equal(await run(visual),false);assert.deepEqual(calls,['visual-send','visual-finalize']);assert.equal(queued.size,3);});
 await check('CAS waits for parent creation',async()=>{parent={operation:'add'};await assert.rejects(run(visual),Deferred);assert.equal(queued.size,3);assert.deepEqual(calls,[]);});
 await check('CAS conflict cannot consume dose or stock',async()=>{mode='conflict';await assert.rejects(run(visual),/CAS conflict/);assert.equal(queued.size,3);assert.deepEqual(calls,['visual-send']);});
 await check('dose ACK exact clinical branch',async()=>{assert.equal(await run(dose),true);assert.deepEqual(calls,['dose-send','clinical-finalize']);assert(queued.has(1)&&!queued.has(2)&&queued.has(3));});
 await check('stock ACK exact clinical branch',async()=>{assert.equal(await run(stock),true);assert.deepEqual(calls,['stock-send','clinical-finalize']);assert(queued.has(1)&&queued.has(2)&&!queued.has(3));});
 await check('causal predecessor defers clinical operation only',async()=>{predecessor=true;assert.equal(await run(dose),'deferred');assert.deepEqual(calls,[]);assert.equal(queued.size,3);assert.equal(await run(visual),true);});
 await check('boolean must never acknowledge dose',async()=>{mode='wrong-boolean';await assert.rejects(run(dose),/M02_R5_ATOMIC_ACK/);assert.deepEqual(calls,['dose-send']);assert.equal(queued.size,3);});
 await check('inactive rejects dose and stock, preserving queue; NOT a usable release',async()=>{mode='inactive';await assert.rejects(run(dose),/MACRO02_ACCOUNT_NOT_ACTIVATED/);await assert.rejects(run(stock),/MACRO02_ACCOUNT_NOT_ACTIVATED/);assert.deepEqual(calls,['dose-send','stock-send']);assert.equal(queued.size,3);});
 await check('authority block preserves exact row and never enters transport',async()=>{eligibility='authority';assert.equal(await run(dose),'deferred');assert.deepEqual(calls,[]);assert.equal(queued.size,3);assert.deepEqual(queued.get(dose.id),{...dose,eligibility_block:'authority'});assert.deepEqual(recoveryCalls,[dose.id]);});
 await check('exact committed recovery finalizes its own item without transport',async()=>{eligibility='authority';recoverExact=true;assert.equal(await run(stock),true);assert.deepEqual(recoveryCalls,[stock.id]);assert.deepEqual(calls,[]);assert(queued.has(1)&&queued.has(2)&&!queued.has(3));});
 await check('superseded revision never enters transport',async()=>{queued.set(dose.id,{...dose,updated_at:'newer'});assert.equal(await run(dose),'deferred');assert.deepEqual(calls,[]);assert.equal(queued.get(dose.id).updated_at,'newer');});
 console.log('MACRO02_STABILITY_DISPATCH='+count+'/'+count+' PASS; INACTIVE_RELEASE=BLOCKED_BY_DESIGN');
})().catch(e=>{console.error(e);process.exitCode=1;});
