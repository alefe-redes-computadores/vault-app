'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),{createRequire}=require('node:module'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),external=process.env.VAULT_BROWSER_MODULES;
if(!external)throw Error('isolated Chromium dependencies required');
const req=createRequire(path.join(external,'package.json')),esbuild=req('esbuild'),{chromium:pw}=req('playwright-core');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vault-pharmalens-browser-'));
const evidence=path.join(root,'artifacts/pharmalens-browser');fs.mkdirSync(evidence,{recursive:true});
const fixture=[
"const row={id:'synthetic-product',product_name:'Produto sintético de teste',registration_number:'123456789',active:true};",
"export const reads=[];",
"export const supabase={from(table){if(table!=='medication_products')throw Error('unexpected fixture table');reads.push(table);let selected=[row];const q={select(){return q},eq(k,v){selected=selected.filter(x=>x[k]===v);return q},async maybeSingle(){return{data:selected[0]??null,error:null}}};return q},rpc(){throw Error('unexpected fuzzy path')}};",
].join('\n');
const entry=[
"import React,{useState,useEffect} from 'react';",
"import {createRoot} from 'react-dom/client';",
"import {SupabaseMedicationCatalogProvider} from '@/lib/medication-catalog/supabase-provider';",
"import {MedicationCatalogQuickOption} from '@/components/saude/MedicationCatalogQuickOption';",
"import {PharmaLensDocumentStudioCI360} from '@/components/saude/PharmaLensDocumentStudioCI360';",
"import {reads} from './fixture';",
"const provider=new SupabaseMedicationCatalogProvider();const original={id:'synthetic-med',user_id:'synthetic-account',person_id:'synthetic-person-a',nome:'Cadastro sintético',dosagem:'10 mg',formato:'comprimido',tipo_receita:'comum',estoque_quantidade:17};",
"const before=JSON.stringify(original);window.qa={unchanged:()=>before===JSON.stringify(original),reads:()=>reads.length};",
"function App(){const [person,setPerson]=useState(original.person_id),[query,setQuery]=useState(''),[rows,setRows]=useState([]),[chosen,setChosen]=useState(null);useEffect(()=>{let active=true;setRows([]);setChosen(null);if(query.length>=9)provider.searchLight(query).then(x=>{if(active)setRows(x)});return()=>{active=false}},[query]);return <main className='p-4 max-w-lg mx-auto'><label>Localizador de registro<input aria-label='Localizador de registro' value={query} onChange={e=>setQuery(e.target.value)}/></label><output aria-label='Quantidade de resultados'>{rows.length}</output>{rows.map(x=><MedicationCatalogQuickOption key={x.referenceId} result={x} selected={chosen===x.referenceId} onSelect={()=>setChosen(x.referenceId)}/>)}<output aria-label='Escolha'>{chosen??'Nenhuma'}</output><button onClick={()=>setPerson('synthetic-person-b')}>Trocar pessoa de teste</button><PharmaLensDocumentStudioCI360 medication={{...original,person_id:person}}/></main>}",
"createRoot(document.getElementById('root')).render(<App/>);"
].join('\n');
(async()=>{let server,browser;try{
 fs.writeFileSync(path.join(dir,'fixture.ts'),fixture);fs.writeFileSync(path.join(dir,'entry.tsx'),entry);
 await esbuild.build({entryPoints:[path.join(dir,'entry.tsx')],bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(dir,'ui.js'),nodePaths:[path.join(root,'node_modules')],define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'only-synthetic-transport',setup(build){build.onResolve({filter:/^@\//},a=>a.path==='@/lib/supabase/client'?{path:path.join(dir,'fixture.ts')}:build.resolve(path.join(root,a.path.slice(2)),{resolveDir:root,kind:a.kind}));}}]});
 require('node:child_process').execFileSync(path.join(root,'node_modules/.bin/tailwindcss'),['-i','app/globals.css','-o',path.join(dir,'ui.css'),'--minify'],{cwd:root,stdio:'ignore'});
 fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/ui.css"></head><body><div id="root"></div><script src="/ui.js"></script></body></html>');
 server=http.createServer((request,response)=>{const pathname=new URL(request.url,'http://127.0.0.1').pathname,file=pathname==='/'?'index.html':pathname.slice(1);if(!['index.html','ui.js','ui.css'].includes(file)){response.writeHead(404).end();return;}response.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html');response.end(fs.readFileSync(path.join(dir,file)));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
 const chromium=(await import(pathToFileURL(req.resolve('@sparticuz/chromium')).href)).default;
 browser=await pw.launch({...(process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{executablePath:await chromium.executablePath(),args:chromium.args}),headless:true});
 const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const errors=[],externalRequests=[];
 p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{if(r.request().url().startsWith(origin))return r.continue();externalRequests.push(r.request().url().split('/')[0]);return r.abort();});
 await p.goto(origin);const locator=p.getByRole('textbox',{name:'Localizador de registro'});await locator.fill('1.2345.6789');
 const option=p.getByRole('button',{name:'Usar referência Produto sintético de teste'});
 await option.waitFor();assert.equal(await option.getAttribute('aria-pressed'),'false');assert.equal(await p.getByLabel('Escolha',{exact:true}).textContent(),'Nenhuma');
 await option.click();assert.equal(await option.getAttribute('aria-pressed'),'true');assert.equal(await p.getByLabel('Escolha',{exact:true}).textContent(),'synthetic-product');
 console.log('PASS real quick option, exact provider lookup, explicit selection only');
 await locator.fill('1234567890001');await p.waitForFunction(()=>document.querySelector('[aria-label="Quantidade de resultados"]')?.textContent==='0');assert.equal(await option.count(),0);assert.equal(await p.evaluate(()=>window.qa.reads()),1);
 console.log('PASS presentation/GTIN not truncated into product locator');
 const text=p.locator('#pl-ci360-text');await text.fill('Medicamento: Produto sintético\nRegistro MS: 123456789');
 await p.getByRole('button',{name:'Extrair campos para conferência'}).click();
 const reg=p.getByLabel('Número de registro',{exact:true});await reg.waitFor();assert.equal(await reg.inputValue(),'123456789');
 const review=p.getByRole('button',{name:'Marcar que conferi os campos visualmente'});assert.equal(await review.getAttribute('aria-pressed'),'false');await review.click();
 await p.getByRole('note').waitFor();assert.match(await p.getByRole('note').textContent(),/não é verificação da Anvisa/);
 await reg.fill('123456788');await review.waitFor();assert.equal(await review.getAttribute('aria-pressed'),'false');
 assert.equal(await p.getByText('Conferência por origem',{exact:true}).count(),1);assert.equal(await p.evaluate(()=>window.qa.unchanged()),true);
 console.log('PASS real documentary studio, real parser, evidence review and human confirmation reset');
 await p.getByRole('button',{name:'Trocar pessoa de teste'}).click();await p.waitForFunction(()=>document.querySelector('#pl-ci360-text')?.value==='');assert.equal(await reg.count(),0);
 assert.equal(await p.evaluate(()=>window.qa.unchanged()),true);assert.deepEqual(externalRequests,[]);assert.deepEqual(errors,[]);
 console.log('PASS person scope clears candidate; zero external requests; declared medication/stock unchanged');
 fs.writeFileSync(path.join(evidence,'consumer-result.json'),JSON.stringify({ok:true,checks:4,scope:'actual provider and real components in Chromium; synthetic transport; not full form E2E',externalRequests:0,clinicalWrites:0},null,2)+'\n');
 await p.screenshot({path:path.join(evidence,'synthetic-studio.png'),fullPage:true});
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
