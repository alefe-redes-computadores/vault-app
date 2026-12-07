'use strict';
// Actual React components and extracted actual modal JSX, synthetic records and transport only.
// No remote auth, product writes or clinical authority bypass. A fixture IndexedDB
// verifies browser serialization/reopening; it does not certify real sync or the canonical writer.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),http=require('node:http'),zlib=require('node:zlib'),cp=require('node:child_process');
const root=process.cwd(), deps=process.env.VAULT_BROWSER_DEPS;
if(!deps)throw Error('Set VAULT_BROWSER_DEPS to installed pinned browser dependencies');
const dep=require('node:module').createRequire(path.join(deps,'package.json')),esbuild=dep('esbuild'),{chromium}=dep('playwright-core'),binary=dep('@sparticuz/chromium').default||dep('@sparticuz/chromium');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'vault-r2-browser-'));
const modalSource=fs.readFileSync(path.join(root,'app/saude/medicamentos/page.tsx'),'utf8');
const marker='const evidence=reconcileMedicationP6({medication:selectedRegulatoryMedication';
const m=modalSource.indexOf(marker,modalSource.indexOf('id="vault-regulatory-dialog-title"'));
assert(m>0);
const end=modalSource.indexOf('              })()}',m);assert(end>m);
const body=modalSource.slice(m,end);
const entry=[
 'import React from "react";import {createRoot} from "react-dom/client";import Dexie from "dexie";',
 'import {MedicationKnowledgePanelM153P4} from "@/components/saude/MedicationKnowledgePanelM153P4";',
 'import {reconcileMedicationP6} from "@/lib/health-intelligence/pharmalens-reconciliation-p6";',
 'import {regulatoryCopyUX360,regulatoryReviewNoticeUX360} from "@/lib/medications/regulatory-copy-ux360";',
 'import {resolveMedicationKnowledgeM153P4} from "@/lib/medication-intelligence/knowledge-resolver-m153p4";',
 'const db=new Dexie("vault-attribute-r2-fixture");db.version(1).stores({meds:"id,user_id,person_id",outbox:"id,medicationId"});',
 'const source={id:"qa-source",authority:"anvisa",label:"Fonte sintética QA",url:"https://dados.anvisa.gov.br/dados/TA_PRECOS_MEDICAMENTOS.csv",version:"qa-v1",active:true,verifiedAt:"2026-11-20"};',
 'const id="00000000-0000-4000-8000-000000000001";',
 'const ref={id,canonicalName:"Fixture QA",activeIngredients:["Componente A QA","Componente B QA"],sources:[source],identitySources:[source],ingredientEvidence:[{substanceId:"a",name:"Componente A QA",sources:[source],linkSources:[source]},{substanceId:"b",name:"Componente B QA",sources:[source],linkSources:[source]}],regulatoryIdentity:{referenceType:"product",productId:id,registrationNumber:"123456789"},presentations:[{label:"2 MG + 3 MG SOL OTO CT FR 10 ML",productId:id,sources:[source]}],regulatoryRules:[{subjectId:"a",subjectName:"Componente A QA",regulatoryClass:"A3 QA",vaultPrescriptionType:"amarela",prescriptionModel:"Notificação A",sources:[source]}]};',
 'const med={id:"m",user_id:"u",person_id:"p",nome:"Fixture QA",dosagem:"1 mg",formato:"gota",tipo_receita:"amarela",catalog_snapshot:{schema:1,match_kind:"exact",reference:ref},updated_at:"2026-12-03T00:00:00Z"};',
 'const profile={verified:false,label:"Notificação A",referenceIdentity:"confirmed",reviewReasons:["presentation-review"],classEvidence:{label:"Notificação A",modelCode:"notificacao_a",declaredType:"amarela",sourceLabel:"QA",scope:"substance",railColor:"#eab308"}};',
 'function Modal({record,variant}){const selectedRegulatoryMedication=record,selectedRegulatory=variant==="divergence"?{...profile,referenceIdentity:"possible_divergence",reviewReasons:["identity-divergence"]}:profile,selectedRegulatoryNeedsReview=true,selectedRegulatoryAuthority=selectedRegulatory.referenceIdentity,prescriptionDocumentsP6=[{id:"doc",user_id:"u",person_id:"p",type:"receita",entidade_tipo:"medicamento",entidade_id:"m",title:"Receita sintética"}],renewalsByMedication=new Map(),treatmentOwner={id:"u"},activePersonId="p";'+body+'}',
 'const root=createRoot(document.getElementById("root"));',
 'async function render(variant="partial"){let record=await db.meds.get("m");if(!record){await db.transaction("rw",db.meds,db.outbox,async()=>{await db.meds.add(med);await db.outbox.add({id:"op",medicationId:"m",snapshot:med.catalog_snapshot})});record=await db.meds.get("m")}root.render(<><Modal record={record} variant={variant}/><MedicationKnowledgePanelM153P4 medication={record}/></>);window.receipt={record,outbox:await db.outbox.toArray(),resolution:resolveMedicationKnowledgeM153P4(record)};document.body.dataset.ready="yes"}',
 'window.renderVariant=render;render().catch(e=>{document.body.dataset.failure=String(e);throw e});'
].join('\n');
(async()=>{
 const runtime=path.join(tmp,'runtime');fs.mkdirSync(runtime);
 const binDir=path.join(deps,'node_modules','@sparticuz','chromium','bin');
 const tar=zlib.brotliDecompressSync(fs.readFileSync(path.join(binDir,'al2023.tar.br')));
 cp.execFileSync('tar',['-xf','-','-C',runtime],{input:tar});
 const exe=await binary.executablePath();
 const build=await esbuild.build({stdin:{contents:entry,loader:'tsx',resolveDir:root},bundle:true,platform:'browser',write:false,jsx:'automatic',define:{'process.env':'{}'},plugins:[{name:'fixture-transport',setup(b){b.onResolve({filter:/^@\/lib\/supabase\/client$/},()=>({path:'transport',namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export const supabase={from(){throw Error("No remote transport in attribute fixture")}};',loader:'js'}));b.onResolve({filter:/^@\//},args=>{let p=path.join(root,args.path.slice(2));for(const candidate of [p,p+'.ts',p+'.tsx',path.join(p,'index.ts')])if(fs.existsSync(candidate)&&fs.statSync(candidate).isFile())return{path:candidate};return null})}}]});
 const js=build.outputFiles[0].text;
 const server=http.createServer((req,res)=>{if(req.url==='/bundle.js'){res.writeHead(200,{'content-type':'application/javascript'});return res.end(js)}res.writeHead(200,{'content-type':'text/html'});res.end('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>')});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,profile=path.join(tmp,'profile');
 let ctx;const external=[],errors=[];
 try{
  const launch=async()=>{ctx=await chromium.launchPersistentContext(profile,{executablePath:exe,args:binary.args,headless:true,viewport:{width:390,height:844},env:{...process.env,LD_LIBRARY_PATH:[path.join(runtime,'lib'),path.join(runtime,'lib64'),process.env.LD_LIBRARY_PATH||''].join(':'),FONTCONFIG_PATH:'/tmp/fonts',FONTCONFIG_FILE:'/tmp/fonts/fonts.conf'}});await ctx.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();external.push(r.request().url());return r.abort()});const page=ctx.pages()[0]||await ctx.newPage();page.on('pageerror',e=>errors.push(String(e)));await page.goto(origin);await page.locator('body[data-ready=yes]').waitFor({timeout:15000});return page};
  let page=await launch();let scope=page.locator('[data-vault-ux360-prescription-sources]');
  await scope.getByText('Classe do catálogo:').waitFor();assert.equal(await scope.locator('[role=status]').count(),0);assert.equal(await scope.getByText('Limites da referência').count(),1);
  assert.equal(await scope.getByText('Classificação aplicável confirmada:').count(),0);assert.equal(await scope.getByText('Documento de receita vinculado').count(),1);console.log('PASS actual modal separates documentary class and personal document');
  await scope.getByText('Limites da referência').click();await scope.getByText('Apresentação pessoal não confirmada.').waitFor();console.log('PASS progressive disclosure');
  await page.locator('#conhecimento-regulatorio-m153p4').getByText('Componente A QA',{exact:true}).waitFor();await page.locator('#conhecimento-regulatorio-m153p4').getByText('Componente B QA',{exact:true}).waitFor();
  const before=await page.evaluate(()=>window.receipt);assert(before.resolution.facts.some(x=>x.kind==='concentration'&&x.value==='2 MG + 3 MG'));assert(before.resolution.facts.some(x=>x.kind==='pharmaceutical_form'&&x.value==='solução otológica'));assert.equal(before.record.dosagem,'1 mg');console.log('PASS actual knowledge panel and independent compound strength/form');
  await page.evaluate(()=>window.renderVariant('divergence'));await scope.locator('[role=status]').getByText('Identidade divergente: confira o produto selecionado.').waitFor();console.log('PASS specific divergent identity alert retained');
  await ctx.close();ctx=null;page=await launch();const after=await page.evaluate(()=>window.receipt);assert.deepEqual(after,before);console.log('PASS real Chromium IndexedDB fixture survives full context restart');
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('R2_CHROMIUM_PASS=5 transport=synthetic persistence=fixture not canonical writer or remote sync');
 }finally{if(ctx)await ctx.close();await new Promise(r=>server.close(r));fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
