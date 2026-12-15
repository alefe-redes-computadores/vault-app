'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const source=fs.readFileSync('lib/sync/macro02-device-r5.ts','utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const uid='synthetic',epoch='active';
const enrollment={account_id:uid,epoch,state:'premium',generation:3};
const selection={online:true,mode:'hold',enrollment};
const old={epoch,generation:2},current={epoch,generation:3};
async function run({marker=old,saved=null,rows=[],result=selection,owner=uid,remote=enrollment,match=true,receipt=false}={}){
 let reads=0,writes=0,events=0,wakes=0,receiptReads=0;
 const db={table:()=>({get:async()=>marker,put:async()=>writes++}),transaction:async(_,tables,f)=>f(),
  syncQueue:{filter:fn=>({toArray:async()=>rows.filter(fn)})}};
 const simulated={
  '@/lib/db':{db},
  '@/lib/dose-premium/authority-session':{isMacro02AuthorityTable:t=>t==='medicamentos'},
  '@/lib/sync/queue-health':{getSyncQueueRetryState:r=>r.failed?'failed':r.next_retry_at?'deferred':'ready'},
  './macro02-authority-recovery-r5':{recoverCommittedAuthorityIntentR5:async(item,id,e)=>{assert.equal(item,rows[0]);assert.equal(id,uid);assert.equal(e,enrollment);receiptReads++;return receipt;}},
  './macro02-auto-preparation':{readMacro02PrivateStatus:async(id,silent)=>{assert.equal(id,uid);assert(silent);return saved;}},
  '@/lib/sync/macro02-enrollment-r5':{readMacro02EnrollmentR5:async()=>{if(typeof remote==='string')throw Error(remote);return remote}},
  '@/lib/dose-premium/cutover-recovery':{CUTOVER_TABLES:[],cutoverCanonical:JSON.stringify},
  '@/lib/dose-premium/cutover-auth-lifecycle':{createMacro02AuthChangeFilter:()=>()=>false},
  '@/lib/supabase/local-auth':{getLocalFirstAuthUser:async()=>({data:{user:{id:owner}}})},
  '@/lib/supabase/client':{supabase:{auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}}},
   rpc:async()=>{reads++;return {data:{format:'macro02-active-snapshot-r5',account_id:uid,epoch,fence_id:'m02-active-r5:'+uid+':'+epoch}}}}},
  '@/lib/dose-premium/cutover-device-authority-r5':{parseMacro02DeviceR5:v=>v,assertMacro02VerifiedMarkerSuccessor:()=>{}},
  '@/lib/dose-premium/cutover-local-snapshot':{captureMacro02LocalCutover:async()=>({})},
  '@/lib/dose-premium/cutover-storage-codec':{exactMacro02LocalIdentity:JSON.stringify,normalizeMacro02LocalForComparison:v=>v,normalizeMacro02RemoteForComparison:v=>v},
  './macro02-legacy-history':{readAuthenticatedLegacyHistory:async()=>[]},
  '@/lib/dose-premium/cutover-projection-lab':{projectMacro02CutoverLab:()=>({inspection:{localMatchesFence:match,blockers:[],differences:[]}})}
 };
 const win={removeEventListener(){},addEventListener(){},dispatchEvent(e){if(e.type==='sync:process')wakes++;else events++;}};
 const api={};
 new Function('exports','require','navigator','window','document',code)(api,id=>simulated[id]||{},{onLine:true},win,win);
 const [one,two]=await Promise.all([api.recoverKnownDeviceR5(uid,result),api.recoverKnownDeviceR5(uid,result)]);
 assert.equal(one,two);
 if(rows.length&&result===selection&&owner===uid&&marker===old){
  const eligible=rows.some(r=>r.payload?.user_id===uid&&!r.failed&&r.eligibility_block!=='ambiguous');
  await api.recoverKnownDeviceR5(uid,result);assert.equal(wakes,eligible?1:0,'one automatic wake per unchanged queue');
 }
 if(result.queueBlocked&&marker===current&&rows[0]?.failed){await api.recoverKnownDeviceR5(uid,result);assert.equal(receiptReads,1,'one read-only recovery per unchanged failed row');assert.equal(wakes,0,'never rearm failed transport');}
 return [one,reads,writes,events];
}
(async()=>{
 const stop=['stop',0,0,0],verified=['verified',2,1,1];
 assert.deepEqual(await run(),verified);
 for(const remote of ['M02_R5_ENROLLMENT_UNAVAILABLE','M02_R5_DEVICE_LOCAL_CHANGED','M02_R5_DEVICE_REMOTE_CHANGED'])assert.deepEqual(await run({remote}),['transient',0,0,0]);
 for(const remote of ['M02_ENROLLMENT_SCOPE','M02_R5_DEVICE_EPOCH_CHANGED','unknown'])assert.deepEqual(await run({remote}),stop);
 assert.deepEqual(await run({marker:null,saved:{account_id:uid,completed:true,epoch}}),verified);
 assert.deepEqual(await run({match:false}),['stop',1,0,0]);
 assert.deepEqual(await run({marker:null}),['new-device',0,0,0]);
 for(const marker of [{epoch,generation:4},{epoch:'other',generation:2}])assert.deepEqual(await run({marker}),stop);
 for(const diff of [{online:false},{queueBlocked:true},{enrollment:{...enrollment,state:'frozen'}}])
  assert.deepEqual(await run({result:{...selection,...diff}}),stop);
 assert.deepEqual(await run({owner:'other'}),stop);
 assert.deepEqual(await run({remote:{...enrollment,epoch:'changed'}}),stop);
 for(const payload of [{},{user_id:uid}])assert.deepEqual(await run({rows:[{payload}]}),['pending',0,0,0]);
 for(const eligibility_block of ['authority','ambiguous'])assert.deepEqual(await run({rows:[{payload:{user_id:uid},eligibility_block}]}),['pending',0,0,0]);
 const failedRow={id:'synthetic-queue',table:'medicamentos',payload:{user_id:uid},failed:true,eligibility_block:'authority'};
 const blocked={...selection,queueBlocked:true};
 assert.deepEqual(await run({marker:current,result:blocked,rows:[failedRow],receipt:true}),['recovered',0,0,0]);
 assert.deepEqual(await run({marker:current,result:blocked,rows:[failedRow],receipt:false}),['pending',0,0,0]);
 console.log('Known device automatic recovery PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
