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
import Dexie from 'dexie';
export const scope={user_id:'11111111-1111-4111-8111-111111111111',person_id:'22222222-2222-4222-8222-222222222222'};
export const db=new Dexie('cv02-vital-synthetic');
db.version(1).stores({persons:'id,user_id',locais:'id,user_id',vital_drafts:'id,user_id,person_id,[user_id+person_id],expires_at'});
export const locaisRepository={};
export const useToast=()=>({showSuccess:(s)=>window.qaToast=s,showError:(s)=>window.qaToast=s});
export const useHapticFeedback=()=>({trigger:()=>{}});
`;
const entry=`
import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {db,scope} from './fixture';
import {VitalTrainingPanel} from '@/components/vital/VitalTrainingPanel';
import {VitalNutritionPanel} from '@/components/vital/VitalNutritionPanel';
import {createVitalDraftStorage} from '@/lib/vital/drafts';
import {vitalViewMemory} from '@/lib/vital/view-preferences';
vitalViewMemory.activate(scope);
import {prepareMealEnvelope} from '@/lib/vital/nutrition-f2/persistence';
const stamp='2026-12-04T11:00:00.000Z',today='2026-12-05';
const row=(id)=>({...scope,id,created_at:stamp,updated_at:stamp,revision:1,deleted_at:null,synced:true});
const workout={...row('33333333-3333-4333-8333-333333333333'),day:'2026-12-04',title:'Treino sintético',modality:'strength',custom_modality:null,status:'completed',started_at:stamp,ended_at:'2026-12-04T11:30:00.000Z',duration_seconds:1800,active_seconds:1800,pause_seconds:0,duration_source:'declared',location_id:null,location_label:null,plan_version_id:null,rehab_program_id:null,notes:null,clock:null,items:[{id:'44444444-4444-4444-8444-444444444444',exercise:{source:'catalog',id:'walk',name:'Caminhada sintética',kind:'walk',region:null,equipment:null},duration_seconds:1800,distance_m:2000,intensity:'leve',laterality:'not_reported',adaptation:null,sets:[]}]};
const mid='55555555-5555-4555-8555-555555555555',itemid='66666666-6666-4666-8666-666666666666',operation='77777777-7777-4777-8777-777777777777';
const composition={name:'Alimento sintético',source:{provider:'manual',recordId:'fixture-manual',version:'v1',license:'fixture',retrievedAt:stamp,attribution:'Declaração sintética'},base:{value:100,unit:'g'},values:{energy_kcal:{state:'known',amount:100,unit:'kcal'}},preparation:'unknown',edibleBasis:'unknown'};
const built=prepareMealEnvelope(scope,{scope,mealId:mid,operationId:operation,items:[{id:itemid,identity:{provider:'manual',recordId:'fixture-manual',version:'v1',preparation:'unknown',presentationId:'fixture'},composition,quantity:{value:150,unit:'g'},reviewed:true}]},stamp,[]);
const meal={...row(mid),day:'2026-12-04',time:'12:00',kind:'lunch',custom_label:null,plan_version_id:null,notes:null,items:built.items,nutrition_f2:built.nutrition_f2};
const data={exercises:[],foods:[],favorites:[],workouts:[workout],trainingCheckins:[],trainingPlans:[],trainingVersions:[],meals:[meal],nutritionCheckins:[],nutritionModalities:[],nutritionPlans:[],nutritionVersions:[]};
let facts=0;const forbidden=async()=>{facts++;throw Error('No fact writer allowed in this read/reuse lab');};
const repo={snapshot:async()=>structuredClone(data),revisionHistory:async()=>[],list:async(s,t)=>t==='vital_meals'?[structuredClone(meal)]:[],saveWorkout:forbidden,saveMealF2:forbidden,saveMeal:forbidden};
const drafts=createVitalDraftStorage({db,authenticatedUser:async()=>scope.user_id,activeScope:()=>scope});
function App(){const [surface,setSurface]=useState('training'),[ready,setReady]=useState(false);
 useEffect(()=>{db.persons.put({id:scope.person_id,user_id:scope.user_id}).then(()=>setReady(true));},[]);
 window.qa={setSurface,facts:()=>facts,drafts:()=>db.vital_drafts.toArray(),workout:()=>structuredClone(workout),meal:()=>structuredClone(meal)};
 return <main className="min-h-screen bg-void p-4 text-ink-primary">{ready&&(surface==='training'?<VitalTrainingPanel repo={repo} scope={scope} today={today} drafts={drafts}/>:<VitalNutritionPanel repo={repo} scope={scope} today={today} drafts={drafts} nutritionF2Enabled={true}/>)}</main>;
}
createRoot(document.getElementById('root')).render(<App/>);
`;
(async()=>{let server,browser;try{
 fs.writeFileSync(path.join(dir,'fixture.ts'),fixture);fs.writeFileSync(path.join(dir,'entry.tsx'),entry);
 const mocks=new Set(['@/lib/db','@/lib/repositories/locais','@/components/ToastProvider','@/lib/haptics']);
 await esbuild.build({entryPoints:[path.join(dir,'entry.tsx')],bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(dir,'ui.js'),nodePaths:[path.join(root,'node_modules')],define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'isolated',setup(b){b.onResolve({filter:/^(?:@\/|next\/navigation$)/},a=>mocks.has(a.path)?{path:path.join(dir,'fixture.ts')}:b.resolve(path.join(root,a.path.slice(2)),{resolveDir:root,kind:a.kind}));}}]});
 require('node:child_process').execFileSync(path.join(root,'node_modules/.bin/tailwindcss'),['-i','app/globals.css','-o',path.join(dir,'ui.css'),'--minify'],{cwd:root,stdio:'ignore'});
 fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/ui.css"><body><div id="root"></div><script src="/ui.js"></script></body></html>');
 server=http.createServer((r,s)=>{const f=new URL(r.url,'http://localhost').pathname.slice(1)||'index.html';if(!['index.html','ui.js','ui.css'].includes(f))return s.writeHead(404).end();s.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':'text/html');s.end(fs.readFileSync(path.join(dir,f)))});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
 const chromium=(await import(pathToFileURL(req.resolve('@sparticuz/chromium')).href)).default;browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error('VITAL_BROWSER_ERROR',e.message);});await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());



 const snap=async(name,locator)=>{if(locator)await locator.scrollIntoViewIfNeeded();await page.waitForTimeout(280);await page.screenshot({path:path.join(evidence,name+'.png')});};
 const btn=name=>page.getByRole('button',{name,exact:true});
 await page.goto(origin);const recent=page.getByRole('heading',{name:'Últimas sessões'});await recent.waitFor();await snap('p18-training-recent',recent);
 assert.equal(await btn('Reutilizar').count(),0);
 const historical=page.getByRole('button',{name:/Treino sintético/}).last();await historical.click();
 const editor=page.getByRole('dialog',{name:'Treino'});await editor.waitFor();await page.getByRole('heading',{name:'Editar sessão'}).waitFor();await snap('p18-training-historical-edit');
 await editor.locator('[data-vault-sheet-footer]').getByRole('button',{name:'Fechar',exact:true}).click();const confirm=page.getByRole('alertdialog');await confirm.waitFor();await confirm.getByRole('button',{name:'Fechar',exact:true}).click();await editor.waitFor({state:'hidden'});
 await btn('Reutilizar').click();await editor.waitFor();await page.getByRole('heading',{name:'Nova sessão'}).waitFor();await snap('p18-training-new-draft');assert.equal(await page.evaluate(()=>window.qa.facts()),0);
 assert(await editor.getByRole('button',{name:'Registrar sessão realizada',exact:true}).count());
 await editor.locator('[data-vault-sheet-footer]').getByRole('button',{name:'Fechar',exact:true}).click();await confirm.waitFor();await confirm.getByRole('button',{name:'Fechar',exact:true}).click();await editor.waitFor({state:'hidden'});assert.equal(await page.evaluate(()=>window.qa.facts()),0);
 console.log('CV02_VITAL_TRAINING_PASS recent -> historical editor -> close -> reuse existing authority; no new fact, discovery 4 actions (including explicit close confirmation)');
 await page.evaluate(()=>window.qa.setSurface('nutrition'));const recentMeal=page.getByText('Repetir refeição recente',{exact:true});await recentMeal.waitFor();await recentMeal.click();await snap('p19-nutrition-recent',recentMeal);
 await page.getByRole('button',{name:/Almoço.*04\/12\/2026/}).click();await page.getByRole('heading',{name:'Repetir prato',exact:true}).waitFor();await snap('p19-nutrition-repeat-intent');assert.equal(await page.evaluate(()=>window.qa.facts()),0);
 await btn('Revisar antes de confirmar').click();await page.getByRole('button',{name:/Revisar e preparar confirmação/}).waitFor();await snap('p19-nutrition-review-draft');const stored=await page.evaluate(()=>window.qa.drafts());const d=stored.find(r=>r.kind==='meal_f2');assert(d&&d.payload.phase==='editing'&&d.payload.draft.items.every(i=>!i.reviewed));assert.equal(await page.evaluate(()=>window.qa.facts()),0);assert(await page.getByRole('button',{name:/Revisar e preparar confirmação/}).isDisabled());
 console.log('CV02_VITAL_NUTRITION_PASS real repeat controller + actual Dexie draft; portions require explicit review, no new consumed fact');assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
