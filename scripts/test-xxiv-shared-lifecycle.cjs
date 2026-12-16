'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const source=fs.readFileSync('lib/ui/vault-lifecycle.ts','utf8');
function load(src){
 const result=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});assert.equal(result.diagnostics.length,0);
 const m={exports:{}};new Function('module','exports',result.outputText)(m,m.exports);return m.exports;
}
function fixture(api){
 let now=new Date(2026,11,16,23,59,58).getTime(),visible=true,seq=0;
 const events=new Map(),micro=[],native=[],timers=new Map(),failures=[];
 const day=date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
 const hub=api.createVaultForegroundHub({
  visible:()=>visible,listen:(name,callback)=>{const list=events.get(name)||new Set();events.set(name,list);list.add(callback);return()=>list.delete(callback);},
  onSubscriberFailure:()=>failures.push("foreground"),enqueue:callback=>micro.push(callback),nativeActive:callback=>new Promise((resolve,reject)=>native.push({callback,resolve,reject,removals:0}))
 });
 const clock=api.createVaultDayClock({now:()=>new Date(now),day,visible:()=>visible,subscribeForeground:hub.subscribe,onSubscriberFailure:()=>failures.push("day"),setTimer:(cb,delay)=>{const id=++seq;timers.set(id,{cb,due:now+delay,delay});return id;},clearTimer:id=>timers.delete(id)});
 const emit=name=>{for(const callback of [...events.get(name)||[]])callback();};
 const flush=()=>{let guard=0;while(micro.length){assert(++guard<100);micro.shift()();}};
 const advance=ms=>{now+=ms;let guard=0;while(true){const next=[...timers].find(([,t])=>t.due<=now);if(!next)break;assert(++guard<100);timers.delete(next[0]);next[1].cb();}};
 return {hub,clock,native,timers,failures,emit,flush,advance,setVisible:value=>{visible=value;emit('visibilitychange');},listeners:()=>[...events.values()].reduce((sum,list)=>sum+list.size,0),resolve:request=>request.resolve({remove:()=>{request.removals++;return Promise.resolve();}})};
}
function verifyShared(api){
 const f=fixture(api),seen=[0,0,0],days=[[],[],[]];
 const consumers=seen.map((_,i)=>f.hub.subscribe(event=>{if(event.resume)seen[i]++;}));
 const clocks=[f.clock.subscribe(day=>days[0].push(day)),f.clock.subscribe(day=>days[1].push(day)),f.clock.subscribe(day=>days[2].push(day),1000)];
 assert.equal(f.listeners(),3,'exactly one web registration per event');
 assert.equal(f.native.length,1,'one native bridge registration for concurrent consumers');
 assert.equal(f.timers.size,1,'one civil-day timer');
 assert.deepEqual(days,[['2026-12-16'],['2026-12-16'],['2026-12-16']]);
 assert.equal([...f.timers.values()][0].delay,1000,'explicit shortest interval retained');
 f.emit('focus');f.emit('pageshow');f.setVisible(true);f.native[0].callback();f.flush();
 assert.deepEqual(seen,[1,1,1],'same-turn burst publishes once to every subscriber');
 assert.equal(f.timers.size,1);
 f.advance(1000);assert.deepEqual(days,[['2026-12-16'],['2026-12-16'],['2026-12-16']]);
 clocks[2]();assert.equal(f.timers.size,1);assert.equal([...f.timers.values()][0].delay,1100);
 f.setVisible(false);f.flush();assert.equal(f.timers.size,0,'hidden page has no timer');assert.deepEqual(seen,[1,1,1]);
 f.advance(3000);f.setVisible(true);f.emit('pageshow');f.flush();assert.deepEqual(seen,[2,2,2]);
 assert.deepEqual(days,[['2026-12-16','2026-12-17'],['2026-12-16','2026-12-17'],['2026-12-16']]);
 assert.equal(f.timers.size,1);
 consumers[0]();clocks[0]();assert.equal(f.listeners(),3);assert.equal(f.timers.size,1);
 f.emit('focus');consumers[1]();consumers[2]();clocks[1]();f.flush();
 assert.deepEqual(seen,[2,2,2],'queued event cannot escape final cleanup');
 assert.equal(f.listeners(),0);assert.equal(f.timers.size,0);
 return f;
}
function verifyIsolation(api){
 const f=fixture(api);let healthy=0,failDay=true;
 const goodDays=[],recovered=[];
 const bad=f.hub.subscribe(()=>{throw Error('synthetic foreground consumer');});
 const good=f.hub.subscribe(()=>healthy++);
 const badDay=f.clock.subscribe(day=>{if(failDay)throw Error('synthetic day consumer');recovered.push(day);});
 const goodDay=f.clock.subscribe(day=>goodDays.push(day));
 assert.deepEqual(goodDays,['2026-12-16']);assert.equal(f.timers.size,1);
 f.emit('focus');f.flush();assert.equal(healthy,1);assert.equal(f.timers.size,1);
 assert(f.failures.includes('foreground'));assert(f.failures.includes('day'));
 failDay=false;f.emit('pageshow');f.flush();assert.equal(healthy,2);assert.deepEqual(recovered,['2026-12-16']);
 f.advance(3000);assert.deepEqual(goodDays,['2026-12-16','2026-12-17']);assert.deepEqual(recovered,['2026-12-16','2026-12-17']);
 for(const stop of [bad,good,badDay,goodDay])stop();assert.equal(f.listeners(),0);assert.equal(f.timers.size,0);
}
(async()=>{
 const api=load(source),f=verifyShared(api);
 verifyIsolation(api);
 // Late native registration completes after the old generation stopped.
 let staleDeliveries=0;const stopNew=f.hub.subscribe(()=>{staleDeliveries++;});
 const old=f.native[0],newest=f.native[1];f.resolve(old);await Promise.resolve();await Promise.resolve();
 assert.equal(old.removals,1);old.callback();f.flush();assert.equal(staleDeliveries,0,'late native callback must never deliver to a new generation');assert.equal(newest.removals,0);
 f.resolve(newest);await Promise.resolve();await Promise.resolve();stopNew();stopNew();
 assert.equal(newest.removals,1);assert.equal(f.listeners(),0);
 // Repeated navigation/teardown never accumulates a listener or timer, even when
 // a native addListener promise is still pending.
 for(let i=0;i<20;i++){
  let called=0;const a=f.hub.subscribe(()=>called++),b=f.clock.subscribe(()=>{});
  assert.equal(f.listeners(),3);assert.equal(f.timers.size,1);
  f.emit('pageshow');a();b();f.flush();assert.equal(called,0);assert.equal(f.listeners(),0);assert.equal(f.timers.size,0);
  const request=f.native.at(-1);f.resolve(request);await Promise.resolve();await Promise.resolve();assert.equal(request.removals,1);
 }
 // Native bridge failure must leave browser recovery operational.
 let web=0;const stop=f.hub.subscribe(event=>{if(event.resume)web++;});
 f.native.at(-1).reject(Error('synthetic unavailable bridge'));await Promise.resolve();await Promise.resolve();
 f.emit('focus');f.flush();assert.equal(web,1);stop();
 assert.equal(f.listeners(),0);
 const needle='if(listeners.size===1)stop=start();';assert.equal(source.split(needle).length,2);
 const mutant=load(source.replace(needle,'stop=start();'));
 assert.throws(()=>verifyShared(mutant),/exactly one web registration per event/,'duplicate-registration mutation must fail');
 const foregroundGuard='try{listener(event);}catch{reportSubscriberFailure(ports.onSubscriberFailure);}';
 assert.equal(source.split(foregroundGuard).length,2);
 assert.throws(()=>verifyIsolation(load(source.replace(foregroundGuard,'listener(event);'))),/synthetic foreground consumer/,'failed foreground consumer mutation must interrupt the negative control');
 const dayGuard='try{client.listener(day);}catch{';
 assert.equal(source.split(dayGuard).length,2);
 const dayMutant=source.replace(dayGuard,'try{client.listener(day);}catch(error){throw error;');
 assert.throws(()=>verifyIsolation(load(dayMutant)),/synthetic day consumer/,'failed day consumer mutation must interrupt the negative control');
 console.log('XXIII-R6 LF06 isolation PASS: failed subscriber cannot starve healthy consumer, stop civil timer or leak lifecycle; real-event retry and two fault-injection mutants rejected');
 console.log('LF06_SHARED_LIFECYCLE_PASS: 3 web listeners + 1 native bridge + 1 civil-day timer with 6 consumers; 20 mount cycles, hidden/midnight, late bridge cleanup and deliberate duplication rejected; synthetic device ports only.');
})().catch(e=>{console.error(e);process.exitCode=1});
