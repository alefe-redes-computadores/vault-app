#!/usr/bin/env node
'use strict';
// Synthetic data, isolated browser DB, real Home card, real preference repo,
// real canonical BottomSheet. Outbox transport and unrelated care panel are fixtures.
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
export const useActivePersonId=()=>({activePersonId:useContext(Scope).pid});
export const useSharedHealthIntelligence=()=>({isLoading:false,error:false,context:null});
export const useRouter=()=>({push:()=>{}});
export const buildPatternTimelineM113=()=>null;
`;
const entry=`
import React,{useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {Scope} from './fixture';
import Diary from '@/app/saude/diario/page';
import {saveJournalM113,captureJournalStorageM113,protectJournalM114} from '@/lib/private-journal-m113';
import {ConfirmationModal} from '@/components/ConfirmationModal';
import {useScopedConfirmation} from '@/hooks/useScopedConfirmation';
import {requestTopModalDismiss} from '@/hooks/useModalGuard';
function App(){
 const [scope,setScope]=useState({uid:'u1',pid:'p1'}),[rev,setRev]=useState(0),[guardMode,setGuardMode]=useState(false);
 const [ready,setReady]=useState(false);
 const guard=useScopedConfirmation([scope.uid,scope.pid],[rev],()=>{window.qa.invalidations++});
 const note=[{id:'synthetic-note',createdAt:'2026-01-01T12:00:00.000Z',text:'Fixture local sem dados reais'}];
 useEffect(()=>{if(!localStorage.getItem('qa-seeded')){for(const [u,p] of [['u1','p1'],['u1','p2'],['u2','p1']])saveJournalM113(u,p,note,true);localStorage.setItem('qa-seeded','1');}setReady(true);},[]);
 window.qa={...(window.qa||{writes:0,invalidations:0}),setScope:(uid,pid)=>setScope({uid,pid}),setRev,setGuardMode,back:requestTopModalDismiss,
   present:()=>guard.request({title:'Revisar intenção',message:'Ação de teste isolada.',type:'warning',confirmLabel:'Executar',execute:async()=>{window.qa.writes++;await new Promise(r=>setTimeout(r,100));},onError:()=>{throw Error('writer failure')}}),
   confirm:guard.modalProps.onConfirm,read:(u,p)=>captureJournalStorageM113(u,p),seed:(u,p)=>saveJournalM113(u,p,note,true),protect:()=>protectJournalM114('u1','p1',note,'fixture-secret-123')
 };
 return <Scope.Provider value={scope}><main>{ready&&!guardMode&&<Diary/>}{guardMode&&<><button onClick={()=>window.qa.present()}>Abrir revisão</button><ConfirmationModal {...guard.modalProps} aboveSheet/></>}</main></Scope.Provider>;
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
 await page.evaluate(()=>window.qa.setGuardMode(true));await btn('Abrir revisão').waitFor();
 await btn('Abrir revisão').click();await modal.waitFor();await page.evaluate(()=>window.qa.setRev(1));await close();assert.equal(await page.evaluate(()=>window.qa.writes),0);
 await btn('Abrir revisão').click();await modal.waitFor();await page.evaluate(()=>Promise.all([window.qa.confirm(),window.qa.confirm()]));await close();assert.equal(await page.evaluate(()=>window.qa.writes),1);
 assert.deepEqual(errors,[]);console.log('VEX07_CHROMIUM_PASS real diary, local readback, two accounts, two persons, cancel/Escape/Back, geometry 8 combinations, shared intent guard revision and double submit');
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
