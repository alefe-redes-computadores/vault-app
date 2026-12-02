#!/usr/bin/env node
'use strict';
// J01 isolated Chromium fixture. No production auth, clinical data or network.
// Run with VAULT_BROWSER_MODULES pointing to a separate directory containing
// playwright-core, @sparticuz/chromium, esbuild and @fontsource/{inter,space-grotesk,ibm-plex-mono}.
// Uses real modal, repository,
// stock planner, outbox writer and browser IndexedDB; authority is a fixture.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),{createRequire}=require('node:module'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),external=process.env.VAULT_BROWSER_MODULES;
if(!external)throw Error('Set VAULT_BROWSER_MODULES to the isolated browser package directory.');
const req=createRequire(path.join(external,'package.json')),esbuild=req('esbuild'),{chromium:pw}=req('playwright-core');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vault-one-j02-'));
const evidence=process.env.VAULT_J02_EVIDENCE||path.join(os.tmpdir(),'vault-one-j02-evidence');
fs.mkdirSync(evidence,{recursive:true});
const fixture=String.raw`
import React,{useSyncExternalStore} from 'react';
import Dexie from 'dexie';
import {VITAL_STORES,VITAL_RECIPE_STORES,createVitalStorage} from '@/lib/vital/storage-dexie';
import {DRAFT_STORE,createVitalDraftStorage} from '@/lib/vital/drafts';
import {VITAL_ACK_STORE} from '@/lib/vital/cloud-transport';
import {VitalRepository} from '@/lib/vital/repository';
import {enfileirarOperacao} from '@/lib/sync/enfileirarOperacao';
export const USER='10000000-0000-4000-8000-000000000001',PERSON='20000000-0000-4000-8000-000000000001';
export const scope={user_id:USER,person_id:PERSON};
export const db=new Dexie('one-vault-j02-synthetic');
db.version(1).stores({...VITAL_STORES,...VITAL_RECIPE_STORES,persons:'id,user_id',locais:'id,user_id',medicos:'id,user_id',rehab_programs_m5:'id',syncQueue:'id,chave,table',vital_drafts:DRAFT_STORE,vital_sync_ack:VITAL_ACK_STORE});
const deps={db,authenticatedUser:async()=>USER,activeScope:()=>scope};
const repo=new VitalRepository(createVitalStorage({...deps,enqueue:enfileirarOperacao,dispatch:()=>{}}));
const drafts=createVitalDraftStorage(deps);
const runtime={scope,repo,drafts,loading:false,restoreBackup:async()=>{throw Error('not tested')}};
export const useVitalRuntime=()=>runtime;
export const useAuth=()=>({user:{id:USER},loading:false});
export const useActivePersonId=()=>({activePersonId:PERSON});
export const getLocalFirstAuthUser=async()=>({data:{user:{id:USER}},error:null});
export const supabase={auth:{getUser:getLocalFirstAuthUser}};
export const useHapticFeedback=()=>({trigger:()=>{}});
export const useToast=()=>({showSuccess:()=>{},showError:()=>{}});
export const useRegistrosSaude=()=>({registros:[],isLoading:false});
export const useHealthReminders=()=>({reminders:[],isLoading:false});
const change=()=>window.dispatchEvent(new Event('vault-qa-route'));
const subscribe=fn=>{window.addEventListener('vault-qa-route',fn);window.addEventListener('popstate',fn);return()=>{window.removeEventListener('vault-qa-route',fn);window.removeEventListener('popstate',fn);}};
export const usePathname=()=>useSyncExternalStore(subscribe,()=>location.pathname);
export const useSearchParams=()=>new URLSearchParams(useSyncExternalStore(subscribe,()=>location.search));
const router={push:href=>{history.pushState(null,'',href);change()},replace:href=>{history.replaceState(null,'',href);change()},back:()=>history.back()};
export const useRouter=()=>router;
export default function Link({href,children,onClick,...rest}){return <a href={href} {...rest} onClick={e=>{onClick?.(e);if(!e.defaultPrevented){e.preventDefault();router.push(href);}}}>{children}</a>}
export const useExperienceContext=()=>Array.from({length:12},(_,i)=>({key:'care-'+i,category:i<7?'acesso':i<9?'tratamento':'rotina',phenomenon:i<6?'withdrawal':i===6?'prescription':'other',state:i===11?'histórico':'atual',label:'Cuidado QA '+i,provenance:'Fixture sintética',href:'/saude/medicamentos'}));
`;
const entry=String.raw`
import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {VitalScreen} from '@/components/vital/VitalScreen';
import {ExperienceContextPanel} from '@/components/saude/ExperienceContextPanel';
import {requestTopModalDismiss} from '@/hooks/useModalGuard';
import {db,USER,PERSON,usePathname,useRouter} from './fixture';
window.qa={state:async()=>Object.fromEntries(await Promise.all(['locais','vital_workout_sessions','vital_meals','vital_training_plans','vital_nutrition_plans','syncQueue'].map(async k=>[k,await db.table(k).toArray()]))),back:requestTopModalDismiss};
function App(){const [ready,setReady]=useState(false),route=usePathname(),router=useRouter();useEffect(()=>{db.table('persons').put({id:PERSON,user_id:USER}).then(()=>setReady(true));},[]);if(!ready)return null;
if(route==='/')return <main><button onClick={()=>router.push('/saude/vital?return_to=%2F')}>Abrir Vital</button><ExperienceContextPanel origin="/" showSummary={false}/></main>;
if(route==='/saude/minha-saude')return <ExperienceContextPanel origin="/saude/minha-saude"/>;
if(!route.startsWith('/saude/vital'))return <main>Destino QA</main>;
const area=route.endsWith('/treinos')?'training':route.endsWith('/nutricao')?'nutrition':route.endsWith('/planos')?'plans':route.endsWith('/evolucao')?'progress':'hub';return <VitalScreen area={area}/>;}
createRoot(document.getElementById('root')).render(<App/>);
`;
(async()=>{
 let server,browser;
 try{
  fs.writeFileSync(path.join(dir,'fixture.tsx'),fixture);fs.writeFileSync(path.join(dir,'entry.tsx'),entry);
  const mocks=new Set(['@/hooks/useAuth','@/hooks/useActivePersonId','@/hooks/useVitalRuntime','@/hooks/useRegistrosSaude','@/hooks/useHealthReminders','@/lib/db','@/lib/supabase/local-auth','@/lib/supabase/client','@/lib/haptics','@/components/ToastProvider','@/contexts/HealthIntelligenceContext','next/navigation','next/link']);
  await esbuild.build({entryPoints:[path.join(dir,'entry.tsx')],bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(dir,'ui.js'),nodePaths:[path.join(root,'node_modules')],define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'isolated-fixture',setup(build){build.onResolve({filter:/^(?:@\/|next\/)/},a=>{if(mocks.has(a.path))return {path:path.join(dir,'fixture.tsx')};return a.path.startsWith('@/')?build.resolve(path.join(root,a.path.slice(2)),{resolveDir:root,kind:a.kind}):undefined;});}}]});
  require('node:child_process').execFileSync(path.join(root,'node_modules/.bin/tailwindcss'),['-i','app/globals.css','-o',path.join(dir,'ui.css'),'--minify'],{cwd:root,stdio:'ignore'});
  // Use the same font families as app/layout.tsx, locally bundled into the fixture.
  const fonts=[['Inter','inter',400],['Inter','inter',500],['Inter','inter',600],['Inter','inter',700],['Inter','inter',800],['Space Grotesk','space-grotesk',500],['Space Grotesk','space-grotesk',600],['Space Grotesk','space-grotesk',700],['IBM Plex Mono','ibm-plex-mono',400],['IBM Plex Mono','ibm-plex-mono',500]];
  const face=fonts.map(([family,id,weight])=>{const file=path.join(external,'node_modules','@fontsource',id,'files',id+'-latin-'+weight+'-normal.woff2');const dest=id+'-'+weight+'.woff2';fs.copyFileSync(file,path.join(dir,dest));return '@font-face{font-family:"'+family+'";font-weight:'+weight+';font-display:block;src:url(/'+dest+') format("woff2")}';}).join('\n');
  fs.appendFileSync(path.join(dir,'ui.css'),'\n'+face+'\n:root{--font-body:"Inter";--font-display:"Space Grotesk";--font-mono:"IBM Plex Mono"} body{font-family:var(--font-body),sans-serif;min-height:100dvh}');
  fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/ui.css"></head><body><div id="root"></div><script src="/ui.js"></script></body></html>');
  server=http.createServer((request,response)=>{const route=request.url.split('?')[0];const file=route==='/'||route.startsWith('/saude/')?'index.html':route.slice(1);if(!['index.html','ui.js','ui.css'].includes(file)&&! /^[a-z-]+-\d+\.woff2$/.test(file)){response.writeHead(404).end();return;}response.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.woff2')?'font/woff2':'text/html');response.end(fs.readFileSync(path.join(dir,file)));});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
  const chromium=(await import(pathToFileURL(req.resolve('@sparticuz/chromium')).href)).default;
  browser=await pw.launch({...(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{executablePath:await chromium.executablePath(),args:chromium.args}),headless:true});
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});
  const errors=[];p.on('console',m=>{if(m.type()==='warning'||m.type()==='error')console.log('BROWSER',m.text().slice(0,400))});p.on('pageerror',error=>errors.push(error.message));
  p.on('requestfailed',r=>console.log('REQFAIL',r.url().slice(0,120),r.failure()));p.on('response',r=>{if(r.url().endsWith('.woff2'))console.log('FONTRESP',r.status(),r.url())});await p.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
  const button=name=>p.getByRole('button',{name,exact:true});
  const state=()=>p.evaluate(()=>window.qa.state());
  const shot=async(name)=>{await p.evaluate(()=>document.fonts.ready);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await p.screenshot({path:path.join(evidence,name+'.png')});};
  await p.goto(origin);await p.evaluate(()=>document.fonts.ready);
  await p.waitForFunction(()=>document.querySelector('main button'));await p.evaluate(async()=>{try{await document.fonts.load('400 16px Inter')}catch(e){console.error(e.message)}});console.log(await p.evaluate(()=>{const e=document.querySelector('main button'),c=getComputedStyle(e),r=e.getBoundingClientRect();return {body:document.body.innerText.slice(0,600),style:[c.display,c.visibility,c.fontFamily,c.fontSize,c.lineHeight,c.color],rect:[r.width,r.height],font:[...document.fonts].map(f=>[f.family,f.weight,f.status]),errors:window.errors}}));await p.screenshot({path:path.join(evidence,'entry.png')});await button('Abrir Vital').click({timeout:5000});await p.getByText('Meu dia',{exact:true}).waitFor();await p.screenshot({path:path.join(evidence,'hub.png')});
  await button('Treinos').click();await shot('training');await button('Registrar treino').click();await shot('workout-editor');
  await p.getByLabel('Nome do treino').fill('Treino QA');await button('Musculação').click();
  await p.getByRole('button',{name:/Local do treino/}).click();await shot('location-picker');await button('Cadastrar novo local').click();await p.getByLabel('Nome do local *').fill('Academia QA');await button('Salvar local e vincular').click();
  await p.getByText('Academia QA',{exact:true}).waitFor();
  await button('Iniciar').click();await button('Pausar').click();await button('Retomar').click();await button('Encerrar').click();await p.screenshot({path:path.join(evidence,'workout.png')});
  await button('Registrar sessão realizada').click();await p.waitForFunction(async()=> (await window.qa.state()).vital_workout_sessions.length===1);
  let s=await state();assert.equal(s.locais.length,1);assert.equal(s.vital_workout_sessions[0].location_id,s.locais[0].id);assert.equal(s.vital_workout_sessions[0].status,'completed');assert(s.vital_workout_sessions[0].started_at&&s.vital_workout_sessions[0].ended_at);console.log('PASS treino/cronômetro/local relacional persistidos');
  await button('Nutrição').click();await shot('nutrition');await p.getByRole('button',{name:/Registrar Almoço/i}).click();await shot('meal-editor');await button('Adicionar alimento').click();await shot('food-picker');await button('+ Cadastrar alimento').click();await button('Cadastrar e adicionar').click();await p.getByText('Informe o nome do alimento.',{exact:true}).waitFor();await shot('food-validation');await p.getByLabel('Nome do alimento *').fill('Arroz QA');await button('Cadastrar e adicionar').click();await p.waitForFunction(()=>Array.from(document.querySelectorAll('input[aria-label="Nome do alimento"]')).some(e=>e.value==='Arroz QA'));assert.equal(await p.getByRole('textbox',{name:'Nome do alimento'}).first().inputValue(),'Arroz QA');assert(await p.locator('[data-vault-sheet-footer]').getByRole('button',{name:'Salvar refeição'}).isVisible());await button('Salvar refeição').click();await p.waitForFunction(async()=> (await window.qa.state()).vital_meals.length===1);console.log('PASS refeição persistida');
  await button('Evolução').click();await p.getByText('Evolução corporal',{exact:true}).waitFor();await p.screenshot({path:path.join(evidence,'progress.png')});
  await button('Planos').click();await button('Nova ficha').click();await p.getByRole('textbox',{name:'Nome',exact:true}).fill('Ficha QA');await p.screenshot({path:path.join(evidence,'plan.png')});assert(await p.evaluate(()=>window.qa.back()));await p.getByRole('alertdialog').getByText('Fechar edição?',{exact:true}).waitFor();await p.getByRole('alertdialog').getByRole('button',{name:'Cancelar',exact:true}).click();await p.getByLabel('Buscar exercício').fill('Caminhada');await p.getByRole('button',{name:/Caminhada/i}).first().click();await button('Criar plano').click();await p.waitForFunction(async()=> (await window.qa.state()).vital_training_plans.length===1);console.log('PASS back prioriza modal e ficha persistida');await button('Novo plano alimentar').click();await p.getByRole('textbox',{name:'Nome',exact:true}).fill('Plano QA');await button('Criar plano').click();await p.waitForFunction(async()=> (await window.qa.state()).vital_nutrition_plans.length===1);
  await p.reload();await p.waitForFunction(()=>!!window.qa);s=await state();assert.equal(s.vital_workout_sessions.length,1);assert.equal(s.vital_meals.length,1);assert.equal(s.vital_training_plans.length,1);assert.equal(s.vital_nutrition_plans.length,1);assert(s.syncQueue.some(x=>x.table==='locais'));assert(s.syncQueue.some(x=>x.table==='vital_workout_sessions'));assert(s.syncQueue.some(x=>x.table==='vital_meals'));
  await button('Configurações do Vital').click();await p.getByText('Configurações',{exact:true}).first().waitFor();await shot('settings');await button('Voltar').click();await p.waitForURL('**/saude/vital/planos**');await button('Voltar').click();await p.waitForURL(origin);
  await p.getByRole('button',{name:/Ver rotina completa/}).click();await shot('care-groups');await p.getByRole('button',{name:/Retiradas e estoque/}).click();await p.getByText('Cuidado QA 0',{exact:true}).waitFor();await p.screenshot({path:path.join(evidence,'care.png')});assert.deepEqual(errors,[]);console.log('J02_J03_J04_FIXTURE_PASS: persisted training, local, meal; back, tabs, context. No real server/native authority.');
 }finally{await browser?.close();await new Promise(r=>server?server.close(r):r());fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
