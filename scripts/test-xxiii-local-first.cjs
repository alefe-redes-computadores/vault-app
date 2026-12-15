'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8');
const compile=(src,deps={})=>{
 const out={};
 const code=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 new Function('require','exports','window','document',code)(key=>deps[key],out,win,doc);
 return out;
};
const win=Object.assign(new EventTarget(),{setTimeout,clearTimeout});
const doc=Object.assign(new EventTarget(),{visibilityState:'visible'});
const src=read('lib/sync/macro02-device-r5.ts');
const observed=compile(src.slice(src.indexOf('let observedUIMode'),src.indexOf('async function readScopedRecord')));
const calls=[],subscriptions=new Set(),effects=[];
const ui=compile(read('hooks/useMacro02ModeR5.ts')+'\nexport {subscribe};',{
 react:{useEffect:fn=>effects.push(fn)},
 '@/lib/dose-premium/cutover-auth-lifecycle':compile(read('lib/dose-premium/cutover-auth-lifecycle.ts')),
 '@/lib/supabase/client':{supabase:{auth:{onAuthStateChange:fn=>{subscriptions.add(fn);return {data:{subscription:{unsubscribe:()=>subscriptions.delete(fn)}}}}}}},
 '@/lib/sync/macro02-device-r5':{...observed,macro02DeviceAuthorityR5:()=>({resolve:uid=>new Promise(resolve=>calls.push({uid,resolve}))})}
});
const flush=()=>new Promise(r=>setTimeout(r,10));
(async()=>{
 const states=[],subscribe=i=>ui.subscribe('A',s=>states[i]=s.mode);
 const stops=Array.from({length:8},(_,i)=>subscribe(i));
 await flush();assert.equal(subscriptions.size,1);assert.equal(calls.length,1);
 calls[0].resolve({mode:'premium'});await flush();
 assert(states.every(m=>m==='premium'));
 const display=(uid='A',person='P')=>{const result=ui.useScopedMacro02Display(states[0],uid,person);effects.pop()();return result};
 assert.equal(display(),'premium');
 doc.visibilityState='hidden';doc.dispatchEvent(new Event('visibilitychange'));await flush();
 assert.equal(calls.length,1);assert(states.every(m=>m==='checking'));assert.equal(display(),'premium');
 assert.equal(display('A','Q'),'checking');assert.equal(display('B'),'checking');assert.equal(display(null),'checking');
 doc.visibilityState='visible';doc.dispatchEvent(new Event('visibilitychange'));win.dispatchEvent(new Event('pageshow'));await flush();
 assert.equal(calls.length,2);assert.equal(display(),'premium');assert.equal(states[0],'checking');
 stops.forEach(stop=>stop());assert.equal(subscriptions.size,0);
 const stop=subscribe(0);assert.equal(display(),'premium');assert.equal(states[0],'checking');await flush();
 calls[1].resolve({mode:'legacy'});await flush();assert.equal(states[0],'checking');
 calls[2].resolve({mode:'hold',online:false});await flush();assert.equal(display(),'hold');
 win.dispatchEvent(new Event('online'));assert.equal(display(),'checking');stop();
 assert.equal(subscriptions.size,0);
 console.log('PASS 8 concurrent subscribers, one lifecycle and one initial resolve, hidden +0, visible/pageshow +1, same-scope display only, remount, stale result, account/person mismatch, hold, disposal');
})().catch(e=>{console.error(e);process.exitCode=1});
