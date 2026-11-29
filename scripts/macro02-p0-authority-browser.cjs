'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {build}=require(path.join(process.env.P0_TOOLS,'node_modules/esbuild')),{chromium}=require(path.join(process.env.P0_TOOLS,'node_modules/playwright'));
const {fixture,id}=require('../test-vault-macro02-real-evidence.cjs');
const f=fixture(),source={id:'synthetic-source',authority:'anvisa',label:'Synthetic official',url:'https://www.gov.br/anvisa/pt-br',version:'fixture-v1',verifiedAt:'2026-11-20'};
function med(i,kind){const m=structuredClone(f.local.rows.medicamentos[i]);m.tipo_receita='comum';const r=m.catalog_snapshot.reference;r.sources=[source];r.regulatoryIdentity={referenceType:'product',productId:id(980000+i)};r.activeIngredients=['Synthetic Compound'];r.regulatoryRules=[{vaultPrescriptionType:'amarela',prescriptionModelCode:'notificacao_a',prescriptionModel:'A',sources:[source]}];if(kind==='unknown')r.presentations=[];if(kind==='conflict')r.presentations=[{label:'2 mg comprimido',pharmaceuticalForm:'comprimido'}];if(kind==='foreign')r.canonicalName='Unrelated';return m;}
const rows=[med(0,'exact'),med(1,'unknown'),med(2,'conflict'),med(3,'foreign')];
const js=[
"import React from 'react';import {createRoot} from 'react-dom/client';",
"import {useMedicationCatalogProfiles} from '@/hooks/useMedicationRegulatoryProfiles';",
"import {regulatoryCopyUX360} from '@/lib/medications/regulatory-copy-ux360';",
"import {hasConfirmedControlledRegime} from '@/lib/medication-intelligence/controlled-filter';",
"import {resolveMedicationKnowledgeM153P4} from '@/lib/medication-intelligence/knowledge-resolver-m153p4';",
"import {reconcileMedicationP6} from '@/lib/health-intelligence/pharmalens-reconciliation-p6';",
"import {MedicationOfficialGuidanceMacro1} from '@/components/saude/MedicationOfficialGuidanceMacro1';",
"const rows="+JSON.stringify(rows)+";",
"function Surface(){const {regulatoryProfiles,catalogIdentities}=useMedicationCatalogProfiles(rows,false);const results=rows.map(m=>{const p=regulatoryProfiles[m.id],i=catalogIdentities[m.id],copy=regulatoryCopyUX360(p,i?.regulatoryNeedsReview,undefined,i?.authorityState),k=resolveMedicationKnowledgeM153P4(m,'2026-11-29'),rec=reconcileMedicationP6({medication:m,documents:[],renewals:[],userId:m.user_id,personId:m.person_id,regulatory:p});return {verified:p?.verified,knownClass:Boolean(p?.classEvidence),review:copy.review,official:copy.official,controlled:hasConfirmedControlledRegime(p),knowledgeConflicts:k.conflicts.length,regulatoryStatus:rec.regulatoryStatus};});globalThis.results=results;return React.createElement('main',{},rows.map(m=>React.createElement('article',{key:m.id},React.createElement('p',{},regulatoryProfiles[m.id]?.label),React.createElement(MedicationOfficialGuidanceMacro1,{medication:m}))))}",
"createRoot(document.getElementById('root')).render(React.createElement(Surface));"
].join('\n');
(async()=>{
 const bundle=await build({stdin:{contents:js,resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"test"','process.env.NEXT_PUBLIC_SUPABASE_URL':'"https://example.invalid"','process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY':'"synthetic-only"'},plugins:[{name:'no-network',setup(b){b.onResolve({filter:/^@\/lib\/medication-catalog\/use-evidence-provider-macro1$/},()=>({path:'use',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:"export async function readOfficialUseEvidenceM1(id){(globalThis.guidanceCalls??=[]).push(id);return [];}",loader:'js'}));}}]});
 const server=http.createServer((q,r)=>{r.setHeader('Content-Type','text/html');r.end('<html><body><div id="root"></div></body></html>')});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});try{const ctx=await browser.newContext();const net=[];await ctx.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():(net.push(r.request().url()),r.abort()));const page=await ctx.newPage();await page.goto(origin);await page.addScriptTag({content:bundle.outputFiles[0].text});await page.waitForFunction(()=>globalThis.results?.length===4&&globalThis.guidanceCalls?.length===1);const result=await page.evaluate(()=>({profiles:globalThis.results,guidanceCalls:globalThis.guidanceCalls.length}));assert.deepEqual(net,[]);
 const [exact,unknown,conflict,foreign]=result.profiles;assert.equal(exact.verified,true);assert.equal(exact.official,true);assert.equal(exact.controlled,true);assert.equal(exact.knowledgeConflicts,1);assert.equal(exact.regulatoryStatus,'official_exact');
 for(const p of [unknown,conflict,foreign]){assert.equal(p.verified,false);assert.equal(p.official,false);assert.equal(p.controlled,false);assert.equal(p.knowledgeConflicts,0);assert.notEqual(p.regulatoryStatus,'official_exact');}
 assert.equal(unknown.knownClass,true);assert.equal(unknown.review,true);assert.equal(result.guidanceCalls,1);
 fs.writeFileSync(path.join(process.env.P0_OUT,'authority-browser.json'),JSON.stringify({format:'P0_REAL_REACT_AUTHORITY_SYNTHETIC',candidate:'a4a3107bd82b280681738ff073ad9159e995e2b7',result,productionWrites:0,networkCalls:0},null,2));await page.screenshot({path:path.join(process.env.P0_OUT,'authority-browser.png'),fullPage:true});console.log('P0_REAL_REACT_AUTHORITY_UI_PASS 4/4; guidance only exact; no network');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
