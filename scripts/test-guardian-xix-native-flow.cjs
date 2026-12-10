'use strict';
// Actual component, deterministic synthetic hook/bridge harness. No Android,
// real APK, network, permission changes, medical data or installation.
const fs=require('node:fs'),ts=require('typescript'),assert=require('node:assert/strict'),Module=require('node:module');
function load(file,deps={}){const m=new Module(file,module);m.require=id=>{if(Object.hasOwn(deps,id))return deps[id];throw Error('Unexpected '+id)};const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}});assert.equal((code.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);m._compile(code.outputText,file);return m.exports}
const auth=load('lib/updates/release-authorization-xix.ts');
const jsx=(type,props)=>({type,props:props||{}}),icons=new Proxy({},{get:(_,name)=>name});
const walk=(node,out=[])=>{if(Array.isArray(node))node.forEach(n=>walk(n,out));else if(node&&typeof node==='object'){out.push(node);walk(node.props?.children,out)}return out};
const text=node=>Array.isArray(node)?node.map(text).join(' '):typeof node==='string'||typeof node==='number'?String(node):node&&typeof node==='object'?text(node.props?.children):'';
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
const release={build:9999,version:'1.4.0',tag:'vault-android-b9999',commit:'c'.repeat(40),checksum:'a'.repeat(64),signerSha256:'b'.repeat(64),appId:'com.alefejohsefe.vault',bytes:200000};
function harness(){
 let props={release,installedBuild:9998,installedVersion:"1.4.0",available:true},live={...props,runtime:'android',phase:'ready',decision:'available'};
 let slots=[],cursor=0,effects=[],dirty=true,tree,disposed=false;
 const counts={download:0,install:0,cancel:0,remove:0,listen:0};
 const download=deferred(),listener=deferred(),install=deferred();
 let progress,grant=false,permissionChecks=0;const events=new Map();
 const native={
  addListener:(_,cb)=>{counts.listen++;progress=cb;return listener.promise},
  downloadVerified:()=>{counts.download++;return download.promise},
  installVerified:()=>{counts.install++;return install.promise},
  cancelDownload:async()=>{counts.cancel++;return {requested:true}},
  openInstallSettings:async()=>{},
  checkInstallPermission:async()=>{permissionChecks++;return {granted:grant}},
 };
 const previousWindow=global.window,previousDocument=global.document;
 global.window={addEventListener:(k,f)=>events.set(k,f),removeEventListener:(k,f)=>{if(events.get(k)===f)events.delete(k)}};
 global.document={visibilityState:'visible',addEventListener:()=>{},removeEventListener:()=>{}};
 const react={
  useState(initial){const i=cursor++;if(!slots[i])slots[i]={v:typeof initial==='function'?initial():initial};return [slots[i].v,value=>{if(disposed)throw Error('state after unmount');const next=typeof value==='function'?value(slots[i].v):value;if(!Object.is(next,slots[i].v)){slots[i].v=next;dirty=true}}]},
  useRef(initial){const i=cursor++;return slots[i]??(slots[i]={current:initial})},
  useEffect(fn,deps){const i=cursor++;const old=slots[i];if(!old||deps.length!==old.deps.length||deps.some((x,j)=>!Object.is(x,old.deps[j]))){effects.push(()=>{old?.cleanup?.();slots[i]={deps,cleanup:fn()}})}},
 };
 const bridge=load('lib/updates/native-apk-updater.ts',{'@capacitor/core':{Capacitor:{isNativePlatform:()=>true,getPlatform:()=> 'android',isPluginAvailable:()=>true},registerPlugin:()=>native}});
 const component=load('components/updates/VaultNativeUpdateFlow.tsx',{
  react,'react/jsx-runtime':{jsx,jsxs:jsx},'lucide-react':icons,
  '@/lib/updates/client':{getVaultUpdateSnapshot:()=>live},
  '@/lib/updates/release-authorization-xix':auth,'@/lib/updates/native-apk-updater':bridge
 }).VaultNativeUpdateFlow;
 function render(){let attempts=0;do{assert(++attempts<30,'rerender loop');dirty=false;cursor=0;effects=[];tree=component(props);for(const f of effects)f()}while(dirty)}
 function click(label){render();const node=walk(tree).find(n=>n.type==='button'&&text(n).includes(label));assert(node,'missing button '+label+' in '+text(tree));assert(!node.props.disabled,'disabled '+label);node.props.onClick();render()}
 async function flush(){for(let i=0;i<16;i++)await Promise.resolve();if(!disposed)render()}
 function close(){if(!disposed){for(const s of slots)s?.cleanup?.();disposed=true}global.window=previousWindow;global.document=previousDocument}
 const h={counts,download,listener,install,click,flush,close,render,events,grant(){grant=true},checks(){return permissionChecks},body(){render();return text(tree)},progress(){render();return walk(tree).find(n=>n.props.role==='progressbar')?.props['aria-valuenow']},emit(e){assert(progress);progress(e)},change(p,s={}){props={...props,...p};live={...live,...p,...s};render()},changeLive(s){live={...live,...s}},unmount(){for(const s of slots)s?.cleanup?.();disposed=true},openListener(){listener.resolve({remove:async()=>{counts.remove++}})}};
 render();return h;
}
let n=0;async function check(name,fn){const h=harness();try{await fn(h);console.log('XIX_NATIVE_PASS',++n,name)}finally{h.close()}}
(async()=>{
 await check('actual progress ignores untrusted percent, verification and installer opening remain distinct',async h=>{assert(h.body().includes('Uma nova evolução chegou'));assert(h.body().includes('Versão instalada'));assert(h.body().includes('B9998'));assert(h.body().includes('Nova versão'));assert(h.body().includes('B9999'));h.click('Atualizar VAULT');assert(h.body().includes('Preparando atualização'));assert(h.body().includes('B9998'));assert(h.body().includes('B9999'));assert.equal(h.progress(),undefined);h.openListener();await h.flush();assert.equal(h.counts.download,1);assert(h.body().includes('Aguardando download'));h.emit({build:9999,total:200000,received:100000,percent:99});assert.equal(h.progress(),50);h.emit({build:9999,total:200000,received:20000,percent:10});assert.equal(h.progress(),50);h.emit({build:9998,total:200000,received:200000,percent:100});assert.equal(h.progress(),50);h.emit({build:9999,total:200000,received:200000,percent:100});assert(h.body().includes('Conferindo integridade'));assert(!h.body().includes('APK íntegro'));h.download.resolve({verified:true,build:9999});await h.flush();assert.equal(h.counts.install,1);h.install.resolve({opened:true});await h.flush();assert(h.body().includes('Instalador aberto'));assert(h.body().includes('confirmada em nova leitura'));assert.equal(h.counts.remove,1)});
 await check('cancel before asynchronous listener resolves never starts native download',async h=>{h.click('Atualizar VAULT');h.click('Cancelar download');assert(h.body().includes('Encerrando atualização'));assert.equal(h.progress(),undefined);h.openListener();await h.flush();assert.equal(h.counts.cancel,1);assert.equal(h.counts.download,0);assert.equal(h.counts.install,0);assert.equal(h.counts.remove,1);assert(h.body().includes('Atualizar VAULT'))});
 await check('cancel during download blocks installer even if native returns verified',async h=>{h.click('Atualizar VAULT');h.openListener();await h.flush();h.click('Cancelar download');assert(h.body().includes('Encerrando atualização'));assert.equal(h.progress(),undefined);h.download.resolve({verified:true,build:9999});await h.flush();assert.equal(h.counts.install,0);assert.equal(h.counts.remove,1);assert(!h.body().includes('APK íntegro'))});
 await check('live snapshot loss blocks installation before React rerender',async h=>{h.click('Atualizar VAULT');h.openListener();await h.flush();h.changeLive({phase:'error',release:null});h.download.resolve({verified:true,build:9999});await h.flush();assert.equal(h.counts.install,0);assert.equal(h.counts.remove,1);assert(h.body().includes('Atualizar VAULT'))});
 await check('same build changed checksum invalidates old native result',async h=>{h.click('Atualizar VAULT');h.openListener();await h.flush();h.change({release:{...release,checksum:'e'.repeat(64)}});h.download.resolve({verified:true,build:9999});await h.flush();assert.equal(h.counts.install,0);assert(!h.body().includes('APK íntegro'));assert(h.body().includes('Atualizar VAULT'))});
 await check('unmounted flow never opens installer or updates state on late completion',async h=>{h.click('Atualizar VAULT');h.openListener();await h.flush();h.unmount();h.download.resolve({verified:true,build:9999});await h.flush();assert.equal(h.counts.install,0);assert.equal(h.counts.remove,1)});
 await check('native rejection shows bounded recovery copy, not internal errors',async h=>{h.click('Atualizar VAULT');h.openListener();await h.flush();h.download.reject(Error('QA_PRIVATE_INTERNAL_ERROR'));await h.flush();assert(h.body().includes('Tentar baixar novamente'));assert(!h.body().includes('QA_PRIVATE_INTERNAL_ERROR'));assert.equal(h.counts.install,0)});
 await check('permission return rechecks and requires explicit continuation',async h=>{h.click('Atualizar VAULT');h.openListener();await h.flush();h.download.resolve({verified:true,build:9999});await h.flush();h.install.resolve({permissionRequired:true});await h.flush();assert(h.body().includes('Autorizar instalação no Android'));h.grant();h.events.get('focus')();await h.flush();assert(h.body().includes('Permissão concedida'));assert(h.body().includes('Continuar instalação'));assert.equal(h.counts.install,1)});
 console.log('XIX_NATIVE_TOTAL='+n);
})().catch(e=>{console.error(e);process.exitCode=1});
