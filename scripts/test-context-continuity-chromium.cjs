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
import Dexie from 'dexie';
export const db=new Dexie('context-continuity-synthetic');
db.version(1).stores({persons:'id,user_id',settings:'id,user_id',syncQueue:'++id'});
export const enfileirarOperacao=async(table,op,payload)=>db.table('syncQueue').add({table,op,payload});
export const solicitarProcessamentoSync=()=>{};
export const useToast=()=>({showSuccess:(s)=>{window.qaToast=s},showError:(s)=>{window.qaToast=s}});
export const useHapticFeedback=()=>({trigger:()=>{}});
export const ExperienceContextPanel=()=>null;
`;
const entry=`
import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {HomeVivaP4} from '@/components/home/HomeVivaP4';
import {learnHomeNavigation} from '@/lib/home/context-preferences';
import {db} from './fixture';
function App(){
 const [person,setPerson]=useState('p1'),[ready,setReady]=useState(false),[today,setToday]=useState('2026-12-04');
 useEffect(()=>{db.table('persons').bulkPut([{id:'p1',user_id:'u1'},{id:'p2',user_id:'u1'},{id:'p3',user_id:'foreign'}]).then(()=>setReady(true))},[]);
 window.qa={setToday,state:async()=>({settings:await db.table('settings').toArray(),queue:await db.table('syncQueue').toArray()}),learn:()=>{for(const day of ['2026-12-01','2026-12-02','2026-12-03'])learnHomeNavigation('u1','p1',day,'/saude/consultas')}};
 return <main className="mx-auto max-w-3xl p-5"><button onClick={()=>setPerson('p1')}>Pessoa A</button><button onClick={()=>setPerson('p2')}>Pessoa B</button><button onClick={()=>setPerson('p3')}>Pessoa externa</button>{ready&&<HomeVivaP4 key={person} data={{userId:'u1',personId:person,today,medications:[],consultations:[],events:[]}} onNavigate={href=>{window.qaRoute=href;learnHomeNavigation('u1',person,today,href)}}/>}</main>;
}
createRoot(document.getElementById('root')).render(<App/>);
`;
(async()=>{let server,browser;try{
 fs.writeFileSync(path.join(dir,'fixture.ts'),fixture);fs.writeFileSync(path.join(dir,'entry.tsx'),entry);
 const mocks=new Set(['@/lib/db','@/lib/sync/enfileirarOperacao','@/components/ToastProvider','@/lib/haptics','@/components/saude/ExperienceContextPanel']);
 await esbuild.build({entryPoints:[path.join(dir,'entry.tsx')],bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(dir,'ui.js'),nodePaths:[path.join(root,'node_modules')],define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'isolated',setup(b){b.onResolve({filter:/^@\//},a=>mocks.has(a.path)?{path:path.join(dir,'fixture.ts')}:b.resolve(path.join(root,a.path.slice(2)),{resolveDir:root,kind:a.kind}));}}]});
 require('node:child_process').execFileSync(path.join(root,'node_modules/.bin/tailwindcss'),['-i','app/globals.css','-o',path.join(dir,'ui.css'),'--minify'],{cwd:root,stdio:'ignore'});
 fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/ui.css"><body><div id="root"></div><script src="/ui.js"></script></body></html>');
 server=http.createServer((r,s)=>{const f=new URL(r.url,'http://localhost').pathname.slice(1)||'index.html';if(!['index.html','ui.js','ui.css'].includes(f))return s.writeHead(404).end();s.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':'text/html');s.end(fs.readFileSync(path.join(dir,f)))});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
 const chromium=(await import(pathToFileURL(req.resolve('@sparticuz/chromium')).href)).default;browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});const errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 const btn=name=>page.getByRole('button',{name,exact:true});const modal=page.getByRole('dialog',{name:'Personalizar acessos'});
 await page.goto(origin);await btn('Personalizar acessos').waitFor();await btn('Registrar sintoma').click();assert.equal(await page.evaluate(()=>window.qaRoute),'/saude/registros/novo?preset=sintoma');
 await btn('Personalizar acessos').click();await modal.waitFor();await modal.getByRole('button',{name:/Fixado/}).click();
 await modal.getByRole('group',{name:'Acesso principal',exact:true}).getByRole('button',{name:'Fornecimento',exact:true}).click();
 await modal.getByRole('group',{name:'Acesso secundário',exact:true}).getByRole('button',{name:'Receitas',exact:true}).click();
 for(const width of [320,360,390]){await page.setViewportSize({width,height:640});await page.waitForFunction(()=>Math.abs(document.querySelector('.vault-modal-layer').getBoundingClientRect().height-(visualViewport?.height??innerHeight))<2);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const geometry=await modal.evaluate(e=>({w:e.getBoundingClientRect().width,inner:innerWidth,scroll:document.documentElement.scrollWidth}));assert(geometry.w<=geometry.inner+1&&geometry.scroll<=geometry.inner+1);const footer=await modal.locator('[data-vault-sheet-footer]').boundingBox();await page.screenshot({path:path.join(evidence,'preferences-'+width+'.png')});console.log('GEOMETRY',width,geometry,footer);assert(footer&&footer.y>=0&&footer.y+footer.height<=641);}
 await btn('Salvar preferências').click();await modal.waitFor({state:'hidden'});await btn('Fornecimento').waitFor();await btn('Receitas').waitFor();
 const state=await page.evaluate(()=>window.qa.state());assert.equal(state.queue.length,1);assert.equal(state.settings[0].home_context_preferences[0].mode,'fixed');assert.equal(state.settings[0].synced,false);
 await page.reload();await btn('Fornecimento').waitFor();await btn('Pessoa B').click();await btn('Registrar sintoma').waitFor();await btn('Personalizar acessos').waitFor();
 await btn('Pessoa externa').click();await btn('Registrar sintoma').waitFor();assert.equal(await btn('Personalizar acessos').count(),0);
 await btn('Pessoa A').click();await btn('Fornecimento').waitFor();await btn('Personalizar acessos').click();await modal.waitFor();await modal.getByRole('button',{name:/Automático/}).click();await btn('Salvar preferências').click();await modal.waitFor({state:'hidden'});
 await page.evaluate(()=>window.qa.learn());await btn('Consultas').waitFor();await page.evaluate(()=>window.qa.setToday('2026-12-20'));await btn('Registrar sintoma').waitFor();await btn('Registrar pressão').waitFor();
 await btn('Personalizar acessos').click();await modal.waitFor();await page.keyboard.press('Escape');await modal.waitFor({state:'hidden'});
 assert.deepEqual(errors,[]);console.log('CONTEXT_CHROMIUM_PASS: actual Home, sheet, IndexedDB persistence, offline outbox, person isolation, navigation, decay and mobile geometry; no production transport.');
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
