#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const source=fs.readFileSync(path.join(__dirname,'../hooks/useMacro02ModeR5.ts'),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
assert.equal(compiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
function harness(){
 let user={id:'a'},loading=false,enabled=true,value=null,effect,cleanup,previous=[],nextId=0,calls=[],observed=null;
 const timers=new Map(),listeners=new Map(),docListeners=new Map(),auth=new Set();
 const eventTarget=(map)=>({addEventListener:(e,f)=>{if(!map.has(e))map.set(e,new Set());map.get(e).add(f);},removeEventListener:(e,f)=>map.get(e)?.delete(f)});
 const win={...eventTarget(listeners),setTimeout:f=>{const n=++nextId;timers.set(n,f);return n;},clearTimeout:n=>timers.delete(n)};
 const doc={...eventTarget(docListeners),visibilityState:'visible'};
 const react={useState:()=>[value,v=>{value=v;}],useEffect:(fn,deps)=>{if(deps.some((d,i)=>d!==previous[i])||deps.length!==previous.length){effect=fn;previous=deps;}}};
 const deps={'react':react,'@/hooks/useAuth':{useAuth:()=>({user,loading})},'@/lib/supabase/client':{supabase:{auth:{onAuthStateChange:f=>{auth.add(f);return {data:{subscription:{unsubscribe:()=>auth.delete(f)}}};}}}},'@/lib/sync/macro02-device-r5':{getObservedMacro02UIMode:uid=>observed?.uid===uid?observed.mode:null,rememberMacro02UIMode:(uid,mode)=>{observed=mode==='premium'||mode==='legacy'?{uid,mode}:null;},macro02DeviceAuthorityR5:()=>({resolve:uid=>new Promise((resolve,reject)=>calls.push({uid,resolve,reject}))})}};
 const mod={exports:{}};new Function('require','module','exports','window','document',compiled.outputText)(n=>{assert.ok(deps[n],n);return deps[n];},mod,mod.exports,win,doc);
 const render=()=>{const mode=mod.exports.useMacro02ModeR5(enabled);if(effect){cleanup?.();const next=effect;effect=null;cleanup=next();}return mode;};
 const tick=()=>{const batch=[...timers.values()];timers.clear();batch.forEach(f=>f());};
 const emit=(map,e)=>[...(map.get(e)||[])].forEach(f=>f());
 return {render,tick,calls,timers,auth,doc,emit:e=>{if(e==='vault:macro02-device')observed=null;emit(listeners,e);},visibility:v=>{doc.visibilityState=v;emit(docListeners,'visibilitychange');},setUser:id=>{user=id?{id}:null;},setLoading:v=>{loading=v;},setEnabled:v=>{enabled=v;},dispose:()=>cleanup?.()};
}
const settle=async()=>{await Promise.resolve();await Promise.resolve();};
(async()=>{
 const h=harness();
 assert.equal(h.render(),'checking');h.tick();assert.equal(h.calls.length,1);assert.equal(h.render(),'checking');
 h.calls[0].resolve({mode:'premium'});await settle();assert.equal(h.render(),'premium');
 h.emit('pageshow');assert.equal(h.render(),'premium');h.tick();h.calls[1].reject(Error('M02_R5_DEVICE_CHANGED'));await settle();assert.equal(h.render(),'premium');h.tick();h.calls[2].resolve({mode:'premium'});await settle();assert.equal(h.render(),'premium');
 h.emit('vault:macro02-device');h.tick();h.calls[3].resolve({mode:'hold'});await settle();assert.equal(h.render(),'hold');assert.equal(h.timers.size,0);
 h.emit('online');h.tick();h.calls[4].reject(Error('unavailable'));await settle();h.tick();h.calls[5].reject(Error('unavailable'));await settle();assert.equal(h.render(),'unavailable');assert.equal(h.timers.size,0);
 h.emit('online');h.tick();h.setUser('b');assert.equal(h.render(),'checking');h.tick();h.calls[6].resolve({mode:'premium'});await settle();assert.equal(h.render(),'checking');assert.equal(h.calls[7].uid,'b');h.calls[7].resolve({mode:'legacy'});await settle();assert.equal(h.render(),'legacy');
 [...h.auth].forEach(f=>f('TOKEN_REFRESHED'));assert.equal(h.render(),'legacy');h.tick();assert.equal(h.calls.length,8);
 h.visibility('hidden');assert.equal(h.render(),'legacy');h.tick();assert.equal(h.calls.length,8);h.visibility('visible');h.tick();h.calls[8].resolve({mode:'legacy'});await settle();assert.equal(h.render(),'legacy');
 h.setEnabled(false);assert.equal(h.render(),'hold');h.setEnabled(true);assert.equal(h.render(),'legacy');h.tick();h.setLoading(true);assert.equal(h.render(),'checking');h.calls[9].resolve({mode:'premium'});await settle();assert.equal(h.render(),'checking');h.setLoading(false);assert.equal(h.render(),'legacy');h.tick();h.calls[10].resolve({mode:'hold'});await settle();assert.equal(h.render(),'hold');
 h.emit('vault:macro02-device');h.tick();h.calls[11].reject(Error('M02_R5_DEVICE_SCOPE'));await settle();assert.equal(h.render(),'hold');assert.equal(h.timers.size,0);
 h.setUser(null);assert.equal(h.render(),'hold');h.dispose();assert.equal(h.auth.size,0);assert.equal(h.timers.size,0);
 console.log('EXPERIENCE_AUTHORITY_UI_PASS: hydration, retry, confirmed hold, unavailable transport, owner switch, auth refresh, visibility, enable, logout');
})().catch(e=>{console.error(e);process.exitCode=1;});
