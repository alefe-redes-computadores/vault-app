#!/usr/bin/env node
'use strict';
// Real source render, synthetic account/ports; never accesses clinical production.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),{createRequire}=require('node:module'),{pathToFileURL}=require('node:url'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..'),external=process.env.VAULT_BROWSER_MODULES;
if(!external)throw Error('Missing isolated browser dependencies');
const req=createRequire(path.join(external,'package.json')),esbuild=req('esbuild'),{chromium:pw}=req('playwright-core');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vault-p0-terminal-')),out=path.join(root,'artifacts','manufacturer-residual-visual');
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(dir,'db.ts'),`
import Dexie from 'dexie';
export const db=new Dexie('vault-manufacturer-fixture');
db.version(1).stores({medicamentos:'id',renovacoes:'id,medicamento_id',farmacias:'id'});
`);
// This UI fixture simulates only the preference transport; the actual repository is tested separately against VaultDB.
fs.writeFileSync(path.join(dir,'preference.ts'),`
import {db} from '@/lib/db';
export const medicamentosRepository={async savePreferredManufacturerV26(id:string,personId:string,value:string|null,onlyIfAbsent=false){
 const med=await db.medicamentos.get(id);if(!med||med.user_id!=='qa-owner'||med.person_id!==personId)throw Error('fixture scope');
 const ctx=med.contexto_clinico_m1??{versao:1,regimes:[],revisoes:[]};if(onlyIfAbsent&&ctx.fabricante_preferido_v26!==undefined)return id;
 await db.medicamentos.update(id,{contexto_clinico_m1:{...ctx,fabricante_preferido_v26:value},synced:false});return id;
}};
`);
fs.writeFileSync(path.join(dir,'auth.ts'),"export const useAuth=()=>({user:{id:'qa-owner'}});");
fs.writeFileSync(path.join(dir,'person.ts'),"export const useActivePersonId=()=>({activePersonId:'qa-person'});");
fs.writeFileSync(path.join(dir,'link.tsx'),`import React from 'react'; export default function Link({href,children,...props}){return <a href={href} {...props}>{children}</a>}`);
fs.writeFileSync(path.join(dir,'entry.tsx'),`
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {db} from '@/lib/db';
import {MedicationManufacturerOverviewM128} from '@/components/saude/MedicationManufacturerOverviewM128';
import {MedicationCustomColorEditorM138} from '@/components/saude/MedicationCustomColorEditorM138';
import {MedicationProvenanceBadge} from '@/components/saude/MedicationProvenanceBadge';
import {MedicationOperationalStrip} from '@/components/saude/MedicationOperationalStrip';
import {HealthRelationPicker} from '@/components/saude/HealthRelationPicker';
import {toggleMedicationIdentityColor} from '@/lib/medications/identity-color-selection';
import {MedicationCatalogQuickOption} from '@/components/saude/MedicationCatalogQuickOption';
import {PharmaLensCycleContextV7} from '@/components/saude/PharmaLensObservationPanelV7';
import {buildPharmaLensReportV7} from '@/lib/health-intelligence/pharmalens-v7';
import {buildPharmaLensObservationsV7} from '@/lib/health-intelligence/pharmalens-observation-v7';
import {attachManufacturerMetadata} from '@/lib/medications/manufacturer-experience';
const q=new URLSearchParams(location.search);
const acq=(id,day,manufacturer,extra={})=>({id,user_id:'qa-owner',person_id:'qa-person',medicamento_id:'med',tipo_aquisicao:'comprado',data_aquisicao:day,created_at:day+'T15:00:00Z',observacoes:attachManufacturerMetadata('',{manufacturer}),quantidade:30,medicamento_dosagem:'10 mg',farmacia_id:'pharm',...extra});
function Context({person}){
 const scope={user_id:'qa-owner',person_id:'qa-person'};
 const transition={acquisitionId:'b',sourceManufacturer:'Eurofarma',priorManufacturer:'Medley',startedAt:'2026-11-16',assessment:'better',recordedAt:'2026-11-16T12:00:00Z'};
 const second=acq('b','2026-11-15','Eurofarma',{observacoes:attachManufacturerMetadata('',{manufacturer:'Eurofarma'})+'\\n[VAULT:TROCA-FABRICANTE]'+JSON.stringify(transition)});
 const report=buildPharmaLensReportV7({userId:'qa-owner',personId:person,medicationId:'med',acquisitions:[acq('a','2026-11-01','Medley'),second],todayISO:'2026-12-06'});
 const observations=buildPharmaLensObservationsV7({report,userId:'qa-owner',personId:person,medicationId:'med',medications:[{id:'med',...scope}],doseLogs:[{id:'d',...scope,medicamento_id:'med',data:'2026-11-17',tomado_em:'2026-11-17T12:00:00Z'}],healthRecords:[{id:'s',...scope,categoria:'sintoma',nome:'Sintoma sintético',data:'2026-11-17',medicamento_id:'med'},{id:'f',...scope,person_id:'foreign',categoria:'sintoma',nome:'FORA DO ESCOPO',data:'2026-11-18'}],consultations:[{id:'c',...scope,especialidade:'Consulta sintética',data:'2026-11-18',status:'realizada',medicamento_ids:['med']},{id:'p',...scope,especialidade:'PLANEJADA',data:'2026-11-18',status:'agendada'}],rangeDays:30,todayISO:'2026-12-06'});
 const cycle=observations.entries.find(e=>e.acquisitionId==='b');
 return cycle?<PharmaLensCycleContextV7 observation={cycle} returnTo="/saude/brain-v7"/>:<p>Sem contexto autorizado</p>;
}
function App(){
 const [selected,setSelected]=useState(''),[person,setPerson]=useState('qa-person'),[colors,setColors]=useState(['#FACC15']),[status,setStatus]=useState('agendada'),[review,setReview]=useState(0);
 return <main className="mx-auto max-w-lg space-y-4 bg-void p-4 text-ink-primary">
 {q.get('surface')==='controls'?<><MedicationProvenanceBadge name='Eurofarma' source='ultima_aquisicao'/><MedicationOperationalStrip today={{label:'Tomado às 10:00',detail:'Fixture',tone:'text-emerald-400'}} stockLabel='9 comprimidos' stockDetail='Saldo baixo' stockTone='low' doseOutcome='completed' compact flowLayoutH01 alignedH01 onLowStockReview={()=>setReview(v=>v+1)}/><output data-testid='review'>{review}</output><HealthRelationPicker title='Status da retirada' kind='status' value={status} onValueChange={setStatus}><option value='agendada'>Agendada</option><option value='realizada'>Realizada</option><option value='nao_realizada'>Não realizada</option><option value='cancelada'>Cancelada</option></HealthRelationPicker><output data-testid='status'>{status}</output><MedicationCustomColorEditorM138 colors={colors} format='capsula' ownerId='qa-owner' onChoose={hex=>setColors(prev=>toggleMedicationIdentityColor(prev,hex,'capsula'))}/><output data-testid='colors'>{colors.join(',')}</output></>:q.get('surface')==='preference'?<><MedicationManufacturerOverviewM128 medicationId='med' userId='qa-owner' personId={person}/><button type='button' onClick={()=>db.medicamentos.update('med',{synced:true})}>Confirmar recibo sintético</button><button type='button' onClick={()=>setPerson('other')}>Trocar pessoa</button></>:q.get('surface')==='context'?<><Context person={person}/><button type="button" onClick={()=>setPerson('other')}>Trocar pessoa</button></>:q.get('surface')==='catalog'?<><h1 className="text-xl font-bold">Busca farmacêutica</h1>{[{referenceId:'p1',referenceType:'product',canonicalName:'Referência homônima',preview:{manufacturer:'Laboratório A',registrationNumber:'QA-100',presentations:['Comprimido · 10 mg'],ingredients:['Substância A']}},{referenceId:'p2',referenceType:'product',canonicalName:'Referência homônima',preview:{manufacturer:'Laboratório B',registrationNumber:'QA-200',presentations:['Solução · 20 mg/mL'],ingredients:['Substância B']}}].map(result=><MedicationCatalogQuickOption key={result.referenceId} result={result} selected={selected===result.referenceId} onSelect={()=>setSelected(result.referenceId)}/>)}<output data-testid="selection">{selected}</output></>:<>
 <MedicationManufacturerOverviewM128 medicationId="med" userId="qa-owner" personId={person} showPreference={false}/>
 <button type="button" onClick={()=>db.renovacoes.put(acq('unknown','2026-11-25',undefined))}>Simular aquisição sem fabricante</button>
 <button type="button" onClick={()=>setPerson('other')}>Trocar pessoa</button>
 </>}
 </main>;
}
(async()=>{await db.transaction('rw',[db.medicamentos,db.renovacoes,db.farmacias],async()=>{await db.medicamentos.clear();await db.renovacoes.clear();await db.farmacias.clear();await db.medicamentos.put({id:'med',user_id:'qa-owner',person_id:'qa-person',laboratorio_etiqueta:'EMS'});await db.farmacias.put({id:'pharm',user_id:'qa-owner',nome:'Farmácia sintética'});await db.renovacoes.bulkPut([acq('a','2026-11-01','Medley'),acq('b','2026-11-15','Eurofarma'),acq('foreign','2026-11-20','FABRICANTE FORA DO ESCOPO',{person_id:'other'}),acq('future','2027-01-01','PLANO FUTURO',{created_at:'2026-11-01T12:00:00Z'})]);});createRoot(document.getElementById('root')).render(<App/>);})();
`);
(async()=>{let server,browser;const results=[];try{
 await esbuild.build({entryPoints:[path.join(dir,'entry.tsx')],bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(dir,'ui.js'),nodePaths:[path.join(root,'node_modules')],define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'source',setup(build){build.onResolve({filter:/^@\/lib\/db$/},()=>({path:path.join(dir,'db.ts')}));build.onResolve({filter:/^next\/link$/},()=>({path:path.join(dir,'link.tsx')}));build.onResolve({filter:/^@\/lib\/repositories\/medicamentos$/},()=>({path:path.join(dir,'preference.ts')}));build.onResolve({filter:/^@\/hooks\/useAuth$/},()=>({path:path.join(dir,'auth.ts')}));build.onResolve({filter:/^@\/hooks\/useActivePersonId$/},()=>({path:path.join(dir,'person.ts')}));build.onResolve({filter:/^@\//},a=>build.resolve(path.join(root,a.path.slice(2)),{resolveDir:root,kind:a.kind}));}}]});
 execFileSync(path.join(root,'node_modules/.bin/tailwindcss'),['-i','app/globals.css','-o',path.join(dir,'ui.css'),'--minify'],{cwd:root,stdio:'ignore'});
 const fonts=[['Inter','inter',400],['Inter','inter',500],['Inter','inter',600],['Inter','inter',700],['Space Grotesk','space-grotesk',500],['Space Grotesk','space-grotesk',600],['Space Grotesk','space-grotesk',700]];
 fs.appendFileSync(path.join(dir,'ui.css'),fonts.map(([family,id,weight])=>'@font-face{font-family:"'+family+'";font-weight:'+weight+';src:url(data:font/woff2;base64,'+fs.readFileSync(path.join(external,'node_modules','@fontsource',id,'files',id+'-latin-'+weight+'-normal.woff2')).toString('base64')+') format("woff2")}').join('\n')+'\n:root{--font-body:"Inter";--font-display:"Space Grotesk";--font-mono:monospace}body{font-family:var(--font-body),sans-serif}');
 fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html><html class="dark" lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/ui.css"></head><body><div id="root"></div><script src="/ui.js"></script></body></html>');
 server=http.createServer((q,res)=>{const url=new URL(q.url,'http://localhost').pathname;const files={'/':['index.html','text/html'],'/ui.js':['ui.js','application/javascript'],'/ui.css':['ui.css','text/css'],'/icon-v2-192x192.png':[path.join(root,'public/icon-v2-192x192.png'),'image/png']};const f=files[url];if(!f){res.writeHead(404).end();return;}res.setHeader('Content-Type',f[1]);res.end(fs.readFileSync(path.isAbsolute(f[0])?f[0]:path.join(dir,f[0])));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
 const chromium=(await import(pathToFileURL(req.resolve('@sparticuz/chromium')).href)).default;
 browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
 for(const width of [320,360,390,430])for(const scale of [100,125]){
 const p=await browser.newPage({viewport:{width,height:740},isMobile:true,hasTouch:true,reducedMotion:'reduce'});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
 const open=async(query)=>{await p.goto(origin+'?'+query);await p.addStyleTag({content:'html{font-size:'+scale+'%}'});await p.locator('main').waitFor();await p.evaluate(()=>document.fonts.ready);};
 const capture=async(name)=>{await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:path.join(out,name+'-'+width+'-'+scale+'.png'),fullPage:true,animations:'disabled'});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' horizontal overflow '+width+'/'+scale);assert.deepEqual(errors,[]);results.push({name,width,scale});};
 await open('surface=manufacturer');await p.getByText('Última aquisição realizada',{exact:true}).waitFor();assert(await p.getByText('Eurofarma',{exact:true}).first().isVisible());assert(await p.getByText('Não confirmado',{exact:true}).isVisible());await p.getByText('Histórico de fabricantes (2)',{exact:true}).click();assert(await p.getByText('Medley',{exact:true}).isVisible());assert.equal(await p.getByText('FABRICANTE FORA DO ESCOPO',{exact:true}).count(),0);assert.equal(await p.getByText('PLANO FUTURO',{exact:true}).count(),0);assert.equal(await p.getByRole('link',{name:'Abrir aquisição e relatos'}).count(),2);await capture('manufacturer-history');await p.getByRole('button',{name:'Simular aquisição sem fabricante'}).click();await p.getByText('Histórico de fabricantes (3)',{exact:true}).waitFor();assert(await p.getByText('Fabricante não informado',{exact:true}).first().isVisible());await capture('manufacturer-reactive');await p.getByRole('button',{name:'Trocar pessoa'}).click();await p.getByText('Histórico indisponível para esta pessoa.',{exact:true}).waitFor();assert.equal(await p.getByText('Eurofarma',{exact:true}).count(),0);await capture('manufacturer-scope');
 await open('surface=catalog');const optionA=p.getByRole('button',{name:'Usar referência Referência homônima · Laboratório A · QA-100',exact:true}),optionB=p.getByRole('button',{name:'Usar referência Referência homônima · Laboratório B · QA-200',exact:true});await optionB.click();assert.equal(await p.getByTestId('selection').textContent(),'p2');assert.equal(await optionA.getAttribute('aria-pressed'),'false');assert.equal(await optionB.getAttribute('aria-pressed'),'true');assert(await p.getByText('Solução · 20 mg/mL',{exact:true}).isVisible());await capture('catalog-homonyms');
 await open('surface=context');await p.getByText('Continuidade no período documentado',{exact:true}).waitFor();await p.getByText('Conferir registros e consultas (2)',{exact:true}).click();assert(await p.getByText('Consulta sintética',{exact:true}).isVisible());assert(await p.getByText('Sintoma sintético',{exact:true}).isVisible());assert.equal(await p.getByText('FORA DO ESCOPO',{exact:true}).count(),0);assert.equal(await p.getByText('PLANEJADA',{exact:true}).count(),0);const links=await p.getByRole('link',{name:'Abrir registro original'}).evaluateAll(es=>es.map(e=>e.getAttribute('href')));assert(links.some(h=>h.startsWith('/saude/consultas/detalhes?id=c&')));assert(links.some(h=>h.startsWith('/saude/registros/detalhes?id=s&')));await capture('v06-context');await p.getByRole('button',{name:'Trocar pessoa'}).click();assert(await p.getByText('Sem contexto autorizado',{exact:true}).isVisible());assert.equal(await p.getByText('Sintoma sintético',{exact:true}).count(),0);await capture('v06-scope');
 await p.addInitScript(()=>localStorage.setItem(['vault:m128:manufacturer-preference','qa-owner','qa-person','med'].map(encodeURIComponent).join(':'),'Legacy preference'));
 await open('surface=preference');
 const pref=p.getByLabel('Fabricante preferido (opcional)',{exact:true});await pref.waitFor();await p.getByText('Preferência recuperada; aguardando sincronização.',{exact:true}).waitFor();
 assert.equal(await pref.inputValue(),'Legacy preference');
 await p.getByRole('button',{name:'Confirmar recibo sintético'}).click();
 await p.waitForFunction(()=>localStorage.getItem(['vault:m128:manufacturer-preference','qa-owner','qa-person','med'].map(encodeURIComponent).join(':'))===null);
 await p.getByText('Preferência sincronizada.',{exact:true}).waitFor();
 assert.equal(await p.getByText('Há uma preferência antiga neste aparelho diferente da sincronizada.',{exact:false}).count(),0);
 await pref.fill('Synthetic preferred');await p.getByRole('button',{name:'Salvar preferência',exact:true}).click();
 await p.getByText('Preferência salva no cadastro; aguardando sincronização.',{exact:true}).waitFor();
 assert.equal(await pref.inputValue(),'Synthetic preferred');assert.equal(await p.getByText('Há uma preferência antiga neste aparelho diferente da sincronizada.',{exact:false}).count(),0);await capture('preferred-manufacturer');
 await p.getByRole('button',{name:'Trocar pessoa'}).click();await p.getByText('Histórico indisponível para esta pessoa.',{exact:true}).waitFor();assert.equal(await pref.inputValue(),'');assert(await p.getByRole('button',{name:'Salvar preferência',exact:true}).isDisabled());await capture('preferred-isolation');
 await open('surface=controls');
 const badge=p.locator('[data-provenance="ultima_aquisicao"]');assert.equal((await badge.textContent()).trim(),'Eurofarma');
 await p.getByRole('button',{name:'Estoque baixo: 9 comprimidos. Conferir saldo',exact:true}).click();assert.equal(await p.getByTestId('review').textContent(),'1');
 await p.getByRole('button',{name:'Status da retirada: Agendada',exact:true}).click();const dialog=p.getByRole('dialog',{name:'Status da retirada',exact:true});await dialog.waitFor();assert.equal(await dialog.locator('input').count(),0);await capture('fixed-selector');await dialog.getByText('Realizada',{exact:true}).click();assert.equal(await p.getByTestId('status').textContent(),'realizada');
 await p.getByRole('button',{name:'Personalizar cor',exact:true}).click();const colors=p.getByRole('dialog',{name:'Personalizar cor',exact:true});await colors.waitFor();assert.equal(await colors.locator('input[type="color"]').count(),0);assert.equal(await colors.locator('input[type="range"]').count(),3);await capture('hsl-custom');
 await colors.getByText('Informar código HEX (opcional)',{exact:true}).click();await colors.getByLabel('Código da cor',{exact:true}).fill('#FF0000');await colors.getByLabel('Código da cor',{exact:true}).blur();await colors.getByRole('button',{name:'Aplicar e salvar cor',exact:true}).click();assert.equal(await p.getByTestId('colors').textContent(),'#FACC15,#FF0000');
 await p.getByRole('button',{name:'Personalizar cor',exact:true}).click();await p.getByRole('button',{name:'Usar cor recente #FF0000',exact:true}).waitFor();await p.getByRole('button',{name:'Cancelar',exact:true}).click();assert.equal(await p.getByTestId('colors').textContent(),'#FACC15,#FF0000');
 await p.close();
 }
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({source:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),fixture:true,results},null,2));console.log('MANUFACTURER_RESIDUAL_VISUAL_OK',results.length);
 }finally{await browser?.close();server?.close();fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1});
