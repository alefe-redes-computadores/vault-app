#!/usr/bin/env node
'use strict';
// Real diary, local journal and canonical modal; synthetic auth and unrelated care context.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),{createRequire}=require('node:module'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),external=process.env.VAULT_BROWSER_MODULES;
if(!external)throw Error('VAULT_BROWSER_MODULES missing');
const req=createRequire(path.join(external,'package.json')),esbuild=req('esbuild'),{chromium:pw}=req('playwright-core');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vault-continuity-')),evidence=process.env.VAULT_CONTEXT_EVIDENCE||path.join(os.tmpdir(),'vault-context-evidence');
fs.mkdirSync(evidence,{recursive:true});
const fixture=`
import {createContext,useContext} from 'react';
export const Scope=createContext({uid:'u1',pid:'p1'});
export const useAuth=()=>({user:{id:useContext(Scope).uid}});
export const useActivePersonId=()=>{const s=useContext(Scope);return {activePersonId:s.pid,loading:!!s.loading,persons:s.uid==='u1'?[{id:'p1',name:s.name??'Pessoa Alfa',email:'private@example.invalid'},{id:'p2',name:'Pessoa Beta'}]:[{id:'p1',name:'Pessoa Outra Conta'}]};};
export const useSharedHealthIntelligence=()=>({isLoading:false,error:false,context:null});
export const useRouter=()=>({push:()=>{}});
export const buildPatternTimelineM113=()=>null;
`;
const entry=`
import React,{useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {Scope} from './fixture';
import Diary from '@/app/saude/diario/page';
import {CareAccessWindowM115} from '@/components/saude/CareAccessWindowM115';
import {saveAccessWindowM115,readAccessWindowM115} from '@/lib/health-supply/access-window-m115';
import {exportEncryptedM115} from '@/lib/private-recovery-m115';
import {saveJournalM113,captureJournalStorageM113,protectJournalM114,eraseJournalM113} from '@/lib/private-journal-m113';
import {ConfirmationModal} from '@/components/ConfirmationModal';
import {useScopedConfirmation} from '@/hooks/useScopedConfirmation';
import {requestTopModalDismiss} from '@/hooks/useModalGuard';
function App(){
 const [scope,setScope]=useState({uid:'u1',pid:'p1'}),[rev,setRev]=useState(0),[guardMode,setGuardMode]=useState(false),[careMode,setCareMode]=useState(false),[cycle,setCycle]=useState('c1');
 const [ready,setReady]=useState(false);
 const guard=useScopedConfirmation([scope.uid,scope.pid],[rev],()=>{window.qa.invalidations++});
 const note=[{id:'synthetic-note',createdAt:'2026-01-01T12:00:00.000Z',text:'Fixture local sem dados reais'}];
 useEffect(()=>{if(!localStorage.getItem('qa-seeded')){for(const [u,p] of [['u1','p1'],['u1','p2'],['u2','p1']])saveJournalM113(u,p,note,true);localStorage.setItem('qa-seeded','1');}setReady(true);},[]);
 window.qa={...(window.qa||{writes:0,invalidations:0}),setScope:(uid,pid,name,loading)=>setScope({uid,pid,name,loading}),setRev,setGuardMode,setCareMode,setCycle,back:requestTopModalDismiss,
   present:()=>guard.request({title:'Revisar intenção',message:'Ação de teste isolada.',type:'warning',confirmLabel:'Executar',execute:async()=>{window.qa.writes++;await new Promise(r=>setTimeout(r,100));},onError:()=>{throw Error('writer failure')}}),
   presentDeferred:()=>guard.request({title:'Revisar intenção',message:'Validação assíncrona isolada.',type:'warning',confirmLabel:'Executar',validate:()=>new Promise(r=>{window.qa.releaseProof=r;}),execute:()=>{window.qa.writes++;},onError:()=>{window.qa.errors=(window.qa.errors||0)+1;}}),
   presentInFlight:()=>guard.request({title:'Revisar intenção',message:'Escritor iniciado no escopo confirmado.',type:'warning',confirmLabel:'Executar',execute:async(isCurrent)=>{window.qa.writes++;await new Promise(r=>{window.qa.finishWrite=r;});if(isCurrent())window.qa.effects=(window.qa.effects||0)+1;},onError:()=>{window.qa.errors=(window.qa.errors||0)+1;}}),
   confirm:guard.modalProps.onConfirm,read:(u,p)=>captureJournalStorageM113(u,p),seed:(u,p)=>saveJournalM113(u,p,note,true),protect:()=>protectJournalM114('u1','p1',note,'fixture-secret-123'),eraseOpen:()=>eraseJournalM113('u1','p1'),backup:()=>exportEncryptedM115('journal','u1','p1'),seedCare:(p,c)=>saveAccessWindowM115('u1',p,c,{cutoff:'14:00',source:'Unidade sintética',documents:''}),readCare:(p,c)=>readAccessWindowM115('u1',p,c)
 };
 return <Scope.Provider value={scope}><main>{ready&&!guardMode&&!careMode&&<Diary/>}{careMode&&<CareAccessWindowM115 userId={scope.uid} personId={scope.pid} cycleId={cycle}/>}{guardMode&&<><button onClick={()=>window.qa.present()}>Abrir revisão</button><ConfirmationModal {...guard.modalProps} aboveSheet/></>}</main></Scope.Provider>;
}
createRoot(document.getElementById('root')).render(<App/>);
`;
(async()=>{let server,browser;try{
 fs.writeFileSync(path.join(dir,'fixture.ts'),fixture);fs.writeFileSync(path.join(dir,'entry.tsx'),entry);
 const mocks=new Set(['@/hooks/useAuth','@/hooks/useActivePersonId','@/contexts/HealthIntelligenceContext','@/lib/health-intelligence/pattern-timeline-m113','next/navigation']);
 await esbuild.build({entryPoints:[path.join(dir,'entry.tsx')],bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(dir,'ui.js'),nodePaths:[path.join(root,'node_modules')],define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'isolated',setup(b){b.onResolve({filter:/^(?:@\/|next\/navigation$)/},a=>mocks.has(a.path)?{path:path.join(dir,'fixture.ts')}:b.resolve(path.join(root,a.path.slice(2)),{resolveDir:root,kind:a.kind}));}}]});
 require('node:child_process').execFileSync(path.join(root,'node_modules/.bin/tailwindcss'),['-i','app/globals.css','-o',path.join(dir,'ui.css'),'--minify'],{cwd:root,stdio:'ignore'});
 fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/ui.css"><body><div id="root"></div><script src="/ui.js"></script></body></html>');
 server=http.createServer((r,s)=>{const f=new URL(r.url,'http://localhost').pathname.slice(1)||'index.html';if(!['index.html','ui.js','ui.css'].includes(f))return s.writeHead(404).end();s.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':'text/html');s.end(fs.readFileSync(path.join(dir,f)))});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
 const chromium=(await import(pathToFileURL(req.resolve('@sparticuz/chromium')).href)).default;browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});const errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());

 const modal=page.getByRole('alertdialog');
 const btn=name=>page.getByRole('button',{name,exact:true});
 const scope=async(u,p)=>{await page.evaluate(([u,p])=>window.qa.setScope(u,p),[u,p]);await page.waitForTimeout(100);};
 const read=(u='u1',p='p1')=>page.evaluate(([u,p])=>window.qa.read(u,p),[u,p]);
 const open=async()=>{await btn('Apagar todas').click();await modal.waitFor();};
 const close=async()=>{await modal.waitFor({state:'hidden'});};
 await page.goto(origin);await btn('Apagar todas').waitFor();const original=await read();assert(original.open);
 const other=await read('u1','p2'),foreign=await read('u2','p1');
 await open();assert((await modal.innerText()).includes('Pessoa Alfa'));assert((await modal.innerText()).includes('notas abertas'));assert(!(await modal.innerText()).includes('private@example.invalid'));
 await page.evaluate(()=>window.qa.setScope('u1','p1','Pessoa Renomeada'));await close();assert.deepEqual(await read(),original);
 await open();assert((await modal.innerText()).includes('Pessoa Renomeada'));await modal.getByRole('button',{name:'Cancelar',exact:true}).click();await close();
 await page.evaluate(()=>window.qa.setScope('u1','p1','private@example.invalid'));await btn('Apagar todas').click();assert.equal(await modal.count(),0);assert.deepEqual(await read(),original);
 await page.evaluate(()=>window.qa.setScope('u1','p1',undefined,true));await btn('Apagar todas').click();assert.equal(await modal.count(),0);assert.deepEqual(await read(),original);
 await scope('u1','p1');console.log('CV02_NAME_SCOPE_PASS verified display name, modality, no email, rename invalidation, missing authority blocked');
 for(const width of [320,360,390,430])for(const font of [100,125]){
   await page.setViewportSize({width,height:640});await page.evaluate(f=>document.documentElement.style.fontSize=f+'%',font);await open();
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const rect=await modal.boundingBox(),confirm=await modal.getByRole('button',{name:'Apagar todas',exact:true}).boundingBox();
   assert(rect&&rect.x>=0&&rect.x+rect.width<=width+1&&rect.y>=0&&rect.y+rect.height<=641);assert(confirm&&confirm.width>=44&&confirm.height>=40);
   await modal.getByRole('button',{name:'Cancelar',exact:true}).click();await close();assert.deepEqual(await read(),original);console.log('VEX07_H01',width,font,JSON.stringify(rect));
 }
 await open();await page.keyboard.press('Escape');await close();assert.deepEqual(await read(),original);
 await open();await page.evaluate(()=>window.qa.back());await close();assert.deepEqual(await read(),original);
 await open();await scope('u1','p2');await close();assert.deepEqual(await read(),original);assert.deepEqual(await read('u1','p2'),other);
 await scope('u1','p1');await open();await scope('u2','p1');await close();assert.deepEqual(await read('u2','p1'),foreign);
 await scope('u1','p1');await open();await modal.getByRole('button',{name:'Apagar todas',exact:true}).click();await close();assert.equal((await read()).open,null);assert.deepEqual(await read('u1','p2'),other);assert.deepEqual(await read('u2','p1'),foreign);
 await page.reload();await page.getByText('Nenhuma nota salva neste aparelho para esta pessoa.').waitFor();assert.equal(await btn('Apagar todas').count(),0);
 // Protected notes and a coexisting legacy plaintext slot are independently scoped.
 await page.evaluate(async()=>{await window.qa.protect();window.qa.seed('u1','p1');});await page.reload();
 await page.getByPlaceholder('Frase de proteção',{exact:true}).fill('fixture-secret-123');
 await page.getByRole('button',{name:/Desbloquear/}).click();await btn('Apagar todas').waitFor();
 await open();assert((await modal.innerText()).includes('Pessoa Alfa'));assert((await modal.innerText()).includes('notas protegidas'));assert((await modal.innerText()).includes('notas abertas serão preservadas'));await modal.getByRole('button',{name:'Cancelar',exact:true}).click();await close();
 const both=await read();assert(both.open&&both.protected);const backup=await page.evaluate(()=>window.qa.backup());
 await open();await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));await close();assert.deepEqual(await read(),both);
 await page.getByPlaceholder('Frase de proteção',{exact:true}).fill('fixture-secret-123');await page.getByRole('button',{name:/Desbloquear/}).click();await btn('Apagar todas').waitFor();
 await open();await modal.getByRole('button',{name:'Apagar todas',exact:true}).click();await close();assert.deepEqual(await read(),{open:both.open,protected:null});
 // Current raw storage revision must match the revision reviewed in the dialog.
 await open();await page.evaluate(()=>{const k='vault:private-journal:m113:v1:u1:p1';localStorage.setItem(k,localStorage.getItem(k)+' ');});
 await modal.getByRole('button',{name:'Apagar todas',exact:true}).click();await close();assert((await read()).open);
 // Storage removal errors never yield the success message or erase another key.
 await open();await page.evaluate(()=>{window.qaOriginalRemove=Storage.prototype.removeItem;Storage.prototype.removeItem=function(){throw Error('synthetic storage fault')};});
 await modal.getByRole('button',{name:'Apagar todas',exact:true}).click();await close();await page.evaluate(()=>{Storage.prototype.removeItem=window.qaOriginalRemove;});assert((await read()).open);await page.getByText(/Não foi possível confirmar a exclusão/).waitFor();
 // Actual encrypted recovery caller: cancellation, stale scope, incorrect phrase and confirmed readback.
 await page.evaluate(()=>window.qa.eraseOpen());await page.reload();
 const recovery=page.getByLabel('Backup criptografado voluntário');
 const revealBackup=async()=>{if(!await recovery.evaluate(e=>e.open))await recovery.locator(':scope > summary').click();const panel=recovery.locator('details');if(!await panel.evaluate(e=>e.open))await panel.locator(':scope > summary').click();await page.getByPlaceholder('Conteúdo JSON cifrado do VAULT').waitFor({state:'visible'});};
 const fillBackup=async(phrase)=>{await revealBackup();await page.getByPlaceholder('Conteúdo JSON cifrado do VAULT').fill(backup);await recovery.locator('input[type=password]').fill(phrase);};
 const importBtn=()=>recovery.getByRole('button',{name:'Validar e importar sem sobrescrever',exact:true});
 await fillBackup('fixture-secret-123');await importBtn().click();await modal.waitFor();await modal.getByRole('button',{name:'Cancelar',exact:true}).click();await close();assert.deepEqual(await read(),{open:null,protected:null});
 await importBtn().click();await modal.waitFor();await scope('u1','p2');await close();assert.deepEqual(await read(),{open:null,protected:null});assert.deepEqual(await read('u1','p2'),other);
 await scope('u1','p1');await revealBackup();
 await page.getByPlaceholder('Conteúdo JSON cifrado do VAULT').fill(backup);await recovery.locator('input[type=password]').fill('fixture-wrong-123');await importBtn().click();await modal.waitFor();await modal.getByRole('button',{name:'Importar backup',exact:true}).click();await close();assert.deepEqual(await read(),{open:null,protected:null});
 await recovery.locator('input[type=password]').fill('fixture-secret-123');await importBtn().click();await modal.waitFor();await modal.getByRole('button',{name:'Importar backup',exact:true}).click();await page.getByText('Diário protegido neste aparelho',{exact:true}).waitFor();assert.equal((await read()).protected,both.protected);
 assert.deepEqual(await read('u1','p2'),other);assert.deepEqual(await read('u2','p1'),foreign);
 // Actual local care-window caller and writer.
 await page.evaluate(()=>{window.qa.seedCare('p1','c1');window.qa.seedCare('p1','c2');window.qa.seedCare('p2','c1');window.qa.setCareMode(true);});
 await btn('Apagar anotação').waitFor();await btn('Apagar anotação').click();await modal.waitFor();await modal.getByRole('button',{name:'Cancelar',exact:true}).click();await close();
 assert(await page.evaluate(()=>window.qa.readCare('p1','c1')));
 await btn('Apagar anotação').click();await modal.waitFor();await page.evaluate(()=>window.qa.setCycle('c2'));await close();assert(await page.evaluate(()=>window.qa.readCare('p1','c1')));
 await btn('Apagar anotação').click();await modal.waitFor();await modal.getByRole('button',{name:'Apagar anotação',exact:true}).click();await close();
 assert.equal(await page.evaluate(()=>window.qa.readCare('p1','c2')),null);assert(await page.evaluate(()=>window.qa.readCare('p2','c1')));
 await page.evaluate(()=>{window.qa.setCareMode(false);window.qa.setGuardMode(true);});await btn('Abrir revisão').waitFor();
 await btn('Abrir revisão').click();await modal.waitFor();await page.evaluate(()=>window.qa.setRev(1));await close();assert.equal(await page.evaluate(()=>window.qa.writes),0);
 await btn('Abrir revisão').click();await modal.waitFor();await page.evaluate(()=>Promise.all([window.qa.confirm(),window.qa.confirm()]));await close();assert.equal(await page.evaluate(()=>window.qa.writes),1);
 // A deferred validator cannot commit after an owner or revision change.
 const priorWrites=await page.evaluate(()=>window.qa.writes);
 await page.evaluate(()=>window.qa.presentDeferred());await modal.waitFor();await page.evaluate(()=>{void window.qa.confirm();});
 await page.waitForFunction(()=>typeof window.qa.releaseProof==='function');await scope('u1','p2');await close();await page.evaluate(()=>window.qa.releaseProof(true));await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>window.qa.writes),priorWrites);
 await scope('u1','p1');await page.evaluate(()=>{delete window.qa.releaseProof;window.qa.presentDeferred();});await modal.waitFor();await page.evaluate(()=>{void window.qa.confirm();});
 await page.waitForFunction(()=>typeof window.qa.releaseProof==='function');await page.evaluate(()=>window.qa.setRev(2));await close();await page.evaluate(()=>window.qa.releaseProof(true));await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>window.qa.writes),priorWrites);
 await page.evaluate(()=>window.qa.presentInFlight());await modal.waitFor();await page.evaluate(()=>{void window.qa.confirm();});await page.waitForFunction(()=>typeof window.qa.finishWrite==='function');await scope('u2','p1');await close();await page.evaluate(()=>window.qa.finishWrite());await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>window.qa.writes),priorWrites+1);assert.equal(await page.evaluate(()=>window.qa.effects||0),0);
 console.log('CV02_ASYNC_GUARD_PASS pending validation invalidates before writer; committed old-scope operation cannot publish feedback to new owner');
 assert.deepEqual(errors,[]);console.log('VEX07_CHROMIUM_PASS real diary, local readback, two accounts, two persons, cancel/Escape/Back, geometry 8 combinations, protected/coexisting data, storage failure, encrypted backup scope and real readback, actual care-window scope, shared intent guard revision and double submit');
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
