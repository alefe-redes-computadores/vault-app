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
db.version(1).stores({...VITAL_STORES,...VITAL_RECIPE_STORES,persons:'id,user_id',locais:'id,user_id',medicos:'id,user_id',medicamentos:'id,user_id,person_id,[user_id+person_id]',documents:'id,[user_id+person_id]',consultas:'id,[user_id+person_id]',exames:'id,[user_id+person_id]',renovacoes:'id,[user_id+person_id]',retiradas:'id,[user_id+person_id]',cirurgias:'id,[user_id+person_id]',fornecimentos:'id,[user_id+person_id]',registros_saude:'id,[user_id+person_id]',cids:'id,[user_id+person_id]',tratamentos:'id,[user_id+person_id]',hospitais:'id,user_id',farmacias:'id,user_id',credentials:'id,[user_id+person_id]',bankCards:'id,[user_id+person_id]',vaults:'id,person_id',rehab_programs_m5:'id',syncQueue:'id,chave,table',vital_drafts:DRAFT_STORE,vital_sync_ack:VITAL_ACK_STORE});
export const warmReadCounts={};
export const WARM_PERSON='20000000-0000-4000-8000-000000000002',WARM_OWNER='10000000-0000-4000-8000-000000000002';
const warmTables=new Set(['medicamentos','documents','tratamentos','consultas','exames','renovacoes','retiradas','cirurgias','medicos','farmacias','hospitais','locais','fornecimentos','registros_saude','cids']);
db.use({stack:'dbcore',name:'qa-warm-read-counter',level:100,create:down=>({...down,table(name){const table=down.table(name);if(!warmTables.has(name))return table;return {...table,query(req){warmReadCounts[name]=(warmReadCounts[name]||0)+1;return table.query(req)},openCursor(req){warmReadCounts[name]=(warmReadCounts[name]||0)+1;return table.openCursor(req)}}}})});
const qaLedger={records:[],scopeKey:null},qaHealth={context:null,brainV4:null,isLoading:false,error:null};
export const useSharedBrainLedger=()=>qaLedger;
export const useSharedHealthIntelligence=()=>qaHealth;
const deps={db,authenticatedUser:async()=>USER,activeScope:()=>scope};
const repo=new VitalRepository(createVitalStorage({...deps,enqueue:enfileirarOperacao,dispatch:()=>{}}));
const drafts=createVitalDraftStorage(deps);
const runtime={scope,repo,drafts,loading:false,restoreBackup:async()=>{throw Error('not tested')}};
export const useVitalRuntime=()=>runtime;
export const useAuth=()=>({user:{id:USER},loading:false});
export const useActivePersonId=()=>({activePersonId:PERSON,persons:[{id:PERSON,user_id:USER}],loading:false});
export const usePrivacyMode=()=>({isPrivate:false});export const tratamentosRepository={};export const VaultBrainVoiceInput=()=>null;
export const getLocalFirstAuthUser=async()=>({data:{user:{id:USER}},error:null});
export const supabase={auth:{getUser:getLocalFirstAuthUser}};
export const useHapticFeedback=()=>({trigger:()=>{}});
export const useToast=()=>({showSuccess:()=>{},showError:()=>{}});
export const useRegistrosSaude=()=>({registros:[],isLoading:false});
export const useConsultas=()=>({consultas:[]});export const useCareFlowM2=()=>({events:[]});export const useBrainV5Pulse=()=>({records:[]});
export const useHealthReminders=()=>({reminders:[],isLoading:false});
const change=()=>window.dispatchEvent(new Event('vault-qa-route'));
const subscribe=fn=>{window.addEventListener('vault-qa-route',fn);window.addEventListener('popstate',fn);return()=>{window.removeEventListener('vault-qa-route',fn);window.removeEventListener('popstate',fn);}};
export const usePathname=()=>useSyncExternalStore(subscribe,()=>location.pathname);
export const useSearchParams=()=>new URLSearchParams(useSyncExternalStore(subscribe,()=>location.search));
const router={push:href=>{history.pushState(null,'',href);change()},replace:href=>{history.replaceState(null,'',href);change()},back:()=>history.back()};
export const useRouter=()=>router;
export default function Link({href,children,onClick,...rest}){return <a href={href} {...rest} onClick={e=>{onClick?.(e);if(!e.defaultPrevented){e.preventDefault();router.push(href);}}}>{children}</a>}
export const useExperienceContext=()=>Array.from({length:12},(_,i)=>({key:'care-'+i,category:i<7?'acesso':i<9?'tratamento':'rotina',phenomenon:i<6?'withdrawal':i===6?'prescription':'other',state:i===11?'histórico':'atual',identity:i<3?{kind:'medication',id:'qa-med-'+i}:undefined,label:'Cuidado QA '+i,provenance:'Fixture sintética',href:'/saude/medicamentos'}));
`;
const entry=String.raw`
import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {VitalScreen} from '@/components/vital/VitalScreen';
import {ExperienceContextPanel} from '@/components/saude/ExperienceContextPanel';
import {HealthHubLauncherR5} from '@/components/saude/HealthHubLauncherR5';
import {VaultBrainCommand} from '@/components/health-intelligence/VaultBrainCommand';
import {ContextualSearchHost} from '@/components/health-intelligence/ContextualSearchHost';
import {BrainV5DetailSheet} from '@/components/vault-intelligence/BrainV5DetailSheet';
import type {BrainV5Alert} from '@/lib/health-intelligence/brain-v5';
import type {BrainEvidenceContext} from '@/lib/health-intelligence/brain-evidence-context';
import {MedicationFormatIcon} from '@/components/saude/MedicationFormatIcon';
import {ListCard} from '@/components/list/ListCard';
import {VaultSearchField} from '@/components/ui/VaultSearchField';
import {MoreSectionIndex,MoreArea} from '@/components/MoreSectionIndex';
import {requestTopModalDismiss} from '@/hooks/useModalGuard';
import {db,USER,PERSON,WARM_PERSON,WARM_OWNER,warmReadCounts,usePathname,useRouter} from './fixture';
window.qa={state:async()=>Object.fromEntries(await Promise.all(['locais','vital_workout_sessions','vital_meals','vital_training_plans','vital_nutrition_plans','syncQueue'].map(async k=>[k,await db.table(k).toArray()]))),back:requestTopModalDismiss,syncIdentity:async()=>db.table('medicamentos').put({id:'qa-med-1',user_id:USER,person_id:PERSON,formato:'capsula',cores:['#35bdb0','#ffffff'],nome:'QA sincronizado'})};
window.qaWarm={counts:()=>({...warmReadCounts}),seed:async()=>{await db.table('medicamentos').put({id:'warm-a',user_id:USER,person_id:PERSON,nome:'WarmQA Alpha'});await db.table('medicamentos').put({id:'warm-b',user_id:USER,person_id:WARM_PERSON,nome:'WarmQA Beta'});await db.table('medicamentos').put({id:'warm-c',user_id:WARM_OWNER,person_id:PERSON,nome:'WarmQA Gamma'});},change:()=>db.table('medicamentos').put({id:'warm-a',user_id:USER,person_id:PERSON,nome:'WarmQA Updated'})};
function WarmSearchFixture(){
 const [scope,setScope]=useState(0);
 const owner=scope===2?WARM_OWNER:USER,person=scope===1?WARM_PERSON:PERSON;
 return <main><output id="qa-warm-scope">{scope}</output><button type="button" onClick={()=>setScope(1)}>Trocar pessoa QA</button><button type="button" onClick={()=>setScope(2)}>Trocar conta QA</button><button type="button" onClick={()=>setScope(0)}>Restaurar escopo QA</button><VaultBrainCommand key={scope} data={{userId:owner,personId:person,medications:[],documents:[],treatments:[],appointments:[],exams:[],renewals:[]}}/><ContextualSearchHost userId={owner} personId={person}/></main>;
}
function HitboxFixture(){
 const [events,setEvents]=useState([]),[query,setQuery]=useState('');
 const hit=(value)=>setEvents(old=>[...old,value]);
 return <main className="vault-h01-medications-route px-4 py-3"><VaultSearchField aria-label="Buscar medicamento QA" value={query} onChange={e=>setQuery(e.target.value)}/><output id="qa-hit-events">{JSON.stringify(events)}</output>{[true,false].map(compact=>{const kind=compact?'continuo':'sos';return <ListCard key={kind} id={kind} color="#74deb8" onClick={()=>hit(kind+':detail')} icon={<MedicationFormatIcon formato="capsula" cores={['#35bdb0','#ffffff']} size={24}/>} rail={<button className="relative z-20 h-full w-full" onClick={()=>hit(kind+':rail')} aria-label={kind+' tarja'}/>} railSize="label" density="compact" compactTight={compact} medicationFlow interactiveContent navigationLabel={kind+' detalhes'} className="min-h-0 mt-3" contentClassName="vault-h01-final-grid" showChevron={false}>
 <div data-vault-executive-density={compact?'compact':'comfort'} className="relative flex min-w-0 flex-col gap-2"><div data-vault-med360-header className="flex min-w-0 w-full items-start gap-1"><div data-vault-v34x-title-hitbox className="flex min-w-0 flex-1 flex-col items-start gap-0"><button data-vault-med360-entry="name" className="pointer-events-auto relative z-20 inline-flex min-h-11 w-fit max-w-full flex-none flex-col items-start justify-center" onClick={()=>hit(kind+':name')}>Nome {kind}</button><span>Identidade não clicável</span></div><button data-vault-med360-entry="menu" aria-label={kind+' menu'} className="pointer-events-auto relative z-20 grid size-11 shrink-0 place-items-center" onClick={()=>hit(kind+':menu')}>···</button></div>
 <div data-vault-h01-final-base><div data-vault-h01-context-stack><span data-qa-free={kind} className="block py-2">Saldo e contexto do medicamento</span></div><div data-vault-r4-main-action data-vault-h01-action-kind="dose"><button data-vault-h01-dose-cta={compact?'scheduled':'sos'} className="pointer-events-auto relative z-20 flex min-h-11 w-full" onClick={()=>hit(kind+':dose')}>{compact?'Tomar':'SOS'}</button></div></div>
 </div></ListCard>})}</main>;
}
function BrainReturnFixture(){
 const router=useRouter(),now='2026-11-25T12:00:00Z';
 const relations:BrainEvidenceContext['relations']=[
  {kind:'medicamento',id:'qa-med-0',label:'Medicamento QA A',kindLabel:'Medicamento'},
  {kind:'medicamento',id:'qa-med-1',label:'Medicamento QA B',kindLabel:'Medicamento'},
  {kind:'medico',id:'qa-medico',label:'Profissional QA',kindLabel:'Profissional de saúde'},
  {kind:'farmacia',id:'qa-farmacia',label:'Farmácia QA',kindLabel:'Farmácia'},
  {kind:'tratamento',id:'qa-tratamento',label:'Tratamento QA',kindLabel:'Tratamento'},
  {kind:'consulta',id:'qa-consulta',label:'Consulta QA',kindLabel:'Consulta'},
  ...Array.from({length:10},(_,i)=>({kind:'documento' as const,id:'qa-doc-'+i,label:'Documento QA '+i,kindLabel:'Documento',revision:1,digest:'revision-'+i})),
  {kind:'documento',id:'qa-doc-8',label:'Documento QA 8',kindLabel:'Documento',description:'Evidência QA revisão 2',revision:2,digest:'revision-8-2',href:'/saude/documentos/detalhes?id=qa-doc-8'},
 ];
 const alert:BrainV5Alert={key:'qa-alert',person_id:PERSON,insight_id:'qa-insight',family:'pattern',state:'active',first_detected_at:now,last_detected_at:now,occurrences:1,episode:1,severity_rank:100,material_fingerprint:'qa-fingerprint',lane:'follow_up',snapshot:{kind:'pattern',categoria:'dados',titulo:'Sinal QA relacional',mensagem:'Dados sintéticos para navegação.',urgencia:'baixa',confianca:'media',amostra:1,evidencias:[],fontes_internas:[],fontes_externas:[]}};
 const context:BrainEvidenceContext={relations,provenance:[],temporal:{firstDetectionAt:now,materialChangeAt:now,lastEvaluationAt:now,eventAt:null,recordCreatedAt:null},lifecycle:{ledgerState:'active',unseen:false,recurringEpisode:false,deferred:false,clinicalResolution:'not_established',closureReason:null},unresolvedReferences:0,action:null,analysisAgeDays:0,windowDays:null,limitations:'has_material',occurrences:[]};
 return <BrainV5DetailSheet alert={alert} evidenceContext={context} familyLabel="QA" stateLabel="QA" returnScope={USER+':'+PERSON} onClose={()=>router.back()} onContext={href=>router.push(href)} onFeedback={()=>{}} onSnooze={()=>{}} onReview={()=>{}}/>;
}
function App(){const [ready,setReady]=useState(false),route=usePathname(),router=useRouter();useEffect(()=>{Promise.all([db.table('persons').put({id:PERSON,user_id:USER}),db.table('medicamentos').put({id:'qa-med-0',user_id:USER,person_id:PERSON,formato:'capsula',cores:['#35bdb0','#ffffff'],nome:'QA medicamento'}),db.table('medicamentos').put({id:'qa-med-2',user_id:USER,person_id:PERSON,nome:'QA incompleto'})]).then(()=>setReady(true)).catch(error=>{console.error('QA_FIXTURE_SEED_FAILED',error?.name,error?.message);window.qaSeedError=String(error?.message??error);});},[]);if(!ready)return null;
if(route==='/')return <main><VaultBrainCommand data={{userId:USER,personId:PERSON,medications:[],documents:[],treatments:[],appointments:[],exams:[],renewals:[]}}/><div data-qa-canonical-med><MedicationFormatIcon formato="capsula" cores={['#35bdb0','#ffffff']} size={24}/></div><button onClick={()=>router.push('/saude/vital?return_to=%2F')}>Abrir Vital</button><ExperienceContextPanel compact origin="/" showSummary={false}/></main>;
if(route==='/saude/minha-saude')return <main className="mx-auto max-w-lg space-y-3 p-4"><h1 className="text-xl font-semibold">Minha Saúde</h1><HealthHubLauncherR5 userId={USER} personId={PERSON} onOpenPersonalSection={()=>{}}/></main>;
if(route==='/saude/careflow')return <main><ExperienceContextPanel compact origin='/saude/careflow'/></main>;
if(route==='/saude/medicamentos'&&new URLSearchParams(location.search).has('qa_warm'))return <WarmSearchFixture/>;
if(route==='/saude/medicamentos')return <HitboxFixture/>;
if(route==='/saude/brain-qa')return <BrainReturnFixture/>;
if(route.endsWith('/detalhes')&&new URLSearchParams(location.search).get('id')?.startsWith('qa-'))return <main><button onClick={()=>router.back()}>Voltar à análise QA</button><output id="qa-destination">{location.pathname+location.search}</output></main>;
if(route==='/mais')return <main id="mais-workspace" className="mx-auto max-w-lg space-y-3 p-4"><h1 className="text-xl font-semibold">Mais</h1><MoreSectionIndex/><MoreArea id="dados" preview="Sincronização e privacidade"><button id="qa-backup" data-more-search="Backup local" data-more-terms="recuperação" className="min-h-11">Backup local</button></MoreArea><MoreArea id="preferencias" preview="Tema e notificações"><button id="qa-theme" data-more-search="Aparência" className="min-h-11">Aparência</button></MoreArea></main>;
if(!route.startsWith('/saude/vital'))return <main>Destino QA</main>;
const area=route.endsWith('/treinos')?'training':route.endsWith('/nutricao')?'nutrition':route.endsWith('/planos')?'plans':route.endsWith('/evolucao')?'progress':'hub';return <VitalScreen area={area}/>;}
createRoot(document.getElementById('root')).render(<App/>);
`;
(async()=>{
 let server,browser;
 try{
  fs.writeFileSync(path.join(dir,'fixture.tsx'),fixture);fs.writeFileSync(path.join(dir,'entry.tsx'),entry);
  const mocks=new Set(['@/hooks/useAuth','@/hooks/useActivePersonId','@/hooks/usePrivacyMode','@/components/health-intelligence/VaultBrainVoiceInput','@/lib/repositories/tratamentos','@/hooks/useVitalRuntime','@/hooks/useRegistrosSaude','@/hooks/useConsultas','@/hooks/useCareFlowM2','@/hooks/useBrainV5Pulse','@/hooks/useHealthReminders','@/lib/db','@/lib/supabase/local-auth','@/lib/supabase/client','@/lib/haptics','@/components/ToastProvider','@/contexts/HealthIntelligenceContext','next/navigation','next/link']);
  await esbuild.build({entryPoints:[path.join(dir,'entry.tsx')],bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(dir,'ui.js'),nodePaths:[path.join(root,'node_modules')],define:{'process.env.NODE_ENV':'"production"','process.env.NEXT_PUBLIC_VAULT_NATIVE_RUNTIME':'undefined'},plugins:[{name:'isolated-fixture',setup(build){build.onResolve({filter:/^(?:@\/|next\/)/},a=>{if(mocks.has(a.path))return {path:path.join(dir,'fixture.tsx')};return a.path.startsWith('@/')?build.resolve(path.join(root,a.path.slice(2)),{resolveDir:root,kind:a.kind}):undefined;});}}]});
  require('node:child_process').execFileSync(path.join(root,'node_modules/.bin/tailwindcss'),['-i','app/globals.css','-o',path.join(dir,'ui.css'),'--minify'],{cwd:root,stdio:'ignore'});
  // Use the same font families as app/layout.tsx, locally bundled into the fixture.
  const fonts=[['Inter','inter',400],['Inter','inter',500],['Inter','inter',600],['Inter','inter',700],['Inter','inter',800],['Space Grotesk','space-grotesk',500],['Space Grotesk','space-grotesk',600],['Space Grotesk','space-grotesk',700],['IBM Plex Mono','ibm-plex-mono',400],['IBM Plex Mono','ibm-plex-mono',500]];
  const face=fonts.map(([family,id,weight])=>{const file=path.join(external,'node_modules','@fontsource',id,'files',id+'-latin-'+weight+'-normal.woff2');const dest=id+'-'+weight+'.woff2';fs.copyFileSync(file,path.join(dir,dest));return '@font-face{font-family:"'+family+'";font-weight:'+weight+';font-display:block;src:url(/'+dest+') format("woff2")}';}).join('\n');
  fs.appendFileSync(path.join(dir,'ui.css'),'\n'+face+'\n:root{--font-body:"Inter";--font-display:"Space Grotesk";--font-mono:"IBM Plex Mono"} body{font-family:var(--font-body),sans-serif;min-height:100dvh}');
  fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/ui.css"></head><body><div id="root"></div><script src="/ui.js"></script></body></html>');
  server=http.createServer((request,response)=>{const route=request.url.split('?')[0];const file=route==='/'||route==='/mais'||route.startsWith('/saude/')?'index.html':route.slice(1);if(!['index.html','ui.js','ui.css'].includes(file)&&! /^[a-z-]+-\d+\.woff2$/.test(file)){response.writeHead(404).end();return;}response.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.woff2')?'font/woff2':'text/html');response.end(fs.readFileSync(path.join(dir,file)));});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
  const chromium=(await import(pathToFileURL(req.resolve('@sparticuz/chromium')).href)).default;
  browser=await pw.launch({...(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{executablePath:await chromium.executablePath(),args:chromium.args}),headless:true});
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});
  const errors=[];p.on('console',m=>{if(m.type()==='warning'||m.type()==='error')console.log('BROWSER',m.text().slice(0,400))});p.on('pageerror',error=>{errors.push(error.message);console.error('J02_PAGE_ERROR',error.stack||error.message);});
  p.on('requestfailed',r=>console.log('REQFAIL',r.url().slice(0,120),r.failure()));p.on('response',r=>{if(r.url().endsWith('.woff2'))console.log('FONTRESP',r.status(),r.url())});await p.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
  const button=name=>p.getByRole('button',{name,exact:true});
  const state=()=>p.evaluate(()=>window.qa.state());
  // Playwright's waitForFunction tests the returned Promise for truthiness,
  // not its eventual boolean. Poll the actual IndexedDB result in Node.
  const waitRows=async(table,count)=>{
    const until=Date.now()+15000;
    while(Date.now()<until){const rows=(await state())[table];if(rows.length===count)return rows;await new Promise(resolve=>setTimeout(resolve,100));}
    assert.equal((await state())[table].length,count,'Persistência real em '+table);
  };
  const shot=async(name)=>{await p.evaluate(()=>document.fonts.ready);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await p.screenshot({path:path.join(evidence,name+'.png'),animations:'disabled'});};
  await p.goto(origin);await p.evaluate(()=>document.fonts.ready);
  try{await button('Buscar no VAULT').waitFor({state:'visible'});}catch(error){console.error('J02_ENTRY_FAILURE',JSON.stringify({errors,state:await p.evaluate(()=>({ready:!!window.qa,seedError:window.qaSeedError??null,body:document.body.innerText.slice(0,500),scripts:[...document.scripts].map(s=>s.getAttribute('src'))}))}));await p.screenshot({path:path.join(evidence,'entry-failure.png')});throw error;}
  const style=async(ignoreFocusColor=false)=>{const input=p.locator('[data-vault-search-field="brain"] input:visible').last();await input.click();await p.waitForFunction(e=>document.activeElement===e,await input.elementHandle());return input.evaluate((e,noColor)=>{const s=getComputedStyle(e);return noColor?[s.height,s.borderRadius,s.fontSize,s.paddingLeft,s.backgroundColor,s.fontFamily]:[s.height,s.borderRadius,s.fontSize,s.paddingLeft,s.backgroundColor,s.borderTopColor,s.fontFamily]},ignoreFocusColor);};
  await button('Buscar no VAULT').click();await p.getByRole('searchbox').waitFor();const referenceStyle=await style();const referenceLayoutStyle=await style(true);await shot('r05-brain');await button('Fechar busca').click();
  await p.waitForFunction(()=>document.querySelector('main button'));await p.evaluate(async()=>{try{await document.fonts.load('400 16px Inter')}catch(e){console.error(e.message)}});console.log(await p.evaluate(()=>{const e=document.querySelector('main button'),c=getComputedStyle(e),r=e.getBoundingClientRect();return {body:document.body.innerText.slice(0,600),style:[c.display,c.visibility,c.fontFamily,c.fontSize,c.lineHeight,c.color],rect:[r.width,r.height],font:[...document.fonts].map(f=>[f.family,f.weight,f.status]),errors:window.errors}}));await p.screenshot({path:path.join(evidence,'entry.png')});await button('Abrir Vital').click({timeout:5000});await p.getByText('Sessões nesta semana',{exact:true}).waitFor();await shot('hub');
  await button('Treinos').click();await button('Registrar treino').waitFor();await shot('training');await p.getByText('Como foi seu dia?',{exact:true}).scrollIntoViewIfNeeded();await shot('training-checkin');await button('Registrar treino').click();await p.getByRole('dialog',{name:'Treino',exact:true}).waitFor();await shot('workout-editor');
  await p.getByLabel('Nome do treino').fill('Treino QA');await button('Musculação').click();
  await p.getByRole('button',{name:/Local do treino/}).click();await button('Cadastrar novo local').waitFor();assert.deepEqual(await style(),referenceStyle);await shot('r05-location');await shot('location-picker');await button('Cadastrar novo local').click();await p.getByLabel('Nome do local *').fill('Academia QA');await button('Salvar local e vincular').click();
  await p.getByText('Academia QA',{exact:true}).waitFor();
  await button('Iniciar').click();await button('Pausar').click();await button('Retomar').click();await button('Encerrar').click();await p.screenshot({path:path.join(evidence,'workout.png')});
  await button('Registrar sessão realizada').click();await waitRows('vital_workout_sessions',1);
  let s=await state();assert.equal(s.locais.length,1);assert.equal(s.vital_workout_sessions[0].location_id,s.locais[0].id);assert.equal(s.vital_workout_sessions[0].status,'completed');assert(s.vital_workout_sessions[0].started_at&&s.vital_workout_sessions[0].ended_at);console.log('PASS treino/cronômetro/local relacional persistidos');
  await button('Nutrição').click();await p.getByRole('button',{name:/Registrar Almoço/i}).waitFor();await shot('nutrition');await p.getByRole('button',{name:/Registrar Almoço/i}).click();await p.getByRole('dialog',{name:'Registrar refeição',exact:true}).waitFor();await shot('meal-editor');const time=p.getByRole('textbox',{name:'Horário. Exemplo: 15:00',exact:true});for(let replacement=0;replacement<6;replacement++){await time.fill('1000');assert.equal(await time.inputValue(),'10:00');await time.fill('2460');assert.equal(await time.inputValue(),'24:60');assert.equal(await time.getAttribute('aria-invalid'),'true');await time.fill('0930');assert.equal(await time.inputValue(),'09:30');}await time.press('Tab');assert.equal(await time.inputValue(),'09:30');await shot('canonical-time');await time.fill('0000');assert.equal(await time.inputValue(),'00:00');await time.press('Tab');assert.equal(await time.inputValue(),'00:00');await button('Adicionar alimento').click();await p.getByRole('dialog',{name:'Adicionar alimento',exact:true}).waitFor();assert.deepEqual(await style(),referenceStyle);await shot('r05-food');await shot('food-picker');await button('+ Cadastrar alimento').click();await button('Cadastrar e adicionar').click();await p.getByText('Informe o nome do alimento.',{exact:true}).waitFor();await shot('food-validation');await p.getByLabel('Nome do alimento *').fill('Arroz QA');await button('Cadastrar e adicionar').click();await p.waitForFunction(()=>Array.from(document.querySelectorAll('input[aria-label="Nome do alimento"]')).some(e=>e.value==='Arroz QA'));assert.equal(await p.getByRole('textbox',{name:'Nome do alimento'}).first().inputValue(),'Arroz QA');assert(await p.locator('[data-vault-sheet-footer]').getByRole('button',{name:'Salvar refeição'}).isVisible());await button('Salvar refeição').click();await waitRows('vital_meals',1);await p.getByRole('dialog',{name:'Registrar refeição',exact:true}).waitFor({state:'hidden'});const savedMeal=(await state()).vital_meals[0];assert.equal(savedMeal.time,'00:00');assert.equal(savedMeal.items[0].name,'Arroz QA');assert.equal(savedMeal.user_id,'10000000-0000-4000-8000-000000000001');assert.equal(savedMeal.person_id,'20000000-0000-4000-8000-000000000001');await shot('meal-saved-return');console.log('PASS refeição persistida e retorno ao diário');
  await button('Evolução').click();await p.getByText('Evolução corporal',{exact:true}).waitFor();await p.screenshot({path:path.join(evidence,'progress.png')});
  await button('Planos').click();await button('Nova ficha').click();await p.getByRole('textbox',{name:'Nome',exact:true}).fill('Ficha QA');await p.screenshot({path:path.join(evidence,'plan.png')});assert(await p.evaluate(()=>window.qa.back()));await p.getByRole('alertdialog').getByText('Fechar edição?',{exact:true}).waitFor();await p.getByRole('alertdialog').getByRole('button',{name:'Cancelar',exact:true}).click();assert.deepEqual(await style(),referenceStyle);await p.getByLabel('Buscar exercício').fill('Caminhada');await p.getByRole('button',{name:/Caminhada/i}).first().click();await button('Criar plano').click();await waitRows('vital_training_plans',1);console.log('PASS back prioriza modal e ficha persistida');await button('Novo plano alimentar').click();await p.getByRole('textbox',{name:'Nome',exact:true}).fill('Plano QA');await button('Criar plano').click();await waitRows('vital_nutrition_plans',1);
  await p.reload();await p.waitForFunction(()=>!!window.qa);s=await state();assert.equal(s.vital_workout_sessions.length,1);assert.equal(s.vital_meals.length,1);assert.equal(s.vital_training_plans.length,1);assert.equal(s.vital_nutrition_plans.length,1);assert(s.syncQueue.some(x=>x.table==='locais'));assert(s.syncQueue.some(x=>x.table==='vital_workout_sessions'));assert(s.syncQueue.some(x=>x.table==='vital_meals'));
  await button('Configurações do Vital').click();await p.getByText('Configurações',{exact:true}).first().waitFor();await shot('settings');await button('Voltar').click();await p.waitForURL('**/saude/vital/planos**');await button('Voltar').click();await p.waitForURL(origin);
  await p.goto(origin+'saude/careflow');const routine=p.getByRole('region',{name:'Sua rotina',exact:true});
  await routine.getByRole('heading',{name:'Sua rotina'}).waitFor();
  await routine.getByRole('list',{name:'Cuidados em destaque'}).waitFor();
  await shot('care-compact');
  const firstRow=routine.getByRole('list',{name:'Cuidados em destaque'}).getByRole('button').first();
  if(await firstRow.count()>0){
    assert.equal(await firstRow.getAttribute('aria-expanded'),'false');
    await firstRow.click();
    assert.equal(await firstRow.getAttribute('aria-expanded'),'true');
  }
  await p.goto(origin);
  await p.getByRole('button',{name:/Ver rotina completa/}).click();await p.getByRole('dialog',{name:'Sua rotina',exact:true}).waitFor();await shot('care-groups');await p.getByRole('button',{name:/Retiradas e estoque/}).click();await p.getByText('Cuidado QA 0',{exact:true}).waitFor();
  const routineDialog=p.getByRole('dialog',{name:'Sua rotina',exact:true});
  const longHeight=(await routineDialog.boundingBox()).height;
  await p.getByRole('button',{name:'Receitas',exact:true}).click();
  await p.getByText('Cuidado QA 6',{exact:true}).waitFor();
  const shortHeight=(await routineDialog.boundingBox()).height;
  assert(shortHeight<longHeight-40,'single-item category must adapt rather than occupy full viewport');
  assert(shortHeight<(await p.evaluate(()=>window.innerHeight))*0.9,'short category below maximum viewport');
  await shot('routine-adaptive');
  await p.getByRole('button',{name:'Retiradas',exact:true}).click();
  await p.getByText('Cuidado QA 0',{exact:true}).waitFor();

  const row=i=>p.getByRole('link',{name:new RegExp('Cuidado QA '+i+'(?: |$)')}).last();
  const identity=i=>row(i).locator('[data-vault-context-identity]');
  await identity(0).and(p.locator('[data-vault-context-identity="medication"]')).waitFor();
  assert.equal(await identity(1).getAttribute('data-vault-context-identity'),'fallback');
  assert.equal(await identity(2).getAttribute('data-vault-context-identity'),'fallback');
  const canonical=await p.locator('[data-qa-canonical-med] svg').evaluate(e=>Array.from(e.querySelectorAll('stop')).map(s=>s.getAttribute('stop-color')));
  const signature=()=>identity(0).locator('svg').evaluate(e=>Array.from(e.querySelectorAll('stop')).map(s=>s.getAttribute('stop-color')));
  assert.deepEqual(await signature(),canonical);await shot('r06-fallback');
  await p.evaluate(()=>window.qa.syncIdentity());await identity(1).and(p.locator('[data-vault-context-identity="medication"]')).waitFor();assert.deepEqual(await identity(1).locator('svg').evaluate(e=>Array.from(e.querySelectorAll('stop')).map(s=>s.getAttribute('stop-color'))),canonical);await shot('r06-recovered');
  await p.screenshot({path:path.join(evidence,'care.png')});await p.goto(origin+'saude/minha-saude');await p.getByRole('heading',{name:'Sua rotina'}).waitFor();await shot('minha-saude');assert.equal(await p.getByRole('heading',{name:'Sua rotina'}).count(),1);await p.goto(origin+'mais');
  await p.getByRole('link',{name:/Aparência e experiência Tema/}).click();
  await p.getByRole('heading',{name:'Aparência e experiência',exact:true}).waitFor();
  await p.locator('#qa-theme').waitFor({state:'visible'});
  assert(await p.locator('#mais-preferencias').evaluate(e=>e.open));
  assert(!(await p.getByRole('searchbox').isVisible()));
  await shot('mais-preferencias');
  await p.reload();
  await p.locator('#qa-theme').waitFor({state:'visible'});
  assert(await p.locator('#mais-preferencias').evaluate(e=>e.open),'direct fragment survives reload');
  await p.getByRole('link',{name:'Voltar para Mais'}).click();
  await p.getByRole('searchbox').waitFor({state:'visible'});
  await p.getByRole('searchbox').fill('backup');assert.deepEqual(await style(true),referenceLayoutStyle);await p.getByRole('link',{name:/Backup local/}).click();assert(await p.locator('#mais-dados').evaluate(e=>e.open));await shot('mais-search');await shot('r05-more');await p.goto(origin+'saude/medicamentos');await p.getByRole('searchbox',{name:'Buscar medicamento QA'}).waitFor();assert.deepEqual(await style(true),referenceLayoutStyle);await p.getByRole('searchbox').fill('QA');await p.getByRole('searchbox').fill('');
  const hits=()=>p.locator('#qa-hit-events').evaluate(e=>JSON.parse(e.textContent));
  for(const kind of ['continuo','sos']){
   const card=p.locator('article').filter({has:p.getByRole('button',{name:kind+' detalhes',exact:true})});
   await card.scrollIntoViewIfNeeded();
   const free=card.locator('[data-qa-free="'+kind+'"]');const box=await free.boundingBox();assert(box&&box.width>15);
   const bounds=await card.boundingBox();assert(bounds);
   for(const point of [{x:box.x+3,y:box.y+box.height/2},{x:box.x+box.width-3,y:box.y+box.height/2},{x:bounds.x+bounds.width/2,y:bounds.y+bounds.height-4}]){
    const before=await hits();await p.touchscreen.tap(point.x,point.y);assert.deepEqual(await hits(),[...before,kind+':detail']);
   }
   for(const [selector,event] of [['[data-vault-med360-entry="name"]','name'],['[data-vault-med360-entry="menu"]','menu'],['[data-vault-h01-dose-cta]','dose']]){
    const before=await hits();await card.locator(selector).tap();assert.deepEqual(await hits(),[...before,kind+':'+event]);
   }
   const before=await hits();await card.getByRole('button',{name:kind+' tarja',exact:true}).tap();assert.deepEqual(await hits(),[...before,kind+':rail']);
  }
  await shot('hitbox');console.log('HITBOX_CHROMIUM_PASS: real ListCard with representative H01 medication markup, touch points, separate name/menu/dose/rail actions, compact and comfort.');
  for(const width of [320,360,390,430]){
   await p.setViewportSize({width,height:844});await p.goto(origin+'saude/brain-qa');
   const dialog=p.getByRole('dialog',{name:'Sinal QA relacional'});
   await dialog.waitFor();const categories=dialog.getByRole('group',{name:'Categorias de relações'});
   assert.equal(await categories.locator('[data-brain-relation-category="medications"]').getAttribute('aria-pressed'),'true');
   assert.equal(await dialog.getByText('2 medicamentos envolvidos · consulte as relações abaixo.',{exact:true}).count(),1);
   const cases=[['medications','Medicamento QA A','/saude/medicamentos/detalhes?id=qa-med-0'],['professionals','Profissional QA','/saude/medicos/detalhes?id=qa-medico'],['pharmacies','Farmácia QA','/saude/farmacias/detalhes?id=qa-farmacia'],['treatments','Tratamento QA','/saude/tratamentos/detalhes?id=qa-tratamento'],['other','Consulta QA','/saude/consultas/detalhes?id=qa-consulta']];
   for(const [category,label,destination] of cases){
    const select=categories.locator('[data-brain-relation-category="'+category+'"]');
    await select.click();
    await dialog.locator('[data-brain-relation-panel="'+category+'"]').getByRole('button',{name:label,exact:false}).click();
    await p.locator('#qa-destination').waitFor();assert.equal(await p.locator('#qa-destination').textContent(),destination);
    await button('Voltar à análise QA').click();await dialog.waitFor();await p.waitForFunction(k=>document.querySelector('[data-brain-relation-category="'+k+'"]')?.getAttribute('aria-pressed')==='true',category);
   }
   await categories.locator('[data-brain-relation-category="documents"]').click();
   const docs=dialog.locator('[data-brain-relation-panel="documents"]');
   assert.equal(await docs.locator(':scope > ul > li').count(),8);
   await docs.getByRole('button',{name:/Mostrar mais relações/}).click();
   assert.equal(await docs.locator(':scope > ul > li').count(),10,'identity cards must not duplicate a revision');
   const references=docs.locator('details[data-brain-disclosure]').first();
   await references.locator('summary').click();assert(await references.evaluate(e=>e.open));
   assert.equal(await references.locator('li').count(),2);
   await references.getByRole('button',{name:/Evidência QA revisão 2/}).click();
   await p.locator('#qa-destination').waitFor();assert.equal(await p.locator('#qa-destination').textContent(),'/saude/documentos/detalhes?id=qa-doc-8');
   await p.goBack();await dialog.waitFor();await p.waitForFunction(()=>document.querySelector('[data-brain-relation-category="documents"]')?.getAttribute('aria-pressed')==='true'&&document.querySelector('[data-brain-relation-panel="documents"] details[data-brain-disclosure]')?.open===true);
   assert.equal(await docs.locator(':scope > ul > li').count(),10);assert(await references.evaluate(e=>e.open));
   assert(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+2));
   await shot('r01-brain-relations-'+width);
  }
  console.log('R01_BRAIN_SHEET_CHROMIUM_PASS: real sheet; 4 widths, 6 destinations, exact identity, reference preservation, category, pagination and disclosure return; isolated destination fixture, not Android.');
  // LF01/LF02: real search host, real Dexie observers, synthetic scoped rows.
  await p.setViewportSize({width:390,height:844});await p.goto(origin+'saude/medicamentos?qa_warm=1');
  await button('Buscar no VAULT').waitFor();await p.evaluate(()=>window.qaWarm.seed());
  const warmCounts=()=>p.evaluate(()=>window.qaWarm.counts());
  const cold=await warmCounts();
  const openWarm=async(label,forbidden=[])=>{
    const start=await p.evaluate(()=>performance.now());
    await button('Buscar no VAULT').click();const dialog=p.getByRole('dialog');const search=dialog.getByRole('searchbox');
    await search.fill('WarmQA');await dialog.getByText(label,{exact:true}).waitFor();
    await p.waitForFunction(()=>document.querySelector('[role="dialog"] [aria-busy="false"]')!==null);
    for(const name of forbidden)assert.equal(await dialog.getByText(name,{exact:true}).count(),0,'foreign/stale search row');
    const elapsed=await p.evaluate(start=>performance.now()-start,start);
    await button('Fechar busca').click();await dialog.waitFor({state:'hidden'});return elapsed;
  };
  const coldMs=await openWarm('WarmQA Alpha',['WarmQA Beta','WarmQA Gamma']);
  const initial=await warmCounts();
  for(const table of ['medicamentos','documents','tratamentos','consultas','exames','renovacoes','retiradas','cirurgias','medicos','farmacias','hospitais','locais','fornecimentos','registros_saude','cids'])assert((initial[table]||0)>(cold[table]||0),'cold search reads '+table);
  const warmMs=[];
  for(let i=0;i<5;i++){warmMs.push(await openWarm('WarmQA Alpha',['WarmQA Beta','WarmQA Gamma']));assert.deepEqual(await warmCounts(),initial,'unchanged reopen must not issue another clinical read');}
  await p.evaluate(()=>window.qaWarm.change());
  await p.waitForFunction(before=>(window.qaWarm.counts().medicamentos||0)>(before||0),initial.medicamentos);
  await openWarm('WarmQA Updated',['WarmQA Alpha','WarmQA Beta','WarmQA Gamma']);
  await button('Trocar pessoa QA').click();await openWarm('WarmQA Beta',['WarmQA Updated','WarmQA Gamma']);
  await button('Trocar conta QA').click();await openWarm('WarmQA Gamma',['WarmQA Beta','WarmQA Updated']);
  await button('Restaurar escopo QA').click();await openWarm('WarmQA Updated',['WarmQA Gamma','WarmQA Beta']);
  console.log('LF01_LF02_WARM_SEARCH_PASS',JSON.stringify({coldMs,warmMs,coldReads:cold,firstRead:initial,finalReads:await warmCounts(),scope:'real mounted search host with synthetic IndexedDB, not whole-app or Android'}));
  assert.deepEqual(errors,[]);console.log('R05_R06_CHROMIUM_PASS: canonical style equality Brain/More/Vital, scoped medication identity, missing/incomplete fallback and Dexie reactive recovery.');console.log('J02_J03_J04_FIXTURE_PASS: persisted training, local, meal; back, tabs, context. No real server/native authority.');
 }finally{await browser?.close();await new Promise(r=>server?server.close(r):r());fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
