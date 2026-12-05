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
import React,{createContext,useContext} from 'react';
export const Scope=createContext({pid:'p1',changePerson:()=>{}});
const user={id:'u1'},persons=[{id:'p1',name:'Pessoa Alfa'},{id:'p2',name:'Pessoa Beta'}],medicos=[],records=[],vital={data:null,scope:null};
const contexts=Object.fromEntries(persons.map(p=>[p.id,{userId:'u1',personId:p.id,medicamentos:[{id:'m1',user_id:'u1',person_id:p.id,nome:'Medicamento sintético',dosagem:'2 mg',tipo_uso:'continuo',status:'ativo'}],doseLogs:[{id:'d1',user_id:'u1',person_id:p.id,medicamento_id:'m1',data:'2026-12-04',horario:'08:00',tomado_em:'2026-12-04T11:00:00Z',quantidade:1,dose_kind:'scheduled'}],registrosSaude:[],consultas:[],documentos:[]}]));
export const useAuth=()=>({user});
export const useActivePersonId=()=>{const s=useContext(Scope);return {activePersonId:s.pid,persons,changePerson:s.changePerson};};
export const useSharedHealthIntelligence=()=>({context:contexts[useContext(Scope).pid],isLoading:false,error:null});
export const useBrainV5Pulse=()=>({records,isLoading:false});
export const useMedicos=()=>({medicos});
export const useVitalEvidence=()=>vital;
export const useRouter=()=>({push:()=>{},back:()=>{}});
export const getLocalTodayISO=()=> '2026-12-05';
export const Capacitor={isNativePlatform:()=>true,getPlatform:()=> 'android'};
export const Directory={Cache:'CACHE'},Encoding={UTF8:'utf8'};
export const Filesystem={writeFile:async o=>{window.qa.writes.push(o.data);await new Promise(r=>{window.qa.resume=r});},getUri:async()=>({uri:'cache://synthetic'})};
export const Share={share:async()=>{window.qa.shares++}};
export const Clipboard={write:async()=>{}};
export const exportClinicalReport360Pdf=()=>{throw Error('PDF native port excluded from this CSV scope test')};
export const pdfLibraryM2={add:async()=>{throw Error('Archive excluded')}};
export const makeClinicalPdfM2=()=>{throw Error('Archive excluded')};
`;
const entry=`
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Scope} from './fixture';
import Reports from '@/app/saude/relatorios/page';
function App(){const [pid,setPerson]=useState('p1');window.qa={...(window.qa||{writes:[],shares:0}),setPerson};return <Scope.Provider value={{pid,changePerson:setPerson}}><Reports/></Scope.Provider>;}
createRoot(document.getElementById('root')).render(<App/>);
`;
(async()=>{let server,browser;try{
 if(process.env.CV02_REPORT_CONTROL==='1')fs.writeFileSync(path.join(dir,'baseline-report.tsx'),require('node:child_process').execFileSync('git',['show','53908a8aaf6e529b9b004f70276c0ea9354d2e5c:app/saude/relatorios/page.tsx'],{cwd:root}));
 fs.writeFileSync(path.join(dir,'fixture.ts'),fixture);fs.writeFileSync(path.join(dir,'entry.tsx'),entry);
 const mocks=new Set(['@/hooks/useAuth','@/hooks/useActivePersonId','@/contexts/HealthIntelligenceContext','@/hooks/useBrainV5Pulse','@/hooks/useMedicos','@/hooks/useVitalEvidence','@/lib/health-utils','next/navigation','@capacitor/core','@capacitor/filesystem','@capacitor/share','@capacitor/clipboard','@/lib/clinical-report-360-pdf','@/lib/careflow-m2/pdf-library']);
 await esbuild.build({entryPoints:[path.join(dir,'entry.tsx')],bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(dir,'ui.js'),nodePaths:[path.join(root,'node_modules')],define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'isolated',setup(b){b.onResolve({filter:/^(?:@\/|next\/navigation$|@capacitor\/)/},a=>mocks.has(a.path)?{path:path.join(dir,'fixture.ts')}:a.path==='@/app/saude/relatorios/page'&&process.env.CV02_REPORT_CONTROL==='1'?{path:path.join(dir,'baseline-report.tsx')}:b.resolve(path.join(root,a.path.slice(2)),{resolveDir:root,kind:a.kind}));}}]});
 require('node:child_process').execFileSync(path.join(root,'node_modules/.bin/tailwindcss'),['-i','app/globals.css','-o',path.join(dir,'ui.css'),'--minify'],{cwd:root,stdio:'ignore'});
 fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/ui.css"><body><div id="root"></div><script src="/ui.js"></script></body></html>');
 server=http.createServer((r,s)=>{const f=new URL(r.url,'http://localhost').pathname.slice(1)||'index.html';if(!['index.html','ui.js','ui.css'].includes(f))return s.writeHead(404).end();s.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':'text/html');s.end(fs.readFileSync(path.join(dir,f)))});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
 const chromium=(await import(pathToFileURL(req.resolve('@sparticuz/chromium')).href)).default;browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});const errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());



 const control=process.env.CV02_REPORT_CONTROL==='1',btn=name=>page.getByRole('button',{name,exact:true});
 await page.goto(origin);await page.getByText('Prévia do arquivo',{exact:true}).waitFor();
 const preview=page.getByText('Prévia do arquivo',{exact:true}).locator('xpath=../..');
 await preview.scrollIntoViewIfNeeded();await page.waitForTimeout(250);await page.screenshot({path:path.join(evidence,'p21-report-preview-'+(control?'control':'candidate')+'.png')});
 await page.screenshot({path:path.join(evidence,'p20-report-selection-full-'+(control?'control':'candidate')+'.png'),fullPage:true});
 if(!control){assert((await preview.innerText()).includes('Pessoa Alfa'));assert((await preview.innerText()).includes('Notas privadas do Diário não incluídas.'));}
 const prepare=async()=>{await page.evaluate(()=>{delete window.qa.resume});await btn('CSV').click();await page.waitForFunction(()=>typeof window.qa.resume==='function');};
 await prepare();await btn('7 dias').click();await btn('30 dias').click();await page.evaluate(()=>window.qa.resume());await page.waitForFunction(()=>document.querySelector('button:not([disabled])')&&Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim()==='CSV'&&!b.disabled));
 assert.equal(await page.evaluate(()=>window.qa.shares),control?1:0);
 if(!control){await page.getByText(/A seleção mudou durante a preparação/).waitFor();await prepare();await page.getByText('Medicamentos',{exact:true}).last().click();await page.evaluate(()=>window.qa.resume());await btn('CSV').waitFor();await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim()==='CSV'&&!b.disabled));assert.equal(await page.evaluate(()=>window.qa.shares),0);
 await prepare();await page.evaluate(()=>window.qa.resume());await page.waitForFunction(()=>window.qa.shares===1);const writes=await page.evaluate(()=>window.qa.writes);assert(writes[0].includes('Medicamento sintético'));assert(!writes.at(-1).includes('Medicamento sintético')||writes.at(-1).includes('doses'));assert(!writes.at(-1).includes('Diário privado'));}
 assert.deepEqual(errors,[]);console.log(control?'CV02_VEX09_CONTROL_REPRODUCED: changed period then returned; stale selection opened share':'CV02_VEX09_RESIDUAL_PASS: stale period/section invalidated before share; stable export still works');
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
