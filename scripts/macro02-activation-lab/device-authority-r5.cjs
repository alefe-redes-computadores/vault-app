'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'../..'),cache=new Map();
function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n)+'.ts'):require(n));return m.exports;}
const {createMacro02DeviceAuthorityR5,selectMacro02DeviceR5,assertMacro02VerifiedMarkerSuccessor}=load('lib/dose-premium/cutover-device-authority-r5.ts');
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,uid=id(1),epoch=id(2);
const active={format:'macro02-enrollment-r3',account_id:uid,state:'premium',epoch,minimum_protocol:3,generation:2};
const marker={format:'macro02-device-r5',account_id:uid,epoch,generation:2,local_sha256:'a'.repeat(64),remote_sha256:'b'.repeat(64)};
const legacy={table:'doseLogs',operation:'update',chave:'dose:legacy',payload:{id:id(3),user_id:uid}};
function fixture(){let state={account:uid,online:true,remote:structuredClone(active),device:structuredClone(marker),queue:[],reads:0};const host={localAccount:async()=>state.account,online:()=>state.online,readRemote:async()=>{state.reads++;return state.remote;},readDevice:async()=>state.device,queue:async()=>state.queue};return {state,host,runtime:createMacro02DeviceAuthorityR5(host)};}
let pass=0;async function test(n,fn){await fn();pass++;console.log('PASS '+n);}
(async()=>{
 await test('only a real queue conflict signals a recheck after sync',async()=>{
  const f=fixture();f.state.queue=[legacy];
  assert.equal((await f.runtime.resolve(uid)).queueBlocked,true);
  await assert.rejects(f.runtime.prepareWrite(uid),/REVIEW_REQUIRED/);
  f.state.queue=[];assert.equal((await f.runtime.resolve(uid)).mode,'premium');
  f.state.device=null;const missing=await f.runtime.resolve(uid);
  assert.equal(missing.mode,'hold');assert.equal(missing.queueBlocked,undefined);
 });
 await test('verified active account actually selects Premium writer',async()=>{const f=fixture(),a=await f.runtime.prepareWrite(uid);assert.equal(a.writer,'premium');assert.equal(a.epoch,epoch);await a.assertCurrent();await a.assertFinalQueue();});
 await test('active epoch persists in simulated new runtime offline',async()=>{const f=fixture();f.state.online=false;const newRuntime=createMacro02DeviceAuthorityR5(f.host);assert.equal((await newRuntime.prepareWrite(uid)).writer,'premium');assert.equal(f.state.reads,0);});
 await test('active account on an unverified device is held',async()=>{const f=fixture();f.state.device=null;await assert.rejects(f.runtime.prepareWrite(uid),/REVIEW_REQUIRED/);});
 await test('offline unknown device is held',async()=>{const f=fixture();f.state.device=null;f.state.online=false;await assert.rejects(f.runtime.prepareWrite(uid),/REVIEW_REQUIRED/);});
 await test('wrong account marker is rejected',async()=>{const f=fixture();f.state.device.account_id=id(4);await assert.rejects(f.runtime.prepareWrite(uid),/DEVICE_SCOPE/);});
 await test('stale epoch or generation cannot write',async()=>{for(const patch of [{epoch:id(5)},{generation:3}]){const f=fixture();Object.assign(f.state.remote,patch);await assert.rejects(f.runtime.prepareWrite(uid),/REVIEW_REQUIRED/);}});
 await test('active device cannot downgrade to legacy',async()=>{const f=fixture();f.state.remote={...active,state:'legacy',epoch:null,generation:3};await assert.rejects(f.runtime.prepareWrite(uid),/REVIEW_REQUIRED/);});
 await test('frozen and held state stops writes',async()=>{for(const state of ['frozen','hold']){const f=fixture();f.state.remote.state=state;await assert.rejects(f.runtime.prepareWrite(uid),/REVIEW_REQUIRED/);}});
 await test('legacy queue conflicts with active account at entry and final check',async()=>{const f=fixture(),a=await f.runtime.prepareWrite(uid);await a.assertCurrent();f.state.queue=[legacy];await assert.rejects(a.assertFinalQueue(),/QUEUE_CONFLICT/);await assert.rejects(f.runtime.prepareWrite(uid),/REVIEW_REQUIRED/);});
 await test('session invalidation and connectivity changes invalidate prepared writer',async()=>{for(const invalidate of [f=>f.runtime.invalidate(),f=>{f.state.online=false;}]){const f=fixture(),a=await f.runtime.prepareWrite(uid);await a.assertCurrent();invalidate(f);await assert.rejects(a.assertFinalQueue(),/DEVICE_CHANGED/);}});
 await test('another local account cannot acquire authority',async()=>{const f=fixture();f.state.account=id(4);await assert.rejects(f.runtime.prepareWrite(uid),/DEVICE_AUTH/);});
 await test('concurrent reads of same account are coalesced',async()=>{const f=fixture();const a=await Promise.all([f.runtime.resolve(uid),f.runtime.resolve(uid)]);assert.equal(f.state.reads,1);assert.deepEqual(a[0],a[1]);});
 await test('legacy online remains available without a device marker',async()=>{const f=fixture();f.state.device=null;f.state.remote={...active,state:'legacy',epoch:null,generation:0};assert.equal((await f.runtime.prepareWrite(uid)).writer,'legacy');f.state.online=false;await assert.rejects(f.runtime.prepareWrite(uid),/REVIEW_REQUIRED/);});
 await test('AU02 exact repeated SIGNED_IN is not session change; renewal and unknown events are',async()=>{const {createMacro02AuthChangeFilter}=load('lib/dose-premium/cutover-auth-lifecycle.ts');const changed=createMacro02AuthChangeFilter(),s={user:{id:uid},access_token:'synthetic-a'};assert.equal(changed('INITIAL_SESSION',s),false);assert.equal(changed('SIGNED_IN',{...s}),false);assert.equal(changed('TOKEN_REFRESHED',{...s,access_token:'synthetic-b'}),true);assert.equal(changed('SIGNED_IN',{...s,access_token:'synthetic-b'}),false);assert.equal(changed('SIGNED_IN',{...s,access_token:'synthetic-c'}),true);assert.equal(changed('SIGNED_OUT',null),true);assert.equal(changed('SIGNED_IN',s),true);assert.equal(changed('USER_UPDATED',s),true);});
 await test('AU02 a witnessed remote hold cannot be erased by switching offline in the same runtime',async()=>{const f=fixture();assert.equal((await f.runtime.prepareWrite(uid)).writer,'premium');f.state.remote={...active,state:'hold'};await assert.rejects(f.runtime.prepareWrite(uid),/REVIEW_REQUIRED/);f.runtime.invalidate();f.state.online=false;await assert.rejects(f.runtime.prepareWrite(uid),/REVIEW_REQUIRED/);f.state.online=true;f.state.remote=structuredClone(active);assert.equal((await f.runtime.prepareWrite(uid)).writer,'premium');});
 await test('AU02 durable negative evidence survives a new runtime and isolates accounts',async()=>{const f=fixture(),denied=new Set();const host={...f.host,offlineDenial:{read:u=>denied.has(u),write:(u,d)=>d?denied.add(u):denied.delete(u)}};const first=createMacro02DeviceAuthorityR5(host);await first.prepareWrite(uid);f.state.remote={...active,generation:3};await assert.rejects(first.prepareWrite(uid),/REVIEW_REQUIRED/);assert.equal(denied.has(uid),true);assert.equal(denied.has(id(4)),false);f.state.online=false;const restarted=createMacro02DeviceAuthorityR5(host);await assert.rejects(restarted.prepareWrite(uid),/REVIEW_REQUIRED/);f.state.online=true;f.state.remote=structuredClone(active);await restarted.prepareWrite(uid);assert.equal(denied.has(uid),false);f.state.online=false;assert.equal((await createMacro02DeviceAuthorityR5(host).prepareWrite(uid)).writer,'premium');});
 await test('AU02 failure to persist denial never grants in the current runtime',async()=>{const f=fixture();const host={...f.host,offlineDenial:{read:()=>true,write:()=>{throw Error('M02_R5_DEVICE_REVIEW_REQUIRED');}}};const r=createMacro02DeviceAuthorityR5(host);f.state.remote={...active,state:'hold'};await assert.rejects(r.prepareWrite(uid),/REVIEW_REQUIRED/);f.state.online=false;await assert.rejects(r.prepareWrite(uid),/REVIEW_REQUIRED/);});
 await test('AU02 witnessed contradiction invalidates already prepared writer even if denial storage fails',async()=>{const f=fixture();let fail=false;const host={...f.host,offlineDenial:{read:()=>false,write:()=>{if(fail)throw Error('M02_R5_DEVICE_REVIEW_REQUIRED');}}};const r=createMacro02DeviceAuthorityR5(host),a=await r.prepareWrite(uid);await a.assertCurrent();fail=true;f.state.remote={...active,state:'hold'};await assert.rejects(r.prepareWrite(uid),/REVIEW_REQUIRED/);await assert.rejects(a.assertFinalQueue(),/DEVICE_CHANGED/);});
 await test('AU02 previously prepared offline writer sees new cross-runtime denial at final check',async()=>{const f=fixture(),denied=new Set();f.state.online=false;const host={...f.host,offlineDenial:{read:u=>denied.has(u),write:(u,d)=>d?denied.add(u):denied.delete(u)}};const r=createMacro02DeviceAuthorityR5(host),a=await r.prepareWrite(uid);await a.assertCurrent();denied.add(uid);await assert.rejects(a.assertFinalQueue(),/DEVICE_CHANGED/);});
 await test('AU02 remote hold survives a queue read failure and restart',async()=>{
  const f=fixture(),denied=new Set();let failQueue=false,readQueue=0;
  const host={...f.host,queue:async()=>{readQueue++;if(failQueue)throw Error('queue unavailable');return f.state.queue;},offlineDenial:{read:u=>denied.has(u),write:(u,d)=>d?denied.add(u):denied.delete(u)}};
  const r=createMacro02DeviceAuthorityR5(host),a=await r.prepareWrite(uid);await a.assertCurrent();
  f.state.remote={...active,state:'hold'};failQueue=true;const before=readQueue;
  await assert.rejects(r.prepareWrite(uid),/REVIEW_REQUIRED/);assert.equal(readQueue,before);assert(denied.has(uid));
  await assert.rejects(a.assertFinalQueue(),/DEVICE_CHANGED/);
  f.state.online=false;failQueue=false;await assert.rejects(createMacro02DeviceAuthorityR5(host).prepareWrite(uid),/REVIEW_REQUIRED/);
 });
 await test('AU02 mismatched generation is durable before queue read or network change',async()=>{
  const f=fixture(),denied=new Set();let failQueue=false;
  const host={...f.host,queue:async()=>{if(failQueue)throw Error('queue unavailable');return f.state.queue;},offlineDenial:{read:u=>denied.has(u),write:(u,d)=>d?denied.add(u):denied.delete(u)}};
  const r=createMacro02DeviceAuthorityR5(host);await r.prepareWrite(uid);f.state.remote={...active,generation:3};failQueue=true;
  await assert.rejects(r.prepareWrite(uid),/REVIEW_REQUIRED/);assert(denied.has(uid));
  f.state.online=false;failQueue=false;await assert.rejects(createMacro02DeviceAuthorityR5(host).prepareWrite(uid),/REVIEW_REQUIRED/);
 });
 await test('AU02 failed device read after authenticated remote observation cannot permit offline restart',async()=>{
  const f=fixture(),denied=new Set();let failDevice=true;
  const host={...f.host,readDevice:async()=>{if(failDevice)throw Error('device unavailable');return f.state.device;},offlineDenial:{read:u=>denied.has(u),write:(u,d)=>d?denied.add(u):denied.delete(u)}};
  await assert.rejects(createMacro02DeviceAuthorityR5(host).prepareWrite(uid),/device unavailable/);assert(denied.has(uid));
  f.state.online=false;failDevice=false;await assert.rejects(createMacro02DeviceAuthorityR5(host).prepareWrite(uid),/REVIEW_REQUIRED/);
 });
 await test('AU03 exact full verification may advance same epoch generation, never downgrade or adopt epoch',async()=>{assert.doesNotThrow(()=>assertMacro02VerifiedMarkerSuccessor(marker,{...marker,generation:3},uid));assert.throws(()=>assertMacro02VerifiedMarkerSuccessor({...marker,generation:3},marker,uid),/NO_DOWNGRADE/);assert.throws(()=>assertMacro02VerifiedMarkerSuccessor(marker,{...marker,epoch:id(9),generation:3},uid),/NO_DOWNGRADE/);const f=fixture();f.state.remote.generation=3;await assert.rejects(f.runtime.prepareWrite(uid),/REVIEW_REQUIRED/);});
 await test('H local intent on verified device never waits for remote transport, final marker and queue still checked',async()=>{
  const f=fixture(),scope={personId:id(6),medicationId:id(7)},host={...f.host,readScopedRecord:async(u,s)=>u===uid&&s.personId===scope.personId&&s.medicationId===scope.medicationId?'scope':null};
  const r=createMacro02DeviceAuthorityR5(host),a=await r.prepareLocalWrite(uid,scope);
  assert.equal(a.localIntent,true);assert.equal(a.epoch,epoch);assert.equal(f.state.reads,0);
  await a.assertCurrent();await a.assertFinalQueue();assert.equal(f.state.reads,0);
  f.state.device={...marker,generation:3};await assert.rejects(a.assertFinalQueue(),/DEVICE_CHANGED/);
 });
 await test('H local route does not clear an authenticated denial, including another runtime',async()=>{
  const f=fixture(),scope={personId:id(6),medicationId:id(7)},denied=new Set();
  const host={...f.host,readScopedRecord:async()=> 'scope',offlineDenial:{read:u=>denied.has(u),write:(u,d)=>d?denied.add(u):denied.delete(u)}};
  const r=createMacro02DeviceAuthorityR5(host),a=await r.prepareLocalWrite(uid,scope);await a.assertCurrent();
  await r.observeAuthenticatedEnrollment(uid,{...active,state:'hold'});
  assert(denied.has(uid));await assert.rejects(a.assertFinalQueue(),/DEVICE_CHANGED/);
  f.state.remote={...active,state:'hold'};await assert.rejects(createMacro02DeviceAuthorityR5(host).prepareLocalWrite(uid,scope),/REVIEW_REQUIRED/);
  f.state.remote=active;await r.resolve(uid);assert.equal(denied.has(uid),false);
  assert.equal((await r.prepareLocalWrite(uid,scope)).localIntent,true);
 });
 await test('H exact scope, unknown marker, queue conflict and local account changes remain fenced',async()=>{
  const f=fixture(),scope={personId:id(6),medicationId:id(7)},host={...f.host,readScopedRecord:async(u,s)=>s.personId===scope.personId?'scope':null};
  const r=createMacro02DeviceAuthorityR5(host);await assert.rejects(r.prepareLocalWrite(uid,{...scope,personId:id(8)}),/SCOPE_CHANGED/);
  const a=await r.prepareLocalWrite(uid,scope);await a.assertCurrent();f.state.queue=[legacy];await assert.rejects(a.assertFinalQueue(),/QUEUE_CONFLICT/);
  await assert.rejects(r.prepareLocalWrite(uid,scope),/REVIEW_REQUIRED/);
  f.state.queue=[];f.state.device=null;await assert.rejects(r.prepareLocalWrite(uid,scope),/REVIEW_REQUIRED/);
  f.state.device=marker;f.state.account=id(9);await assert.rejects(r.prepareLocalWrite(uid,scope),/DEVICE_AUTH/);
 });
 await test('H positive matching observation never clears negative evidence or invalidates a valid local intent',async()=>{
  const f=fixture(),scope={personId:id(6),medicationId:id(7)},denied=new Set();
  const host={...f.host,readScopedRecord:async()=> 'scope',offlineDenial:{read:u=>denied.has(u),write:(u,d)=>d?denied.add(u):denied.delete(u)}};
  const r=createMacro02DeviceAuthorityR5(host),a=await r.prepareLocalWrite(uid,scope);
  await r.resolve(uid);await a.assertCurrent();await a.assertFinalQueue();
  denied.add(uid);await r.observeAuthenticatedEnrollment(uid,active);assert(denied.has(uid));await assert.rejects(a.assertFinalQueue(),/DEVICE_CHANGED/);
 });
 await test('H local presentation and collective preparation share only overlapping local reads',async()=>{
  const f=fixture();let reads=0;
  const host={...f.host,readDevice:async()=>{reads++;return f.state.device;}};
  const r=createMacro02DeviceAuthorityR5(host);
  const [visible,a,b]=await Promise.all([r.resolveLocalPresentation(uid),r.prepareLocalWrite(uid),r.prepareLocalWrite(uid)]);
  assert(visible);assert(a.localIntent&&b.localIntent);assert.equal(reads,1);assert.equal(f.state.reads,0);
  await a.assertCurrent();await a.assertFinalQueue();
  const before=reads;assert(await r.resolveLocalPresentation(uid));assert.equal(reads,before+1);
 });
 await test('H transport outage with a verified marker does not revoke local transaction; auth and integrity failure do',async()=>{
  for(const [failure,allowed] of [['transport',true],['M02_R5_ACCOUNT_CHANGED',false],['M02_ENROLLMENT_SCOPE',false]]){
   const f=fixture(),r=createMacro02DeviceAuthorityR5({...f.host,readRemote:async()=>{throw Error(failure);}}),a=await r.prepareLocalWrite(uid);
   await assert.rejects(r.resolve(uid));if(allowed){await a.assertCurrent();await a.assertFinalQueue();}else await assert.rejects(a.assertCurrent(),/DEVICE_CHANGED/);
  }
 });
 await test('H dispatch authentication contradiction is durable and transport absence is not denial',async()=>{
  const f=fixture(),denied=new Set(),host={...f.host,offlineDenial:{read:u=>denied.has(u),write:(u,d)=>d?denied.add(u):denied.delete(u)}};
  const r=createMacro02DeviceAuthorityR5(host),a=await r.prepareLocalWrite(uid);r.observeEnrollmentFailure(uid,Error('transport'));r.observeEnrollmentFailure(uid,Error('M02_R5_ENROLLMENT_UNAVAILABLE'));assert.equal(denied.has(uid),false);await a.assertCurrent();await a.assertFinalQueue();
  r.observeEnrollmentFailure(uid,Error('M02_R5_ACCOUNT_CHANGED'));assert(denied.has(uid));await assert.rejects(a.assertFinalQueue(),/DEVICE_CHANGED/);f.state.online=false;assert.equal(await createMacro02DeviceAuthorityR5(host).resolveLocalPresentation(uid),false);
 });
 console.log(`M02_ACTIVE_DEVICE_R5_DOUBLES_PASS=${pass}`);
})().catch(e=>{console.error(e);process.exitCode=1;});
