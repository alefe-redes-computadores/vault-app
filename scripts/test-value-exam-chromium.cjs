#!/usr/bin/env node
'use strict';
// Real exam UI and repositories, real isolated IndexedDB; synthetic auth, transport and picker ports.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),{createRequire}=require('node:module'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),external=process.env.VAULT_BROWSER_MODULES;
if(!external)throw Error('VAULT_BROWSER_MODULES missing');
const req=createRequire(path.join(external,'package.json')),esbuild=req('esbuild'),{chromium:pw}=req('playwright-core');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vault-continuity-')),evidence=process.env.VAULT_CONTEXT_EVIDENCE||path.join(os.tmpdir(),'vault-context-evidence');
fs.mkdirSync(evidence,{recursive:true});
const fixture=`
import React,{createContext,useContext} from 'react';
import Dexie from 'dexie';
export const ids={uid:'11111111-1111-4111-8111-111111111111',p1:'22222222-2222-4222-8222-222222222222',p2:'33333333-3333-4333-8333-333333333333',order:'44444444-4444-4444-8444-444444444444',session:'55555555-5555-4555-8555-555555555555',item1:'66666666-6666-4666-8666-666666666666',item2:'77777777-7777-4777-8777-777777777777',link1:'88888888-8888-4888-8888-888888888888',link2:'99999999-9999-4999-8999-999999999999'};
export const Scope=createContext({uid:ids.uid,pid:ids.p1});
export const useAuth=()=>({user:{id:useContext(Scope).uid}});
export const useActivePersonId=()=>({activePersonId:useContext(Scope).pid});
const params=new URLSearchParams('id='+ids.order);
export const useRouter=()=>({push:()=>{},replace:()=>{}});
export const useSearchParams=()=>params;
export const getLocalTodayISO=()=> '2026-12-05';
export const db=new Dexie('value-exams-synthetic');
const stores={persons:'id,user_id',exam_orders:'id,person_id',exam_order_items:'id,person_id,order_id',exam_sessions:'id,person_id,order_id',exam_session_items:'id,person_id,session_id,exam_order_item_id',clinical_assets:'id,person_id',clinical_asset_links:'id,person_id,asset_id',consultas:'id,person_id',medicos:'id,user_id',consultation_exam_order_links:'id,person_id,order_id',syncQueue:'++id'};
for(const k of ['rehab_programs_m5','rehab_sessions_m5','hospitalizations_a5','hospitalization_events_a5','hospitalization_discharge_a5','vaccination_events_a8','procedure_events_a9','sensitivity_events_a9','surgery_journey_events_a7','surgical_intents_a7m5','rehab_milestones_m5'])stores[k]='id,person_id';
db.version(1).stores(stores);
export const getLocalFirstAuthUser=async()=>({data:{user:{id:ids.uid}},error:null});
export const enfileirarOperacao=async(table,op,payload)=>db.syncQueue.add({table,op,payload});
export const solicitarProcessamentoSync=()=>{};
export const supabase={auth:{getUser:async()=>({data:{user:{id:ids.uid}},error:null})},storage:{from:()=>({upload:async()=>({error:{message:'synthetic offline transport',statusCode:'503'}})})}};
export const hasNativeClinicalCacheM3=()=>false,readClinicalCacheM3=async()=>null,writeClinicalCacheM3=async()=>{},cachedClinicalUriM3=async()=>null;
export const checkExamNotificationStateM2=async()=> 'web',requestExactExamAlarmsM2=async()=>{};
export const CustomDatePicker=({label,value,onChange})=>React.createElement('label',null,label,React.createElement('input',{'aria-label':label,value,onChange:e=>onChange(e.target.value)}));
export const HealthTimePicker=({value,onChange})=>React.createElement('input',{'aria-label':'Horário sintético',value,onChange:e=>onChange(e.target.value)});
export const HealthRelationPicker=({children,value,onValueChange})=>React.createElement('select',{value,onChange:e=>onValueChange(e.target.value)},children);
export async function seed(){
 const stamp='2026-12-01T00:00:00.000Z',base={user_id:ids.uid,person_id:ids.p1,created_at:stamp,updated_at:stamp,deleted_at:null,synced:false};
 await db.persons.bulkPut([{id:ids.p1,user_id:ids.uid},{id:ids.p2,user_id:ids.uid}]);
 await db.exam_orders.put({...base,id:ids.order,title:'Pedido sintético',order_kind:'medical_request',requested_on:'2026-12-01'});
 await db.exam_order_items.bulkPut([{...base,id:ids.item1,order_id:ids.order,name:'Exame coletado',status:'collected',collected_at:stamp},{...base,id:ids.item2,order_id:ids.order,name:'Exame pendente',status:'scheduled'}]);
 await db.exam_sessions.put({...base,id:ids.session,order_id:ids.order,scheduled_at:'2026-12-10T12:00:00.000Z',timezone_name:'America/Sao_Paulo',laboratory_name:'Laboratório sintético',status:'scheduled',prep_minutes:null,prep_instructions:null,prep_confirmed_by_user:false,note:null,appointment_reminder_opt_in:false,prep_reminder_opt_in:false,result_reminder_opt_in:false});
 await db.exam_session_items.bulkPut([{...base,id:ids.link1,order_id:ids.order,session_id:ids.session,exam_order_item_id:ids.item1,status:'collected',collected_at:stamp},{...base,id:ids.link2,order_id:ids.order,session_id:ids.session,exam_order_item_id:ids.item2,status:'scheduled'}]);
}
`;
const entry=`
import React,{useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {Scope,ids,db,seed} from './fixture';
import Orders from '@/app/saude/exames/pedidos/page';
import {requestTopModalDismiss} from '@/hooks/useModalGuard';
function App(){
 const [pid,setPerson]=useState(ids.p1),[ready,setReady]=useState(false);
 useEffect(()=>{db.exam_orders.count().then(n=>n?undefined:seed()).then(()=>setReady(true));},[]);
 window.qa={ids,setPerson,back:requestTopModalDismiss,seed,queue:()=>db.syncQueue.toArray(),state:async()=>({sessions:await db.exam_sessions.toArray(),items:await db.exam_order_items.toArray(),links:await db.exam_session_items.toArray(),assets:await db.clinical_assets.toArray(),assetsLinks:await db.clinical_asset_links.toArray()}),revise:()=>db.exam_sessions.update(ids.session,{updated_at:new Date().toISOString()}),reviseItem:()=>db.exam_order_items.update(ids.item2,{updated_at:new Date().toISOString()})};
 return <Scope.Provider value={{uid:ids.uid,pid}}>{ready&&<Orders/>}</Scope.Provider>;
}
createRoot(document.getElementById('root')).render(<App/>);
`;
(async()=>{let server,browser;try{
 fs.writeFileSync(path.join(dir,'fixture.ts'),fixture);fs.writeFileSync(path.join(dir,'entry.tsx'),entry);
 const mocks=new Set(['@/hooks/useAuth','@/hooks/useActivePersonId','next/navigation','@/lib/db','@/lib/supabase/local-auth','@/lib/supabase/client','@/lib/sync/enfileirarOperacao','@/lib/clinical-exams-m2/notifications','@/lib/health-utils','@/components/DatePicker','@/components/saude/HealthTimePicker','@/components/saude/HealthRelationPicker']);
 await esbuild.build({entryPoints:[path.join(dir,'entry.tsx')],bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(dir,'ui.js'),nodePaths:[path.join(root,'node_modules')],define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'isolated',setup(b){b.onResolve({filter:/^\.\/cache$/},a=>a.importer.includes('clinical-exams-m3')?{path:path.join(dir,'fixture.ts')}:undefined);b.onResolve({filter:/^@\/lib\/clinical-exams-m3\/cache$/},()=>({path:path.join(dir,'fixture.ts')}));b.onResolve({filter:/^(?:@\/|next\/navigation$)/},a=>mocks.has(a.path)?{path:path.join(dir,'fixture.ts')}:b.resolve(path.join(root,a.path.slice(2)),{resolveDir:root,kind:a.kind}));}}]});
 require('node:child_process').execFileSync(path.join(root,'node_modules/.bin/tailwindcss'),['-i','app/globals.css','-o',path.join(dir,'ui.css'),'--minify'],{cwd:root,stdio:'ignore'});
 fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/ui.css"><body><div id="root"></div><script src="/ui.js"></script></body></html>');
 server=http.createServer((r,s)=>{const f=new URL(r.url,'http://localhost').pathname.slice(1)||'index.html';if(!['index.html','ui.js','ui.css'].includes(f))return s.writeHead(404).end();s.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':'text/html');s.end(fs.readFileSync(path.join(dir,f)))});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
 const chromium=(await import(pathToFileURL(req.resolve('@sparticuz/chromium')).href)).default;browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});const errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());


 const modal=page.getByRole('alertdialog'),btn=name=>page.getByRole('button',{name,exact:true}),queue=()=>page.evaluate(()=>window.qa.queue()),state=()=>page.evaluate(()=>window.qa.state());
 const closed=()=>modal.waitFor({state:'hidden'});
 const confirm=async name=>{await modal.getByRole('button',{name,exact:true}).click();await closed();};
 await page.goto(origin);await btn('Cancelar sessão').waitFor();
 for(const width of [320,360,390,430]){await page.setViewportSize({width,height:844});await page.screenshot({path:path.join(evidence,'exam-session-'+width+'.png'),fullPage:true,animations:'disabled'});}await page.setViewportSize({width:390,height:844});
 const before=await state();assert.equal((await queue()).length,0);
 await btn('Cancelar sessão').click();await modal.waitFor();await page.keyboard.press('Escape');await closed();assert.deepEqual(await state(),before);assert.equal((await queue()).length,0);
 await btn('Cancelar sessão').click();await modal.waitFor();await page.evaluate(()=>window.qa.revise());await closed();assert.equal((await queue()).length,0);
 await btn('Cancelar sessão').click();await modal.waitFor();await page.evaluate(()=>window.qa.setPerson(window.qa.ids.p2));await closed();assert.equal((await queue()).length,0);
 await page.evaluate(()=>window.qa.setPerson(window.qa.ids.p1));await btn('Cancelar sessão').waitFor();
 await btn('Cancelar sessão').click();await modal.waitFor();await confirm('Cancelar sessão');
 let after=await state();assert.equal(after.sessions[0].status,'completed');assert.equal(after.items.find(i=>i.name==='Exame coletado').status,'collected');assert.equal(after.items.find(i=>i.name==='Exame pendente').status,'pending');assert.equal(after.links.find(l=>l.status==='collected').id,before.links[0].id);assert((await queue()).length>0);console.log('VEX07_EXAM_CANCEL_PASS real M2 Dexie writer, collected facts preserved');
 await page.evaluate(()=>window.qa.seed());await btn('Remarcar para data abaixo').waitFor();
 await page.getByRole('textbox',{name:'Data',exact:true}).first().fill('2026-12-20');await page.getByRole('textbox',{name:'Horário sintético'}).first().fill('14:00');
 const beforeRebook=(await queue()).length;
 await btn('Remarcar para data abaixo').click();await modal.waitFor();await page.keyboard.press('Escape');await closed();assert.equal((await queue()).length,beforeRebook);
 await btn('Remarcar para data abaixo').click();await modal.waitFor();await confirm('Remarcar');after=await state();assert.equal(after.sessions.length,2);assert.equal(after.sessions.filter(s=>s.status==='scheduled').length,1);assert.equal(after.items.find(i=>i.name==='Exame coletado').status,'collected');console.log('VEX07_EXAM_RESCHEDULE_PASS real M2 transaction');
 const docs=page.getByRole('region',{name:'Laudos e documentos do pedido'});await docs.getByLabel('Escolher laudo ou pedido').setInputFiles({name:'synthetic.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\\n1 0 obj\\n<<>>\\nendobj\\n%%EOF\\n')});
 await docs.getByRole('checkbox',{name:/Exame coletado/}).check();await docs.getByRole('checkbox',{name:/Exame pendente/}).check();await docs.getByRole('checkbox',{name:/Conferi o arquivo/}).check();
 const save=docs.getByRole('button',{name:'Salvar um arquivo e vincular',exact:true});
 const q0=(await queue()).length;await save.click();await modal.waitFor();await page.keyboard.press('Escape');await closed();assert.equal((await queue()).length,q0);
 await save.click();await modal.waitFor();await page.evaluate(()=>window.qa.reviseItem());await closed();assert.equal((await queue()).length,q0);
 await save.click();await modal.waitFor();await confirm('Vincular');after=await state();assert.equal(after.assets.length,1);assert.equal(after.assetsLinks.filter(l=>!l.deleted_at).length,2);assert.equal(after.assets[0].upload_status,'failed');
 await save.click();await modal.waitFor();await confirm('Vincular');after=await state();assert.equal(after.assets.length,1);assert.equal(after.assetsLinks.filter(l=>!l.deleted_at).length,2);
 const unlink=docs.getByRole('button',{name:'Desvincular sem apagar o arquivo'}).first();await unlink.click();await modal.waitFor();await page.keyboard.press('Escape');await closed();assert.equal((await state()).assetsLinks.filter(l=>!l.deleted_at).length,2);
 await unlink.click();await modal.waitFor();await confirm('Desvincular');after=await state();assert.equal(after.assets.length,1);assert.equal(after.assetsLinks.filter(l=>!l.deleted_at).length,1);assert.deepEqual(errors,[]);console.log('VEX07_EXAM_ASSETS_PASS real M3 Dexie writer, synthetic offline transport, retry dedup and shared asset preservation');
 await docs.getByRole('button',{name:'Autorização / preparo da sessão',exact:true}).click();
 await docs.getByLabel('Escolher laudo ou pedido').setInputFiles({name:'authorization-qa.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\\n2 0 obj\\n<<>>\\nendobj\\n%%EOF\\n')});
 const authItems=docs.getByRole('group',{name:'Exames individualmente autorizados'});await authItems.getByRole('checkbox',{name:/Exame pendente/}).check();
 await docs.getByRole('checkbox',{name:/Conferi o arquivo/}).check();await save.click();
 await docs.getByText('1 de 2 itens solicitados com autorização individual conferida e vinculada.',{exact:false}).waitFor();
 after=await state();assert.equal(after.assetsLinks.filter(l=>l.note==='VAULT_EXAM_AUTHORIZATION_REVIEWED_V1'&&l.entity_type==='exam_order_item'&&!l.deleted_at).length,1);assert.equal(after.items.find(i=>i.id===before.items.find(i=>i.name==='Exame pendente').id).status,'scheduled');
 const prep=page.getByRole('region',{name:'Importar preparo documentado'});await prep.waitFor();const authAsset=after.assets.find(a=>a.filename==='authorization-qa.pdf');
 await prep.locator('select').selectOption(authAsset.id);await prep.getByRole('textbox',{name:'Orientação real conferida'}).fill('Orientação sintética de laboratório sem duração.');await prep.getByRole('checkbox',{name:/Conferi a orientação/}).check();await prep.getByRole('button',{name:'Registrar preparo conferido'}).click();
 await page.getByText('Fonte do preparo: authorization-qa.pdf',{exact:true}).waitFor();after=await state();const active=after.sessions.find(s=>s.status==='scheduled');assert.equal(active.prep_confirmed_by_user,true);assert.equal(active.prep_minutes,null);assert.equal(active.prep_reminder_opt_in,false);assert.match(active.note,/instructionSourceAssetId/);
 await page.screenshot({path:path.join(evidence,'exam-document-preparation-confirmed.png'),fullPage:true,animations:'disabled'});assert.deepEqual(errors,[]);console.log('J01_DOCUMENT_REVIEW_CHROMIUM_PASS explicit partial authorization, source-linked preparation, no inferred duration');

 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
