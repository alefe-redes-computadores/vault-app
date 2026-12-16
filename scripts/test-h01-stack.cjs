'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),ts=require('typescript');
const doc=new EventTarget(),listeners=new Set(),frames=new Map(),api={};
class Element{
 isConnected=true;
 focus(){doc.activeElement=this}
 querySelectorAll(){return []}
}
doc.body={style:{overflow:'auto'}};
doc.activeElement=new Element();
const win={requestAnimationFrame(fn){const key=Symbol();frames.set(key,fn);return key},cancelAnimationFrame(key){frames.delete(key)}};
const documentPort=Object.assign(doc,{addEventListener(t,f){listeners.add(f);EventTarget.prototype.addEventListener.call(this,t,f)},removeEventListener(t,f){listeners.delete(f);EventTarget.prototype.removeEventListener.call(this,t,f)}});
let cleanup;
const react={useRef:current=>({current}),useEffect:fn=>cleanup=fn()};
const js=ts.transpileModule(fs.readFileSync('hooks/useModalGuard.ts','utf8'),{compilerOptions:{target:9,module:1}}).outputText;
Function('exports','require','document','window','HTMLElement',js)(api,()=>react,documentPort,win,Element);
for(const file of ['ListFilters','ListSort']){
 const src=fs.readFileSync('components/list/'+file+'.tsx','utf8');
 assert.match(src,/useModalGuard\(\{/);assert.doesNotMatch(src,/body\.style\.overflow|document\.addEventListener\("keydown"/);
}
for(const lowerFirst of [true,false]){
 const calls=[];
 function mount(name){
  const target=new Element(),opener=new Element();
  api.useModalGuard({open:true,returnFocus:{current:opener},dialogRef:{current:target},onClose:()=>calls.push(name),initialFocus:()=>target.focus()});
  return {target,opener,cleanup};
 }
 const a=mount('filters'),b=mount('sort');
 frames.forEach(fn=>fn());assert.equal(doc.activeElement,b.target);
 doc.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{key:'Escape'}));
 assert.deepEqual(calls,['sort']);
 const first=lowerFirst?a:b,last=lowerFirst?b:a;
 first.cleanup();assert.equal(doc.body.style.overflow,'hidden');assert.equal(listeners.size,1);
 assert.equal(doc.activeElement,lowerFirst?b.target:b.opener);
 assert(api.requestTopModalDismiss());assert.deepEqual(calls,['sort',lowerFirst?'sort':'filters']);
 last.cleanup();assert.equal(doc.activeElement,last.opener);assert.equal(doc.body.style.overflow,'auto');
 assert(!api.requestTopModalDismiss());assert.equal(listeners.size+frames.size,0);
}
console.log('H01 stack PASS top Escape, Back, both teardown orders, return focus, no leaked lock/listener/frame');
