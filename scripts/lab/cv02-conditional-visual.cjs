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
import React from 'react';
export default function Link({href,children,...rest}){return React.createElement('a',{href,...rest},children);}
export const isNotificationPreferenceEnabled=()=>true;
`;
const entry=`
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MedicationPackageConversionSS7} from '@/components/saude/MedicationPackageConversionSS7';
import {ClinicalEntitySearch360} from '@/components/saude/ClinicalEntitySearch360';
import {NotificationLabM123} from '@/components/notifications/NotificationLabM123';
const base={id:'synthetic-med',nome:'Medicamento sintético',dosagem:'Apresentação de teste'};
const items=[...Array.from({length:31},(_,i)=>({id:'p'+i,nome:'Cadastro sintético '+String(i).padStart(2,'0')})),{id:'a',nome:'Profissional Homônimo'},{id:'b',nome:'Profissional Homônimo'}];
const rule={id:'private',user_id:'u1',person_id:'p1',title:'Check-in sintético de humor',body:'Fixture privada não exibida na prévia',target_type:'health_record:humor',target_route:'/saude/registros',time:'21:00',frequency:'daily',weekdays:[],status:'active',created_at:'2026-12-01T00:00:00Z',updated_at:'2026-12-01T00:00:00Z',synced:true};
function App(){const [surface,setSurface]=useState('supply'),[unit,setUnit]=useState('gotas'),[selected,setSelected]=useState(''),[permission,setPermission]=useState('granted');
 window.qa={...(window.qa||{evidence:[]}),surface:setSurface,unit:setUnit,selected,permission:setPermission};
 return <main className="min-h-screen bg-void p-4 text-ink-primary">{surface==='supply'?<section className="rounded-2xl border border-surface-border bg-surface p-4"><h1 className="text-xl font-semibold">Recebimento</h1><p className="text-sm text-ink-muted">Recorte do assistente existente · dados sintéticos</p><MedicationPackageConversionSS7 key={unit} medication={{...base,estoque_unidade_medida:unit}} suggestedVolume={null} onApply={e=>window.qa.evidence.push(e)} onInvalidate={()=>{}}/></section>:surface==='search'?<><h1 className="mb-4 text-xl font-semibold">Selecionar profissional</h1><ClinicalEntitySearch360 kind="professional" label="Profissional" items={items} selectedId={selected} onSelect={setSelected} returnTo="/saude/exames/pedidos?id=fixture#care"/></>:<><h1 className="text-xl font-semibold">Notificações · prévia</h1><NotificationLabM123 userId="u1" personId="p1" permission={permission} reminders={[rule,{...rule,id:'normal',target_type:'health_record:pressao',title:'Lembrete sintético comum',body:'Corpo sintético comum'},{...rule,id:'foreign',person_id:'p2',title:'REGISTRO EXTERNO NÃO DEVE APARECER'}]}/></>}</main>;
}
createRoot(document.getElementById('root')).render(<App/>);
`;
(async()=>{let server,browser;try{
 fs.writeFileSync(path.join(dir,'fixture.ts'),fixture);fs.writeFileSync(path.join(dir,'entry.tsx'),entry);
 const mocks=new Set(['next/link','@/lib/notifications']);
 await esbuild.build({entryPoints:[path.join(dir,'entry.tsx')],bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(dir,'ui.js'),nodePaths:[path.join(root,'node_modules')],define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'isolated',setup(b){b.onResolve({filter:/^(?:@\/|next\/link$)/},a=>mocks.has(a.path)?{path:path.join(dir,'fixture.ts')}:b.resolve(path.join(root,a.path.slice(2)),{resolveDir:root,kind:a.kind}));}}]});
 require('node:child_process').execFileSync(path.join(root,'node_modules/.bin/tailwindcss'),['-i','app/globals.css','-o',path.join(dir,'ui.css'),'--minify'],{cwd:root,stdio:'ignore'});
 fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/ui.css"><body><div id="root"></div><script src="/ui.js"></script></body></html>');
 server=http.createServer((r,s)=>{const f=new URL(r.url,'http://localhost').pathname.slice(1)||'index.html';if(!['index.html','ui.js','ui.css'].includes(f))return s.writeHead(404).end();s.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':'text/html');s.end(fs.readFileSync(path.join(dir,f)))});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
 const chromium=(await import(pathToFileURL(req.resolve('@sparticuz/chromium')).href)).default;browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});const errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());



 const snap=async name=>{await page.waitForTimeout(250);await page.screenshot({path:path.join(evidence,name+'.png'),fullPage:true});};
 await page.goto(origin);
 const fill=async()=>{await page.getByText('Informar recebimento por frascos',{exact:true}).click();await page.getByLabel('Frascos recebidos',{exact:true}).fill('1');await page.getByLabel('Volume por frasco (mL)',{exact:true}).fill('20');};
 if(process.env.CV02_NOTIFICATION_ONLY!=='1'){
 await fill();const apply=page.getByRole('button',{name:'Aplicar total conferido',exact:true});assert(await apply.isDisabled());await page.getByText(/Conversão pendente/).waitFor();await snap('p15-ss7-drops-pending');
 await page.getByLabel('Gotas por mL conforme embalagem ou bula',{exact:true}).fill('25');assert(await apply.isEnabled());await apply.click();const first=await page.evaluate(()=>window.qa.evidence[0]);assert.equal(first.totalUnits,500);await snap('p15-ss7-drops-explicit-factor');
 await page.evaluate(()=>window.qa.unit('mL'));await fill();assert(await apply.isEnabled());await page.getByText(/Volume total recebido/).waitFor();await snap('p16-ss7-volume-confirmed');await apply.click();assert.equal(await page.evaluate(()=>window.qa.evidence.at(-1).totalUnits),20);console.log('CV02_SS7_VISUAL_PASS component only; no acquisition or stock writer');
 await page.evaluate(()=>window.qa.surface('search'));await page.getByRole('button',{name:/Não informado/}).click();await page.getByRole('button',{name:/Mostrar mais/}).waitFor();await page.getByPlaceholder('Pesquisar profissionais').fill('Homônimo');const names=page.getByRole('button',{name:'Profissional Homônimo',exact:true});assert.equal(await names.count(),2);await snap('p22-relational-homonyms');await names.nth(1).click();assert.equal(await page.evaluate(()=>window.qa.selected),'b');const href=await page.getByRole('link',{name:'Abrir Profissional Homônimo'}).getAttribute('href');const target=new URL(href,origin);assert.equal(target.searchParams.get('id'),'b');assert.equal(target.searchParams.get('return_to'),'/saude/exames/pedidos?id=fixture#care');await snap('p22-relational-selected');await page.getByRole('button',{name:'Profissional Homônimo',exact:true}).click();await page.getByRole('button',{name:'Não informar',exact:true}).click();assert.equal(await page.evaluate(()=>window.qa.selected),'');console.log('CV02_RELATION_VISUAL_PASS full search, homonyms selected by ID, cancel selection and return target');
 }
 await page.evaluate(()=>window.qa.surface('notification'));await page.getByLabel('Laboratório de notificações e privacidade',{exact:true}).locator(':scope > summary').click();const preview=page.getByLabel('Prévia sem disparo');await preview.waitFor();const privateText=await preview.innerText();assert(privateText.includes('Lembrete do Vault')&&!privateText.includes('Fixture privada não exibida'));assert(!((await page.locator('main').innerText()).includes('REGISTRO EXTERNO')));await snap('p22-notification-private-preview');
 await page.getByRole('button',{name:/Lembrete sintético comum/}).click();assert((await preview.innerText()).includes('Corpo sintético comum'));await snap('p22-notification-normal-preview');
 await page.evaluate(()=>window.qa.permission('denied'));await page.getByText(/Permissão do aparelho não confirmada/).waitFor();await snap('p22-notification-permission');assert.deepEqual(errors,[]);console.log('CV02_NOTIFICATION_VISUAL_PASS synthetic configuration preview; no native scheduling or lock-screen proof');
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
