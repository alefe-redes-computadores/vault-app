#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const source=fs.readFileSync(path.join(__dirname,'../hooks/useMacro02ModeR5.ts'),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
assert.equal(compiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
const filterModule={exports:{}};
new Function('module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../lib/dose-premium/cutover-auth-lifecycle.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(filterModule,filterModule.exports);
function harness(recoveryOutcome='stop',initialLocal){
 let local=initialLocal;
 let user={id:'a'},loading=false,enabled=true,value=null,effect,cleanup,previous=[],nextId=0,calls=[],observed=null;
 const timers=new Map(),listeners=new Map(),docListeners=new Map(),auth=new Set();
 const eventTarget=(map)=>({addEventListener:(e,f)=>{if(!map.has(e))map.set(e,new Set());map.get(e).add(f);},removeEventListener:(e,f)=>map.get(e)?.delete(f)});
 const win={...eventTarget(listeners),setTimeout:f=>{const n=++nextId;timers.set(n,f);return n;},clearTimeout:n=>timers.delete(n)};
 const doc={...eventTarget(docListeners),visibilityState:'visible'};
 const react={useState:()=>[value,v=>{value=v;}],useEffect:(fn,deps)=>{if(deps.some((d,i)=>d!==previous[i])||deps.length!==previous.length){effect=fn;previous=deps;}}};
 const deps={'@/lib/dose-premium/cutover-auth-lifecycle':filterModule.exports,'react':react,'@/hooks/useAuth':{useAuth:()=>({user,loading})},'@/lib/supabase/client':{supabase:{auth:{onAuthStateChange:f=>{auth.add(f);return {data:{subscription:{unsubscribe:()=>auth.delete(f)}}};}}}},'@/lib/sync/macro02-device-r5':{recoverKnownDeviceR5:async()=>recoveryOutcome,getObservedMacro02UIMode:uid=>observed?.uid===uid?observed.mode:null,rememberMacro02UIMode:(uid,mode)=>{observed=mode==='premium'||mode==='legacy'?{uid,mode}:null;},macro02DeviceAuthorityR5:()=>({...(initialLocal===undefined?{}:{resolveLocalPresentation:async()=>local}),resolve:uid=>new Promise((resolve,reject)=>calls.push({uid,resolve,reject}))})}};
 const mod={exports:{}};new Function('require','module','exports','window','document',compiled.outputText)(n=>{assert.ok(deps[n],n);return deps[n];},mod,mod.exports,win,doc);
 const render=(details=false)=>{const mode=details?mod.exports.useMacro02AuthorityStatusR5(enabled):mod.exports.useMacro02ModeR5(enabled);if(effect){cleanup?.();const next=effect;effect=null;cleanup=next();}return mode;};
 const tick=()=>{const batch=[...timers.values()];timers.clear();batch.forEach(f=>f());};
 const emit=(map,e)=>[...(map.get(e)||[])].forEach(f=>f());
 return {render,tick,calls,timers,auth,doc,emit:e=>{if(e==='vault:macro02-device')observed=null;emit(listeners,e);},visibility:v=>{doc.visibilityState=v;emit(docListeners,'visibilitychange');},setUser:id=>{user=id?{id}:null;},setLocal:v=>{local=v;},setLoading:v=>{loading=v;},setEnabled:v=>{enabled=v;},dispose:()=>cleanup?.()};
}
const settle=async()=>{await Promise.resolve();await Promise.resolve();};
(async()=>{
 const known=harness('stop',true);known.render();known.tick();await settle();await settle();assert.deepEqual(known.render(true),{mode:'premium',reason:'local'});
 known.calls[0].reject(Error('transport'));await settle();await settle();assert.deepEqual(known.render(true),{mode:'premium',reason:'local'});known.tick();await settle();known.setLocal(false);known.emit('vault:macro02-local-denial');known.tick();known.calls.at(-1).resolve({mode:'hold',online:true,enrollment:{state:'hold'}});await settle();await settle();assert.deepEqual(known.render(true),{mode:'hold',reason:'denied'});known.dispose();
 const queue=harness();
 queue.render();queue.tick();
 queue.calls[0].resolve({mode:'hold',queueBlocked:true});await settle();
 assert.equal(queue.render(),'hold');
 queue.emit('sync:end');queue.emit('sync:end');queue.tick();
 assert.equal(queue.calls.length,2);assert.equal(queue.render(),'checking');
 queue.calls[1].resolve({mode:'premium'});await settle();
 assert.equal(queue.render(),'premium');
 queue.emit('sync:end');queue.tick();assert.equal(queue.calls.length,2);
 queue.emit('pageshow');queue.tick();queue.emit('sync:end');
 queue.calls[2].resolve({mode:'hold',queueBlocked:true});await settle();queue.tick();
 assert.equal(queue.calls.length,4);
 queue.calls[3].resolve({mode:'hold'});await settle();
 queue.emit('sync:end');queue.tick();assert.equal(queue.calls.length,4);assert.equal(queue.render(),'hold');
 queue.dispose();
 // An ACK may land during the catch-up read itself. Previously the
 // one-shot transport retry flag suppressed this second material event.
 const consecutive=harness();
 consecutive.render();consecutive.tick();
 consecutive.emit('sync:end');
 consecutive.calls[0].resolve({mode:'hold',queueBlocked:true});await settle();consecutive.tick();
 assert.equal(consecutive.calls.length,2);
 consecutive.emit('sync:end');
 consecutive.calls[1].resolve({mode:'hold',queueBlocked:true});await settle();consecutive.tick();
 assert.equal(consecutive.calls.length,3);
 consecutive.calls[2].resolve({mode:'premium'});await settle();
 assert.equal(consecutive.render(),'premium');
 consecutive.emit('sync:end');consecutive.tick();assert.equal(consecutive.calls.length,3);
 consecutive.dispose();
 for(const recovered of [true,false]){
  const t=harness('transient');t.render();t.tick();
  const old={mode:'hold',online:true,enrollment:{state:'premium'}};
  t.calls[0].resolve(old);await settle();await settle();t.tick();assert.equal(t.calls.length,2);
  t.calls[1].resolve(recovered?{mode:'premium'}:old);await settle();await settle();t.tick();
  assert.equal(t.calls.length,2);assert.equal(t.render(),recovered?'premium':'unavailable');t.dispose();
 }
 const receiptRecovery=harness('recovered');receiptRecovery.render();receiptRecovery.tick();receiptRecovery.calls[0].resolve({mode:'hold',online:true,queueBlocked:true,enrollment:{state:'premium'}});await settle();await settle();receiptRecovery.tick();assert.equal(receiptRecovery.calls.length,2);assert.equal(receiptRecovery.render(),'checking');receiptRecovery.calls[1].resolve({mode:'premium'});await settle();assert.equal(receiptRecovery.render(),'premium');receiptRecovery.dispose();
 const verifiedRecovery=harness('verified');verifiedRecovery.render();verifiedRecovery.tick();verifiedRecovery.calls[0].resolve({mode:'hold',online:true,enrollment:{state:'premium'}});await settle();await settle();verifiedRecovery.tick();assert.equal(verifiedRecovery.calls.length,2);assert.equal(verifiedRecovery.render(),'checking');verifiedRecovery.calls[1].resolve({mode:'premium'});await settle();assert.equal(verifiedRecovery.render(),'premium');verifiedRecovery.dispose();
 for(const [outcome,expected] of [['pending','pending'],['new-device','new-device'],['stop','review']]){const t=harness(outcome);t.render(true);t.tick();t.calls[0].resolve({mode:'hold',online:true,enrollment:{state:'premium'}});await settle();await settle();assert.deepEqual(t.render(true),{mode:'hold',reason:expected});t.dispose();}
 const isolated=harness('pending');isolated.render(true);isolated.tick();isolated.calls[0].resolve({mode:'hold',online:true,queueBlocked:true,enrollment:{state:'premium'},isolated:{medicationId:'synthetic-cadastro'}});await settle();await settle();assert.deepEqual(isolated.render(true),{mode:'hold',reason:'pending',isolatedMedicationId:'synthetic-cadastro'});isolated.setUser('other');assert.equal(isolated.render(true).isolatedMedicationId,undefined);isolated.dispose();
 const h=harness(),mode=()=>h.render(),session={user:{id:'a'},access_token:'synthetic-a'};
 const auth=(event,s)=>[...h.auth].forEach(f=>f(event,s));
 const resolve=async(m)=>{h.calls.at(-1).resolve({mode:m});await settle();assert.equal(mode(),m);};
 assert.equal(mode(),'checking');auth('INITIAL_SESSION',session);h.tick();assert.equal(h.calls.length,1);await resolve('premium');
 auth('SIGNED_IN',{...session});h.tick();assert.equal(h.calls.length,1);assert.equal(mode(),'premium');
 h.emit('pageshow');assert.equal(mode(),'checking');h.tick();h.calls.at(-1).reject(Error('M02_R5_DEVICE_CHANGED'));await settle();assert.equal(mode(),'checking');h.tick();await resolve('premium');
 h.emit('vault:macro02-device');assert.equal(mode(),'checking');h.tick();await resolve('hold');assert.equal(h.timers.size,0);
 h.emit('online');h.tick();h.calls.at(-1).reject(Error('unavailable'));await settle();h.tick();h.calls.at(-1).reject(Error('unavailable'));await settle();assert.equal(mode(),'unavailable');assert.equal(h.timers.size,0);
 const beforeRecovery=h.calls.length;
 h.emit('sync:end');h.emit('sync:end');h.tick();
 assert.equal(h.calls.length,beforeRecovery+1);assert.equal(mode(),'checking');
 await resolve('premium');h.emit('sync:end');h.tick();assert.equal(h.calls.length,beforeRecovery+1);
 h.emit('online');h.tick();const stale=h.calls.at(-1);h.setUser('b');mode();assert.equal(mode(),'checking');h.tick();stale.resolve({mode:'premium'});await settle();assert.equal(mode(),'checking');assert.equal(h.calls.at(-1).uid,'b');await resolve('legacy');
 auth('INITIAL_SESSION',{user:{id:'b'},access_token:'synthetic-b'});auth('TOKEN_REFRESHED',{user:{id:'b'},access_token:'synthetic-c'});assert.equal(mode(),'checking');h.tick();await resolve('legacy');
 const n=h.calls.length;auth('SIGNED_IN',{user:{id:'b'},access_token:'synthetic-c'});h.tick();assert.equal(h.calls.length,n);
 h.visibility('hidden');assert.equal(mode(),'checking');h.tick();assert.equal(h.calls.length,n);h.visibility('visible');h.tick();await resolve('legacy');
 h.setEnabled(false);assert.equal(mode(),'hold');h.setEnabled(true);mode();assert.equal(mode(),'checking');h.tick();const interrupted=h.calls.at(-1);h.setLoading(true);assert.equal(mode(),'checking');interrupted.resolve({mode:'premium'});await settle();assert.equal(mode(),'checking');
 h.setLoading(false);mode();assert.equal(mode(),'checking');h.tick();await resolve('hold');
 h.emit('vault:macro02-device');h.tick();h.calls.at(-1).reject(Error('M02_R5_DEVICE_SCOPE'));await settle();assert.equal(mode(),'hold');assert.equal(h.timers.size,0);
 h.setUser(null);assert.equal(mode(),'hold');h.dispose();assert.equal(h.auth.size,0);assert.equal(h.timers.size,0);
 console.log('EXPERIENCE_AUTHORITY_UI_PASS: hydration, identical auth event, retry, confirmed hold, unavailable transport, owner switch, real token renewal, visibility, enable, logout');
})().catch(e=>{console.error(e);process.exitCode=1;});
