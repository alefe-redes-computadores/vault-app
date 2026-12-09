#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),cp=require('node:child_process'),assert=require('node:assert/strict'),{createRequire}=require('node:module'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'vault-profile-qa-')),req=createRequire(path.join(process.env.VAULT_BROWSER_MODULES,'package.json')),esbuild=req('esbuild'),{chromium:pw}=req('playwright-core');
const fixture=[
"import React from 'react';",
"window.qa={pending:0,fail:false,delay:0,calls:0,navigations:[],toasts:[],logouts:0};",
"export const useRouter=()=>({push:p=>window.qa.navigations.push(p),replace:p=>window.qa.navigations.push(p)});",
"export const useAuth=()=>({user:{id:'qa-owner',email:'qa@example.invalid'},logout:async()=>{window.qa.logouts++;}});",
"export const useHapticFeedback=()=>({trigger:()=>{}});",
"export const useToast=()=>({showToast:(...a)=>window.qa.toasts.push(a)});",
"export const useBiometricPreference=()=>({isEnabled:false,toggle:()=>{}});",
"export const useBiometric=()=>({isAvailable:false,isLoading:false});",
"export const isVaultNative=()=>false;",
"export const AccountSecurityPanel=()=>null;",
"export const PageTransition=({children})=><>{children}</>;",
"export const db={syncQueue:{count:async()=>{window.qa.calls++;if(window.qa.delay)await new Promise(r=>setTimeout(r,window.qa.delay));if(window.qa.fail)throw Error('QA queue unavailable');return window.qa.pending;}}};",
].join('\n');
const entry="import React from 'react';import {createRoot} from 'react-dom/client';import ProfilePage from '@/app/perfil/page';createRoot(document.getElementById('root')).render(<ProfilePage/>);";
(async()=>{let server,browser;try{
fs.writeFileSync(path.join(dir,'fixture.tsx'),fixture);fs.writeFileSync(path.join(dir,'entry.tsx'),entry);
const mocks=new Set(['next/navigation','@/hooks/useAuth','@/lib/haptics','@/lib/db','@/components/PageTransition','@/components/ToastProvider','@/hooks/useBiometricPreference','@/hooks/useBiometric','@/lib/native-runtime','@/components/auth/AccountSecurityPanel']);
const baseline=cp.execFileSync('git',['show','f7ca01bfc6bb360c1c7c5c483b9c93e6a8b9b0c9:app/perfil/page.tsx'],{encoding:'utf8'}),target=path.join(root,'app/perfil/page.tsx');
for(const side of ['baseline','candidate'])await esbuild.build({entryPoints:[path.join(dir,'entry.tsx')],bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(dir,side+'.js'),nodePaths:[path.join(root,'node_modules')],define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'qa',setup(build){build.onResolve({filter:/^(?:@\/|next\/)/},a=>{if(mocks.has(a.path))return {path:path.join(dir,'fixture.tsx')};return a.path.startsWith('@/')?build.resolve(path.join(root,a.path.slice(2)),{resolveDir:root,kind:a.kind}):undefined;});if(side==='baseline')build.onLoad({filter:/\/app\/perfil\/page\.tsx$/},a=>a.path===target?{contents:baseline,loader:'tsx',resolveDir:path.dirname(target)}:undefined);}}]});
cp.execFileSync(path.join(root,'node_modules/.bin/tailwindcss'),['-i','app/globals.css','-o',path.join(dir,'ui.css'),'--minify'],{cwd:root,stdio:'inherit'});
server=http.createServer((r,s)=>{const route=(r.url||'').split('?')[0];if(route==='/baseline'||route==='/candidate'){s.setHeader('Content-Type','text/html');return s.end('<!doctype html><html class="dark"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/ui.css"></head><body><div id="root"></div><script src="'+route+'.js"></script></body></html>');}const f=route.slice(1);if(!['baseline.js','candidate.js','ui.css'].includes(f)){s.writeHead(404);return s.end();}s.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':'text/css');fs.createReadStream(path.join(dir,f)).pipe(s);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,chromium=(await import(pathToFileURL(req.resolve('@sparticuz/chromium')).href)).default;
browser=await pw.launch({headless:true,executablePath:await chromium.executablePath(),args:chromium.args});
const errors=[],results=[];const open=async(side)=>{const p=await browser.newPage({viewport:{width:390,height:844}});p.on('pageerror',e=>errors.push(String(e)));await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());await p.goto(origin+'/'+side);return p;};
let p=await open('baseline');await p.getByRole('button',{name:/Limpar dados locais/}).click();assert.equal((await p.evaluate(()=>window.qa)).navigations.length,0);await p.getByRole('alertdialog').getByRole('button',{name:'Ir para Mais'}).click();await p.waitForFunction(()=>window.qa.navigations.includes('/mais'));results.push({side:'baseline',actions:2,calls:1});await p.close();
p=await open('candidate');await p.evaluate(()=>{window.qa.delay=100});await p.getByRole('button',{name:/Gerenciar dados locais/}).evaluate(e=>{e.click();e.click()});await p.waitForFunction(()=>window.qa.navigations.includes('/mais'));let q=await p.evaluate(()=>window.qa);assert.deepEqual(q.navigations,['/mais']);assert.equal(q.calls,1);assert.equal(q.toasts.length,0);assert.equal(await p.getByRole('alertdialog').count(),0);results.push({side:'candidate',actions:1,calls:1,navigation:true});await p.close();
for(const scenario of ['pending','error']){p=await open('candidate');await p.evaluate(s=>{if(s==='pending')window.qa.pending=2;else window.qa.fail=true},scenario);await p.getByRole('button',{name:/Gerenciar dados locais/}).click();await p.waitForFunction(()=>window.qa.toasts.length>0);q=await p.evaluate(()=>window.qa);assert.equal(q.navigations.length,0);assert.equal(q.calls,1);assert.equal(q.toasts[0][1],'error');results.push({scenario,blocked:true});await p.close();}
p=await open('candidate');await p.getByRole('button',{name:'Sair da conta',exact:true}).click();await p.getByRole('alertdialog').waitFor();assert.equal((await p.evaluate(()=>window.qa)).logouts,0);await p.getByRole('alertdialog').getByRole('button',{name:'Cancelar'}).click();assert.equal((await p.evaluate(()=>window.qa)).logouts,0);results.push({logoutConfirmationPreserved:true});await p.close();
assert.deepEqual(errors,[]);fs.writeFileSync(path.join(process.env.VAULT_AUDIT_EVIDENCE,'profile-navigation.json'),JSON.stringify({results,method:'Exact baseline component vs candidate; only navigation and queue read ports mocked, no destructive writer available. Mais and its security gates unchanged.'},null,2));console.log('PROFILE_NAVIGATION_2_TO_1_QUEUE_GUARD_PASS',JSON.stringify(results));
}finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
