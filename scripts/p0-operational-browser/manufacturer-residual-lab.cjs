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
fs.writeFileSync(path.join(dir,'link.tsx'),`import React from 'react'; export default function Link({href,children,...props}){return <a href={href} {...props}>{children}</a>}`);
fs.writeFileSync(path.join(dir,'entry.tsx'),`
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {db} from '@/lib/db';
import {MedicationManufacturerOverviewM128} from '@/components/saude/MedicationManufacturerOverviewM128';
import {MedicationCatalogQuickOption} from '@/components/saude/MedicationCatalogQuickOption';
import {attachManufacturerMetadata} from '@/lib/medications/manufacturer-experience';
const q=new URLSearchParams(location.search);
const acq=(id,day,manufacturer,extra={})=>({id,user_id:'qa-owner',person_id:'qa-person',medicamento_id:'med',tipo_aquisicao:'comprado',data_aquisicao:day,created_at:day+'T15:00:00Z',observacoes:attachManufacturerMetadata('',{manufacturer}),quantidade:30,medicamento_dosagem:'10 mg',farmacia_id:'pharm',...extra});
function App(){
 const [selected,setSelected]=useState(''),[person,setPerson]=useState('qa-person');
 return <main className="mx-auto max-w-lg space-y-4 bg-void p-4 text-ink-primary">
 {q.get('surface')==='catalog'?<><h1 className="text-xl font-bold">Busca farmacêutica</h1>{[{referenceId:'p1',referenceType:'product',canonicalName:'Referência homônima',preview:{manufacturer:'Laboratório A',registrationNumber:'QA-100',presentations:['Comprimido · 10 mg'],ingredients:['Substância A']}},{referenceId:'p2',referenceType:'product',canonicalName:'Referência homônima',preview:{manufacturer:'Laboratório B',registrationNumber:'QA-200',presentations:['Solução · 20 mg/mL'],ingredients:['Substância B']}}].map(result=><MedicationCatalogQuickOption key={result.referenceId} result={result} selected={selected===result.referenceId} onSelect={()=>setSelected(result.referenceId)}/>)}<output data-testid="selection">{selected}</output></>:<>
 <MedicationManufacturerOverviewM128 medicationId="med" userId="qa-owner" personId={person} showPreference={false}/>
 <button type="button" onClick={()=>db.renovacoes.put(acq('unknown','2026-11-25',undefined))}>Simular aquisição sem fabricante</button>
 <button type="button" onClick={()=>setPerson('other')}>Trocar pessoa</button>
 </>}
 </main>;
}
(async()=>{await db.transaction('rw',[db.medicamentos,db.renovacoes,db.farmacias],async()=>{await db.medicamentos.clear();await db.renovacoes.clear();await db.farmacias.clear();await db.medicamentos.put({id:'med',user_id:'qa-owner',person_id:'qa-person',laboratorio_etiqueta:'EMS'});await db.farmacias.put({id:'pharm',user_id:'qa-owner',nome:'Farmácia sintética'});await db.renovacoes.bulkPut([acq('a','2026-11-01','Medley'),acq('b','2026-11-15','Eurofarma'),acq('foreign','2026-11-20','FABRICANTE FORA DO ESCOPO',{person_id:'other'}),acq('future','2027-01-01','PLANO FUTURO',{created_at:'2026-11-01T12:00:00Z'})]);});createRoot(document.getElementById('root')).render(<App/>);})();
`);
(async()=>{let server,browser;const results=[];try{
 await esbuild.build({entryPoints:[path.join(dir,'entry.tsx')],bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(dir,'ui.js'),nodePaths:[path.join(root,'node_modules')],define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'source',setup(build){build.onResolve({filter:/^@\/lib\/db$/},()=>({path:path.join(dir,'db.ts')}));build.onResolve({filter:/^next\/link$/},()=>({path:path.join(dir,'link.tsx')}));build.onResolve({filter:/^@\//},a=>build.resolve(path.join(root,a.path.slice(2)),{resolveDir:root,kind:a.kind}));}}]});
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
 await open('surface=catalog');const optionA=p.getByRole('button',{name:'Usar referência Referência homônima · Laboratório A · QA-100',exact:true}),optionB=p.getByRole('button',{name:'Usar referência Referência homônima · Laboratório B · QA-200',exact:true});await optionB.click();assert.equal(await p.getByTestId('selection').textContent(),'p2');assert.equal(await optionA.getAttribute('aria-pressed'),'false');assert.equal(await optionB.getAttribute('aria-pressed'),'true');assert(await p.getByText('Solução · 20 mg/mL',{exact:true}).isVisible());await capture('catalog-homonyms');await p.close();
 }
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({source:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),fixture:true,results},null,2));console.log('MANUFACTURER_RESIDUAL_VISUAL_OK',results.length);
 }finally{await browser?.close();server?.close();fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1});
