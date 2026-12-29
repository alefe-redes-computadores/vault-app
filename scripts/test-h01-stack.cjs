'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),ts=require('typescript');
const doc=new EventTarget(),listeners=new Set(),frames=new Map(),api={};
class Element{
 isConnected=true;
 children=new Set();
 contains(node){return node===this||this.children.has(node)}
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
 const a=mount('filters'),b=mount('sort');a.target.children.add(b.opener);
 frames.forEach(fn=>fn());assert.equal(doc.activeElement,b.target);
 doc.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{key:'Escape'}));
 assert.deepEqual(calls,['sort']);
 const first=lowerFirst?a:b,last=lowerFirst?b:a;
 first.cleanup();assert.equal(doc.body.style.overflow,'hidden');assert.equal(listeners.size,1);
 assert.equal(doc.activeElement,lowerFirst?b.target:b.opener);
 assert(api.requestTopModalDismiss());assert.deepEqual(calls,['sort',lowerFirst?'sort':'filters']);
 last.cleanup();assert.equal(doc.activeElement,a.opener);assert.equal(doc.body.style.overflow,'auto');
 assert(!api.requestTopModalDismiss());assert.equal(listeners.size+frames.size,0);
}
// Removed trigger in an otherwise live parent must focus that parent, not body.
const root=new Element(),upper=new Element(),missing=new Element(),origin=new Element();
root.children.add(missing);
api.useModalGuard({open:true,returnFocus:{current:origin},dialogRef:{current:root},onClose:()=>{}});const closeRoot=cleanup;
api.useModalGuard({open:true,returnFocus:{current:missing},dialogRef:{current:upper},onClose:()=>{}});const closeUpper=cleanup;
frames.forEach(fn=>fn());missing.isConnected=false;closeUpper();assert.equal(doc.activeElement,root);
closeRoot();assert.equal(doc.activeElement,origin);assert.equal(doc.body.style.overflow,'auto');
// A blocked top modal consumes Back and Escape, without reaching the lower layer.
const protectedOrigin=new Element(),protectedLayer=new Element();let closes=0;
api.useModalGuard({open:true,returnFocus:{current:protectedOrigin},dialogRef:{current:protectedLayer},onClose:()=>closes++,canDismiss:false});const closeProtected=cleanup;
frames.forEach(fn=>fn());
assert(api.requestTopModalDismiss());
const blockedEscape=Object.assign(new Event('keydown',{cancelable:true}),{key:'Escape'});doc.dispatchEvent(blockedEscape);
assert(blockedEscape.defaultPrevented);assert.equal(closes,0);assert.equal(doc.activeElement,protectedLayer);
closeProtected();assert.equal(doc.activeElement,protectedOrigin);assert.equal(doc.body.style.overflow,'auto');
// A false-green control: a focus restoration bypass must fail this test's invariant.
const mutantSource=fs.readFileSync('hooks/useModalGuard.ts','utf8'),anchor='if(target)target.focus({preventScroll:true});';
assert.equal(mutantSource.split(anchor).length,2);
const mutant={};
const mutantJs=ts.transpileModule(mutantSource.replace(anchor,'if(target){}'),{compilerOptions:{target:9,module:1}}).outputText;
Function('exports','require','document','window','HTMLElement',mutantJs)(mutant,()=>react,documentPort,win,Element);
const mutantOrigin=new Element(),mutantLayer=new Element();
mutant.useModalGuard({open:true,returnFocus:{current:mutantOrigin},dialogRef:{current:mutantLayer},onClose:()=>{}});const closeMutant=cleanup;
frames.forEach(fn=>fn());closeMutant();
assert.throws(()=>assert.equal(doc.activeElement,mutantOrigin,'focus restoration invariant'),/focus restoration invariant/);
assert.equal(doc.body.style.overflow,'auto');assert.equal(listeners.size+frames.size,0);
console.log('H01 stack PASS top Escape, Back, both teardown orders, return focus, no leaked lock/listener/frame');
