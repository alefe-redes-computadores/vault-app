#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),cp=require('node:child_process'),assert=require('node:assert/strict'),{createRequire}=require('node:module'),{performance}=require('node:perf_hooks'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),external=process.env.VAULT_BROWSER_MODULES,evidence=process.env.VAULT_AUDIT_EVIDENCE;
const req=createRequire(path.join(external,'package.json')),esbuild=req('esbuild'),{chromium:pw}=req('playwright-core');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vault-f2-audit-'));
const fixtureSource=fs.readFileSync(path.join(root,'scripts/test-one-vault-j02-j05-chromium.cjs'),'utf8');
const fixture=fixtureSource.split('const fixture=String.raw'+String.fromCharCode(96))[1].split(String.fromCharCode(96)+';\nconst entry=')[0].replace('const repo=new VitalRepository','export const repo=new VitalRepository').replace('const drafts=createVitalDraftStorage','export const drafts=createVitalDraftStorage');
const entry=[
"import React from 'react';",
"import {createRoot} from 'react-dom/client';",
"import {NutritionMealJourney} from '@/components/vital/nutrition-f2/NutritionMealJourney';",
"import {createMealJourney} from '@/lib/vital/nutrition-f2/meal-journey';",
"import {createMealController} from '@/lib/vital/nutrition-f2/meal-controller';",
"import {blankLabelFields} from '@/lib/vital/nutrition-f2/label-form-draft';",
"import {repo,drafts,db,scope,USER,PERSON} from './fixture';",
"let fail=false,attempts=0;const save=repo.saveMealF2.bind(repo);repo.saveMealF2=async(...args)=>{attempts++;if(fail){fail=false;throw Error('QA writer unavailable');}return save(...args);};",
"window.qa={ready:false,failNext:()=>{fail=true;},state:async()=>({rows:await db.table('vital_meals').toArray(),queue:await db.table('syncQueue').toArray(),drafts:await db.table('vital_drafts').toArray(),attempts,operation:window.qa.operation,meal:window.qa.meal})};",
"(async()=>{await db.table('persons').put({id:PERSON,user_id:USER});const j=createMealJourney(createMealController({repo,drafts}),scope);const meal=crypto.randomUUID(),operation=crypto.randomUUID();let s=await j.start(meal,operation,{day:'2026-11-20',time:null,kind:'lunch',custom_label:null,plan_version_id:null,notes:null});const fields=blankLabelFields();fields.sodium_mg={raw:'1',unit:'mg',state:'value',confirmed:true,observed:null};s=await j.addLabel(s,{schema:1,recordId:crypto.randomUUID(),versionId:crypto.randomUUID(),itemId:crypto.randomUUID(),name:'QA fixture',code:'',basis:'per100',base:'g',portion:'',quantity:'1',fields,capture:null});s=await j.review(s,s.value.draft.items[0].id,true);await j.seal(s);window.qa.operation=operation;window.qa.meal=meal;createRoot(document.getElementById('root')).render(<NutritionMealJourney scope={scope} repo={repo} drafts={drafts} today='2026-12-09' day='2026-11-20' planId={null} meals={[]} onClose={()=>{}} onSaved={()=>{}}/>);window.qa.ready=true;})().catch(e=>{window.qa.error=String(e);console.error(e);});"
].join('\n');
(async()=>{
let server,browser;
try{
 fs.writeFileSync(path.join(dir,'fixture.tsx'),fixture);fs.writeFileSync(path.join(dir,'entry.tsx'),entry);
 const target=path.join(root,'components/vital/nutrition-f2/NutritionMealJourney.tsx');
 const before=cp.execFileSync('git',['show','86660d329587e0b85a52de56fec547c178fc7b73:components/vital/nutrition-f2/NutritionMealJourney.tsx'],{cwd:root,encoding:'utf8'});
 const mocks=new Set(['@/hooks/useAuth','@/hooks/useActivePersonId','@/hooks/usePrivacyMode','@/components/health-intelligence/VaultBrainVoiceInput','@/lib/repositories/tratamentos','@/hooks/useVitalRuntime','@/hooks/useRegistrosSaude','@/hooks/useConsultas','@/hooks/useCareFlowM2','@/hooks/useBrainV5Pulse','@/hooks/useHealthReminders','@/lib/db','@/lib/supabase/local-auth','@/lib/supabase/client','@/lib/haptics','@/components/ToastProvider','@/contexts/HealthIntelligenceContext','next/navigation','next/link']);
 for(const side of ['baseline','candidate'])await esbuild.build({entryPoints:[path.join(dir,'entry.tsx')],bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(dir,side+'.js'),nodePaths:[path.join(root,'node_modules')],define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'isolated-fixture',setup(build){build.onResolve({filter:/^(?:@\/|next\/)/},a=>{if(mocks.has(a.path))return {path:path.join(dir,'fixture.tsx')};return a.path.startsWith('@/')?build.resolve(path.join(root,a.path.slice(2)),{resolveDir:root,kind:a.kind}):undefined;});if(side==='baseline')build.onLoad({filter:/NutritionMealJourney\.tsx$/},a=>a.path===target?{contents:before,loader:'tsx',resolveDir:path.dirname(target)}:undefined);}}]});
 cp.execFileSync(path.join(root,'node_modules/.bin/tailwindcss'),['-i','app/globals.css','-o',path.join(dir,'ui.css'),'--minify'],{cwd:root,stdio:'inherit'});
 server=http.createServer((r,s)=>{const route=(r.url||'').split('?')[0];if(route==='/baseline'||route==='/candidate'){s.setHeader('Content-Type','text/html');return s.end('<!doctype html><html lang="pt-BR" class="dark"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/ui.css"></head><body><div id="root"></div><script src="'+route+'.js"></script></body></html>');}const name=route.slice(1);if(!['baseline.js','candidate.js','ui.css'].includes(name)){s.writeHead(404);return s.end();}s.setHeader('Content-Type',name.endsWith('.js')?'application/javascript':'text/css');fs.createReadStream(path.join(dir,name)).pipe(s);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const chromium=(await import(pathToFileURL(req.resolve('@sparticuz/chromium')).href)).default;
 browser=await pw.launch({headless:true,executablePath:await chromium.executablePath(),args:chromium.args});
 const samples={baseline:[],candidate:[]},errors=[];
 for(const side of ['baseline','candidate','candidate','baseline','baseline','candidate','candidate','baseline','baseline','candidate','candidate','baseline','candidate','baseline']){
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});page.on('pageerror',e=>errors.push(String(e)));await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await page.goto(origin+'/'+side);await page.waitForFunction(()=>window.qa?.ready||window.qa?.error,{},{timeout:30000});assert.equal(await page.evaluate(()=>window.qa.error),undefined);
  await page.getByRole('button',{name:/Atualizado/}).click();const initial=await page.evaluate(()=>window.qa.state());assert.equal(initial.rows.length,0);assert.equal(initial.queue.length,0);assert.equal(initial.drafts.length,1);
  let button=page.getByRole('button',{name:side==='baseline'?'Confirmar refeição':'Registrar refeição',exact:true});await button.waitFor();
  const retry=side==='candidate'&&samples.candidate.length===6;let clicks=0;
  if(retry){await page.evaluate(()=>window.qa.failNext());await button.click();await page.getByRole('alert').filter({hasText:'QA writer unavailable'}).waitFor();const failed=await page.evaluate(()=>window.qa.state());assert.equal(failed.rows.length,0);assert.equal(failed.queue.length,0);assert.equal(failed.drafts.length,1);assert.equal(failed.operation,initial.operation);}
  const start=performance.now();
  if(side==='baseline'){await button.click();clicks++;assert.equal((await page.evaluate(()=>window.qa.state())).rows.length,0);button=page.getByRole('alertdialog').getByRole('button',{name:'Registrar',exact:true});await button.click();clicks++;}
  else{await button.evaluate(e=>{e.click();e.click();});clicks++;}
  await page.getByRole('heading',{name:'Refeição salva no aparelho',exact:true}).waitFor();const final=await page.evaluate(()=>window.qa.state());
  assert.equal(final.rows.length,1);assert.equal(final.rows[0].id,initial.meal);assert.equal(final.rows[0].nutrition_f2.operation_id,initial.operation);assert.equal(final.rows[0].person_id,'20000000-0000-4000-8000-000000000001');assert.equal(final.drafts.length,0);
  assert.equal(final.queue.filter(q=>q.table==='vital_meals').length,1);assert.equal(final.attempts,retry?2:1);
  samples[side].push({clicks,ms:performance.now()-start,retry});if(retry)await page.screenshot({path:path.join(evidence,'f2-retry-success.png')});await page.close();
 }
 assert.deepEqual(errors,[]);assert(samples.baseline.every(x=>x.clicks===2));assert(samples.candidate.every(x=>x.clicks===1));
 fs.writeFileSync(path.join(evidence,'f2-confirmation.json'),JSON.stringify({baseline:'86660d329587e0b85a52de56fec547c178fc7b73',candidate:process.env.AUDIT_CANDIDATE,method:'Same candidate dependencies and real IndexedDB. Only F2 component replaced for baseline. Browser timings include automation, not human decision time. Last candidate sample includes injected pre-write failure followed by measured retry.',samples},null,2));
 console.log('F2_CONFIRMATION_2_TO_1_REAL_INDEXEDDB_PASS',JSON.stringify(samples));
}finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
