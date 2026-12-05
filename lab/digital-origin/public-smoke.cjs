'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {chromium}=require(path.join(process.env.RUNNER_TEMP,'domain-browser/node_modules/playwright-core'));
const origins=['https://my.useonevault.com.br','https://vault-app-ebon.vercel.app'];
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const source=process.env.B2382_SOURCE;
const expectedSW=sha(fs.readFileSync(path.join(source,'public/sw.js')));
const expectedManifest=JSON.parse(fs.readFileSync(path.join(source,'public/manifest.json'),'utf8'));
async function get(origin,p){const u=new URL(p,origin);u.searchParams.set('domain-smoke',crypto.randomUUID());const r=await fetch(u,{redirect:'follow',headers:{'cache-control':'no-cache'},signal:AbortSignal.timeout(20000)});assert.ok(r.ok,'HTTP '+r.status+' '+p);assert.equal(new URL(r.url).origin,origin,'Unexpected cross-origin redirect');return r;}
async function run(){
 const browser=await chromium.launch({headless:true});
 try{for(const origin of origins){
  const m=await get(origin,'/manifest.json'),manifest=await m.json();assert.deepEqual(manifest,expectedManifest);
  const sw=await get(origin,'/sw.js');assert.equal(sha(Buffer.from(await sw.arrayBuffer())),expectedSW,'SW differs from certified B2382 source');assert.match(sw.headers.get('cache-control')||'',/no-cache|no-store|max-age=0/i);
  const callback=await get(origin,'/auth/callback');assert.match(callback.headers.get('cache-control')||'',/no-store/i);
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'allow'});
  const page=await context.newPage();page.setDefaultTimeout(35000);
  await page.goto(origin+'/login',{waitUntil:'domcontentloaded'});
  await page.getByText('Sua saúde. Sua história. Sua vida.',{exact:true}).waitFor();
  assert.equal(await page.getByText('Seus documentos, sempre à mão',{exact:true}).count(),0);
  await page.getByRole('heading',{name:'Bem-vindo de volta'}).waitFor();
  await page.getByLabel('E-mail',{exact:true}).waitFor();await page.getByLabel('Senha',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Selecionar modo Criar conta'}).click();
  await page.getByRole('heading',{name:'Crie seu Vault'}).waitFor();
  await page.getByRole('button',{name:'Selecionar modo Entrar'}).click();
  await page.getByRole('heading',{name:'Bem-vindo de volta'}).waitFor();
  const scope=await page.evaluate(async()=>{const r=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('SW timeout')),20000))]);return r.scope});
  assert.equal(scope,origin+'/');
  await page.reload({waitUntil:'domcontentloaded'});await page.getByText('Sua saúde. Sua história. Sua vida.',{exact:true}).waitFor();
  const assets=await page.evaluate(()=>Array.from(document.querySelectorAll('script[src],link[rel=stylesheet][href]')).map(x=>x.src||x.href).filter(x=>new URL(x).pathname.startsWith('/_next/static/')));
  assert.ok(assets.length>0);for(const asset of assets.slice(0,8)){const u=new URL(asset);assert.equal(u.origin,origin);await get(origin,u.pathname)}
  console.log('PUBLIC_DOMAIN_PASS '+origin+' UX07 login/signup UI; source-equal SW/manifest; HTTPS; reload; same-origin assets; callback no-store');
  await context.close();
 }}finally{await browser.close()}
 console.log('DOMAIN_PUBLIC_B2382_SMOKE_PASS');
}
run().catch(e=>{console.error('DOMAIN_PUBLIC_SMOKE_FAIL '+String(e.message).replace(/https?:[^\s]+/g,'[url]'));process.exitCode=1});
