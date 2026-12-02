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
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vault-one-j01-'));
const evidence=process.env.VAULT_J01_EVIDENCE||path.join(os.tmpdir(),'vault-one-j01-evidence');
fs.mkdirSync(evidence,{recursive:true});
const authorityOnly=process.env.VAULT_J01_AUTHORITY_ONLY==='1';
const fixture=[
"import Dexie from 'dexie';",
"import {createMacro02DeviceAuthorityR5} from '@/lib/dose-premium/cutover-device-authority-r5';",
"export const USER='10000000-0000-4000-8000-000000000001', PERSON='20000000-0000-4000-8000-000000000001', EPOCH='11111111-1111-4111-8111-111111111111';",
"export const db=new Dexie('one-vault-j01-synthetic');",
"db.version(1).stores({medicamentos:'id,user_id,person_id',doseLogs:'id,user_id,person_id,medicamento_id,data,horario',syncQueue:'id,chave'});",
"export const useAuth=()=>({user:{id:USER},loading:false});",
"export const useActivePersonId=()=>({activePersonId:PERSON});",
"export const useMacro02ModeR5=()=> 'premium';",
"export const getLocalFirstAuthUser=async()=>({data:{user:{id:USER}},error:null});",
"export const supabase={auth:{getUser:getLocalFirstAuthUser,onAuthStateChange:()=>({data:{subscription:{unsubscribe:()=>{}}}})} };",
"let scenario='premium';const enrollment={format:'macro02-enrollment-r3',account_id:USER,state:'premium',epoch:EPOCH,minimum_protocol:3,generation:2};const marker={format:'macro02-device-r5',account_id:USER,epoch:EPOCH,generation:2,local_sha256:'a'.repeat(64),remote_sha256:'b'.repeat(64)};",
"const core=createMacro02DeviceAuthorityR5({localAccount:async()=>USER,online:()=>true,readRemote:async()=>{await new Promise(r=>setTimeout(r,100));if(scenario==='unavailable')throw Error('fixture transport offline');return enrollment;},readDevice:async()=>scenario==='hold'?null:scenario==='invalid-marker'?{...marker,account_id:PERSON}:marker,queue:()=>db.table('syncQueue').toArray()});export const macro02DeviceAuthorityR5=()=>core;",
"for(const e of ['online','offline','pageshow','pagehide','vault:macro02-device'])window.addEventListener(e,()=>core.invalidate());document.addEventListener('visibilitychange',()=>core.invalidate());",
"export const authorityScenario=(s,emit=true)=>{scenario=s;if(emit)window.dispatchEvent(new Event('vault:macro02-device'));};export const authorityProbe=()=>core.prepareWrite(USER).then(async a=>{await a.assertCurrent();await a.assertFinalQueue();return a.writer;},()=> 'blocked');",
"export const prepareMacro02ClinicalWrite=async(uid)=>{if(uid!==USER)throw Error('fixture scope');return {writer:'premium',epoch:EPOCH,assertCurrent:async()=>{},assertFinalQueue:async()=>{}}};",
"export const runMacro02ResidualWrite=()=>{throw Error('unexpected residual writer')};",
"export const getLocalTodayISO=()=> '2026-11-25';",
"export const useHapticFeedback=()=>({trigger:()=>{}});"
].join('\n');
const entry=[
"import React,{useEffect,useState} from 'react';",
"import {createRoot} from 'react-dom/client';",
"import {PendingDosesModal} from '@/components/PendingDosesModal';",
"import {doseLogsRepository} from '@/lib/repositories/doseLogs';",
"import {captureHomeDoseReview} from '@/lib/dose-premium/home-review';",
"import {db,USER,PERSON,EPOCH,getLocalTodayISO,authorityScenario,authorityProbe} from './fixture';",
"const day=getLocalTodayISO();",
"const ids=['30000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000003'];",
"const slots=Array.from({length:14},(_,i)=>({id:ids[i<4?0:i<11?1:2],hour:String(i).padStart(2,'0')+':00'}));",
"async function init(){if(await db.table('medicamentos').count())return;for(let i=0;i<3;i++)await db.table('medicamentos').add({id:ids[i],user_id:USER,person_id:PERSON,nome:'QA '+['A','B','C'][i],dosagem:'1 mg',forma_farmaceutica:'capsula',tipo_uso:'continuo',status:'ativo',estoque_quantidade:[16,16,0][i],estoque_ciclo_id:i===1?null:EPOCH,estoque_unidade_medida:'cápsulas',updated_at:'2026-11-24T00:00:00Z',synced:true});}",
"async function load(){const meds=await db.table('medicamentos').toArray(),logs=await db.table('doseLogs').toArray();return slots.flatMap(s=>{if(logs.some(x=>x.medicamento_id===s.id&&x.horario===s.hour&&(x.tomado_em||x.ignorado_em)))return [];const med=meds.find(x=>x.id===s.id);return [{medicamentoId:s.id,nome:med.nome,formato:'capsula',data:day,horario:s.hour,diaLabel:'Hoje',stockUnavailable:med.estoque_quantidade===0,review:{...captureHomeDoseReview({user_id:USER,person_id:PERSON,medicamento_id:s.id,data:day,horario:s.hour},logs,1),stockRow:med,presentation:['capsula','1 mg','capsula','']}}];});}",
"async function resolve(d,r){const at=r.kind==='scheduled'?new Date(d.data+'T'+d.horario+':00Z').toISOString():r.kind==='custom'?new Date(r.takenAtLocal).toISOString():new Date().toISOString();const id=await doseLogsRepository.setStatus({personId:PERSON,medicamentoId:d.medicamentoId,data:d.data,horario:d.horario,status:r.kind==='ignored'?'ignored':'taken',motivo:r.kind==='ignored'?r.motivo:undefined,tomadoEm:r.kind==='ignored'?undefined:at,quantidade:r.confirmation?.quantity,unit:r.confirmation?.unit,expected:d.review.expected,onlyIfPending:true,adjustStock:r.confirmation?.adjustStock??false,requireRegisteredStock:r.requireRegisteredStock,requireKnownEmptyStock:r.requireKnownEmptyStock});const row=await db.table('doseLogs').get(id);if(!row||row.person_id!==PERSON||row.medicamento_id!==d.medicamentoId)throw Error('fixture readback failed');}",
"window.qa={authorityScenario,authorityProbe,state:async()=>({meds:await db.table('medicamentos').toArray(),logs:await db.table('doseLogs').toArray(),queue:await db.table('syncQueue').toArray()}),duplicate:async()=>{const s=slots[0];try{await doseLogsRepository.setStatus({personId:PERSON,medicamentoId:s.id,data:day,horario:s.hour,status:'taken',tomadoEm:day+'T00:00:00Z',quantidade:1,unit:{unidade_dose:'capsule',unidade_dose_rotulo:null,fonte_unidade:'declared'},expected:null,onlyIfPending:true,adjustStock:true,requireRegisteredStock:true});return false}catch{return true}}};",
"function App(){const [rows,setRows]=useState([]),[ready,setReady]=useState(false);useEffect(()=>{void init().then(load).then(x=>{setRows(x);setReady(true)})},[]);return <><output id='remaining'>{rows.length}</output>{ready&&<PendingDosesModal isOpen onClose={()=>{}} doses={rows} onResolveDose={async(d,r)=>{await resolve(d,r);setRows(await load())}} isProcessingDose={null} onExpand={()=>{}}/>}</>}",
"createRoot(document.getElementById('root')).render(<App/>);"
].join('\n');
(async()=>{
 let server,browser;
 try{
  fs.writeFileSync(path.join(dir,'fixture.ts'),fixture);fs.writeFileSync(path.join(dir,'entry.tsx'),entry);
  const mocks=new Set(['@/hooks/useAuth','@/hooks/useActivePersonId','@/hooks/useMacro02ModeR5','@/lib/db','@/lib/supabase/local-auth','@/lib/supabase/client','@/lib/sync/macro02-authority','@/lib/sync/macro02-residual-write','@/lib/health-utils','@/lib/haptics']);
  if(authorityOnly){mocks.delete('@/hooks/useMacro02ModeR5');mocks.add('@/lib/sync/macro02-device-r5');}
  await esbuild.build({entryPoints:[path.join(dir,'entry.tsx')],bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(dir,'ui.js'),nodePaths:[path.join(root,'node_modules')],define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'isolated-fixture',setup(build){build.onResolve({filter:/^(?:@\/|next\/link$)/},a=>{if(a.path==='next/link')return {path:a.path,namespace:'fixture'};if(mocks.has(a.path))return {path:path.join(dir,'fixture.ts')};if(a.path==='@/components/DormantPendingDosesModal'||(!authorityOnly&&a.path==='@/components/saude/Macro02AuthorityHoldR5'))return {path:a.path,namespace:'fixture'};return build.resolve(path.join(root,a.path.slice(2)),{resolveDir:root,kind:a.kind});});build.onLoad({filter:/.*/,namespace:'fixture'},a=>({loader:'ts',resolveDir:root,contents:a.path==='next/link'?"import React from 'react';export default function Link(p){return React.createElement('a',p)}":a.path.includes('Hold')?"export function Macro02AuthorityHoldR5(){throw Error('unexpected fixture authority hold')}":"export function DormantPendingDosesModal(){throw Error('unexpected legacy UI')}"}));}}]});
  require('node:child_process').execFileSync(path.join(root,'node_modules/.bin/tailwindcss'),['-i','app/globals.css','-o',path.join(dir,'ui.css'),'--minify'],{cwd:root,stdio:'ignore'});
  // Use the same font families as app/layout.tsx, locally bundled into the fixture.
  const fonts=[['Inter','inter',400],['Inter','inter',500],['Inter','inter',600],['Inter','inter',700],['Inter','inter',800],['Space Grotesk','space-grotesk',500],['Space Grotesk','space-grotesk',600],['Space Grotesk','space-grotesk',700],['IBM Plex Mono','ibm-plex-mono',400],['IBM Plex Mono','ibm-plex-mono',500]];
  const face=fonts.map(([family,id,weight])=>{const file=path.join(external,'node_modules','@fontsource',id,'files',id+'-latin-'+weight+'-normal.woff2');return '@font-face{font-family:"'+family+'";font-weight:'+weight+';font-display:block;src:url(data:font/woff2;base64,'+fs.readFileSync(file).toString('base64')+') format("woff2")}';}).join('\n');
  fs.appendFileSync(path.join(dir,'ui.css'),'\n'+face+'\n:root{--font-body:"Inter";--font-display:"Space Grotesk";--font-mono:"IBM Plex Mono"} body{font-family:var(--font-body),sans-serif;min-height:100dvh}');
  fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/ui.css"></head><body><div id="root"></div><script src="/ui.js"></script></body></html>');
  server=http.createServer((request,response)=>{const file=request.url==='/'?'index.html':request.url.slice(1);if(!['index.html','ui.js','ui.css'].includes(file)){response.writeHead(404).end();return;}response.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html');response.end(fs.readFileSync(path.join(dir,file)));});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
  const chromium=(await import(pathToFileURL(req.resolve('@sparticuz/chromium')).href)).default;
  browser=await pw.launch({...(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{executablePath:await chromium.executablePath(),args:chromium.args}),headless:true});
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});
  const errors=[];p.on('pageerror',error=>{errors.push(error.message);console.error('BROWSER_ERROR',error.message);});
  await p.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
  const remaining=async n=>p.waitForFunction(n=>document.querySelector('#remaining')?.textContent===String(n),n,{timeout:15000});
  const state=()=>p.evaluate(()=>window.qa.state());
  const balances=s=>s.meds.map(m=>m.estoque_quantidade);
  const button=name=>p.getByRole('button',{name,exact:true});
  await p.goto(origin);await remaining(14);
  if(authorityOnly){
   await button('Revisar tomadas (14)').click();await button('cápsula').first().click();await p.getByRole('checkbox').first().check();const qty=p.getByRole('textbox',{name:'Quantidade real',exact:true}).first();await qty.fill('2');
   assert.equal(await p.evaluate(()=>window.qa.authorityProbe()),'premium');
   await p.evaluate(()=>window.qa.authorityScenario('unavailable'));await p.getByText('Conferindo autoridade de gravação…',{exact:true}).waitFor();assert(await qty.isDisabled());await p.getByText(/Sessão indisponível/).waitFor();assert(await qty.isDisabled());assert.equal(await qty.inputValue(),'2');assert.equal(await p.evaluate(()=>window.qa.authorityProbe()),'blocked');assert.equal(await p.getByText('Salvando sem duplicar dose ou estoque…',{exact:true}).count(),0);assert.equal(await p.getByText('Tudo em dia',{exact:true}).count(),0);await p.screenshot({path:path.join(evidence,'authority-unavailable.png')});
   await p.evaluate(()=>window.qa.authorityScenario('premium',false));await button('Tentar novamente').click();await p.waitForFunction(()=>!Array.from(document.querySelectorAll('input')).find(x=>x.value==='2')?.disabled);assert.equal(await qty.inputValue(),'2');assert.equal(await p.evaluate(()=>window.qa.authorityProbe()),'premium');
   await p.evaluate(()=>window.qa.authorityScenario('hold'));await p.getByRole('heading',{name:'Conferência de autoridade clínica'}).waitFor();assert.equal(await p.evaluate(()=>window.qa.authorityProbe()),'blocked');assert.equal(await button('Tentar novamente').count(),0);await p.screenshot({path:path.join(evidence,'authority-hold.png')});await p.evaluate(()=>window.qa.authorityScenario('invalid-marker'));await p.getByRole('heading',{name:'Conferência de autoridade clínica'}).waitFor();assert.equal(await p.evaluate(()=>window.qa.authorityProbe()),'blocked');assert.equal(await button('Tentar novamente').count(),0);
   assert.equal((await state()).logs.length,0);assert.equal((await state()).queue.length,0);assert.deepEqual(balances(await state()),[16,16,0]);assert.deepEqual(errors,[]);console.log('J01_AUTHORITY_REAL_CORE_PASS: actual hook + actual R5 core with synthetic device/remote ports, retries, blocked writers, draft retained, zero writes.');return;
  }
  if(process.env.VAULT_J01_VISUAL_ONLY==='1'){
   await p.evaluate(async()=>{for(const spec of ['400 16px Inter','600 16px Inter','700 16px Inter','600 16px "Space Grotesk"']){const faces=await document.fonts.load(spec);if(!faces.length||faces.some(f=>f.status!=='loaded'))throw Error('Fonte não renderizada: '+spec);}});
   await button('Revisar tomadas (14)').waitFor();await p.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent.includes('Revisar tomadas (14)')&&b.getBoundingClientRect().width>100&&b.getBoundingClientRect().height>=43));const start=await button('Revisar tomadas (14)').boundingBox();assert(start&&start.width>100&&start.height>=43);
   await p.screenshot({path:path.join(evidence,'j01-visual-overview.png')});
   await button('Revisar tomadas (14)').click();
   await p.getByText('Selecione as ocorrências realmente tomadas.',{exact:false}).waitFor();
   const label=await p.getByRole('textbox',{name:'Quantidade real',exact:true}).first().boundingBox();assert(label&&label.width>20&&label.height>15);
   assert.equal((await state()).logs.length,0);assert.equal((await state()).queue.length,0);
   await p.screenshot({path:path.join(evidence,'j01-visual-review.png')});
   console.log('J01_VISUAL_PASS: loaded production font families, measurable controls and explicit review without writes.');return;
  }
  await p.evaluate(()=>document.fonts.ready);await button('Revisar tomadas (14)').click();
  for(let i=0;i<3;i++)await button('cápsula').nth(i).click();
  for(let i=0;i<11;i++)await p.getByRole('checkbox').nth(i*2).check();
  await p.getByRole('textbox',{name:'Quantidade real',exact:true}).nth(4).fill('2');
  await button('Preencher previstas nas selecionadas').nth(0).click();await button('Preencher previstas nas selecionadas').nth(1).click();
  assert.equal(await p.getByRole('textbox',{name:'Quantidade real',exact:true}).nth(4).inputValue(),'2');
  assert.equal(await p.getByRole('textbox',{name:'Quantidade real',exact:true}).nth(11).inputValue(),'');
  await button('Salvar unidade padrão').nth(1).click();assert.equal((await state()).logs.length,0);
  assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('vault:home-dose-unit:v2:')).length),1);
  await p.getByRole('button',{name:/Confirmar selecionadas \(11\)/}).click();await remaining(10);
  await p.getByText('4 de 11 doses registradas. Confira as ocorrências não registradas.',{exact:true}).waitFor();
  let s=await state();assert.equal(s.logs.length,4);assert.deepEqual(balances(s),[12,16,0]);assert.equal(s.queue.length,4);
  await p.screenshot({path:path.join(evidence,'j01-partial.png')});console.log('PASS partial: 4 valid debits, 7 blocked, no implicit history');
  for(let i=0;i<7;i++)await p.getByRole('checkbox').nth(i*2+1).check();
  await p.getByRole('button',{name:/Confirmar selecionadas \(7\)/}).click();await remaining(3);
  s=await state();assert.equal(s.logs.length,11);assert.deepEqual(balances(s),[12,16,0]);assert.equal(s.queue.length,11);assert(s.logs.some(l=>l.quantidade===2&&l.estoque_movimento?.state==='not_applied'));
  await p.reload();await remaining(3);assert.equal((await state()).logs.length,11);assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('vault:home-dose-unit:v2:')).length),1);
  console.log('PASS historical retry and reload: 11 facts, actual quantities, 11 real outbox intents, scoped preference');
  await button('Revisar tomadas (3)').click();await button('cápsula').click();await p.getByRole('checkbox').nth(0).check();await p.getByRole('checkbox').nth(1).check();await button('Preencher previstas nas selecionadas').click();await p.getByRole('button',{name:/Confirmar selecionadas \(1\)/}).click();await remaining(2);
  await button('Revisar individualmente').click();await button('Resolver faltas').click();const checks=p.getByRole('checkbox');for(let i=0;i<await checks.count();i++)await checks.nth(i).check();await button('Confirmar falta').click();await remaining(0);
  await p.reload();await remaining(0);await p.waitForFunction(()=>!!window.qa);
  s=await state();assert.equal(s.logs.length,14);assert.equal(s.logs.filter(l=>l.tomado_em).length,12);assert.equal(s.logs.filter(l=>l.ignorado_em).length,2);assert.equal(s.queue.length,14);assert.deepEqual(balances(s),[12,16,0]);
  assert.equal(await p.evaluate(()=>window.qa.duplicate()),true);assert.deepEqual(await state(),s);assert.deepEqual(errors,[]);
  await p.screenshot({path:path.join(evidence,'j01-complete.png')});
  console.log('J01_FIXTURE_PASS: 14 persisted, 12 taken, 2 not taken, exact balances, real outbox and duplicate rejection. Authority fixture; no production sync.');
 }finally{await browser?.close();await new Promise(r=>server?server.close(r):r());fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
