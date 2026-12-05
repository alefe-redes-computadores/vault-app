#!/usr/bin/env node
'use strict';
// Real diary, local journal and canonical modal; synthetic auth and unrelated care context.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),{createRequire}=require('node:module'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'../..'),external=process.env.VAULT_BROWSER_MODULES;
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


 const modal=page.getByRole('alertdialog'),btn=name=>page.getByRole('button',{name,exact:true});
 const snap=async(name,loc)=>{if(loc)await loc.scrollIntoViewIfNeeded();await page.waitForTimeout(280);await page.screenshot({path:path.join(evidence,name+'.png')});};
 const full=async name=>{await page.waitForTimeout(280);await page.screenshot({path:path.join(evidence,name+'.png'),fullPage:true});};
 const open=async()=>{await btn('Apagar todas').click();await modal.waitFor();};
 const close=async()=>{await modal.waitFor({state:'hidden'});};
 const scope=async(p)=>{await page.evaluate(p=>window.qa.setScope('u1',p),p);await page.waitForTimeout(100);};
 const read=(p='p1')=>page.evaluate(p=>window.qa.read('u1',p),p);
 await page.goto(origin);await btn('Apagar todas').waitFor();const original=await read();
 await full('p04-diary-open-full');
 await page.getByLabel('Meu texto privado').fill('Rascunho sintético não salvo');
 const selection=page.getByLabel(/Incluir no resumo/).first();await selection.check();
 await open();await snap('p05-diary-open-confirm');await modal.getByRole('button',{name:'Cancelar',exact:true}).click();await close();assert.equal(await page.getByLabel('Meu texto privado').inputValue(),'Rascunho sintético não salvo');assert(await selection.isChecked());assert.deepEqual(await read(),original);
 await open();await modal.getByRole('button',{name:'Apagar todas',exact:true}).click();await close();assert.equal((await read()).open,null);assert.equal(await page.locator('[data-diary-deletion-state="success"]').count(),1);await full('p07-diary-success-full');await snap('p07-diary-success-feedback',page.getByText('Todas as notas locais desta pessoa foram excluídas.',{exact:true}));
 await page.evaluate(()=>window.qa.seed('u1','p1'));await page.reload();await btn('Apagar todas').waitFor();
 await open();await page.evaluate(()=>{window.qaOriginalRemove=Storage.prototype.removeItem;Storage.prototype.removeItem=function(){throw Error('synthetic storage fault')};});await modal.getByRole('button',{name:'Apagar todas',exact:true}).click();await close();await page.evaluate(()=>{Storage.prototype.removeItem=window.qaOriginalRemove;});assert((await read()).open);const failure=page.getByText(/Não foi possível confirmar a exclusão/);await failure.waitFor();assert.equal(await page.locator('[data-diary-deletion-state="failure"]').count(),1);await full('p08-diary-failure-full');await snap('p08-diary-failure-feedback',failure);await btn('Revisar e tentar novamente').click();await modal.waitFor();await modal.getByRole('button',{name:'Cancelar',exact:true}).click();await close();assert((await read()).open);
 await open();await scope('p2');await close();await full('p09-diary-scope-changed-full');const invalid=page.getByText(/Confirmação invalidada/);await invalid.waitFor();assert.equal(await page.locator('[data-diary-deletion-state="invalidated"]').count(),1);await snap('p09-diary-invalidation-feedback',invalid);assert((await read()).open);
 await scope('p1');await page.evaluate(async()=>{await window.qa.protect();});await page.reload();await page.getByPlaceholder('Frase de proteção',{exact:true}).fill('fixture-secret-123');await page.getByRole('button',{name:/Desbloquear/}).click();await btn('Apagar todas').waitFor();await full('p04-diary-protected-full');
 for(const [width,font] of [[320,125],[360,100],[390,100],[430,125]]){await page.setViewportSize({width,height:844});await page.evaluate(f=>document.documentElement.style.fontSize=f+'%',font);await open();await snap('p05-protected-'+width+'-'+font);await modal.getByRole('button',{name:'Cancelar',exact:true}).click();await close();}
 await page.evaluate(()=>{window.qa.setGuardMode(true)});await btn('Abrir revisão').waitFor();await page.evaluate(()=>window.qa.presentDeferred());await modal.waitFor();await page.evaluate(()=>{void window.qa.confirm();});await page.waitForFunction(()=>typeof window.qa.releaseProof==='function');await snap('p06-canonical-modal-processing-proxy');assert(await modal.getByRole('button',{name:'Cancelar',exact:true}).isDisabled());await page.evaluate(()=>window.qa.releaseProof(false));await close();
 assert.deepEqual(errors,[]);console.log('CV02_DIARY_VISUAL_CAPTURE_OK (processing uses real guard, synthetic delayed validation; deletion is synchronous)');
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
