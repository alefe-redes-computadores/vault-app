'use strict';
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {createClient}=require('@supabase/supabase-js');
const postcss=require('postcss');
const tailwind=require('tailwindcss');
const autoprefixer=require('autoprefixer');
const tmp=process.env.RUNNER_TEMP;
if(!tmp)throw Error('Isolated runner only');
const root=path.resolve(__dirname,'../..');
const tools=path.join(tmp,'auth360-browser/node_modules');
const {chromium}=require(path.join(tools,'playwright-core'));
const esbuild=require(path.join(tools,'esbuild'));
const status=JSON.parse(fs.readFileSync(path.join(tmp,'auth360-local-status.json'),'utf8'));
const api=status.API_URL,key=status.PUBLISHABLE_KEY||status.ANON_KEY,mail=status.MAILPIT_URL||status.INBUCKET_URL||'http://127.0.0.1:54324';
const local=(url,port)=>{const u=new URL(url);return ['127.0.0.1','localhost'].includes(u.hostname)&&u.port===String(port)&&u.protocol==='http:'};
assert.ok(local(api,54321)&&local(mail,54324)&&typeof key==='string','Local-only Auth and SMTP required');
const origin='http://127.0.0.1:3000';
const make=()=>createClient(api,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const evidence=path.join(tmp,'cv01-r03-evidence');
fs.mkdirSync(evidence,{recursive:true});
const checks=[];
function pass(name){checks.push(name);console.log('CV01_PASS '+name);}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function mailLink(email){
 for(let i=0;i<40;i++){
  const response=await fetch(mail+'/api/v1/messages');assert.ok(response.ok,'Mailpit unavailable');
  const item=((await response.json()).messages||[]).find(m=>m.To?.some(t=>t.Address===email)&&/reset|recover|password/i.test(m.Subject||''));
  if(item){
   const msg=await fetch(mail+'/api/v1/message/'+encodeURIComponent(item.ID));assert.ok(msg.ok,'Mailpit message unavailable');
   const html=(await msg.json()).HTML||'';
   const links=[...html.matchAll(/href=["']([^"']+)["']/gi)].map(m=>m[1].replace(/&amp;/g,'&').replace(/&#38;/g,'&'));
   const link=links.find(x=>{try{const u=new URL(x);return local(x,54321)&&u.pathname==='/auth/v1/verify'&&u.searchParams.get('type')==='recovery'}catch{return false}});
   assert.ok(link,'No direct local recovery link');return link;
  }
  await wait(250);
 }
 throw Error('No recovery SMTP evidence');
}
async function screenshot(page,name){await page.screenshot({path:path.join(evidence,name+'.png'),fullPage:true,animations:'disabled'});}
async function visible(locator){await locator.waitFor({state:'visible'});}
async function run(){
 const cssFile=path.join(root,'app/globals.css');
 const css=(await postcss([tailwind(path.join(root,'tailwind.config.ts')),autoprefixer]).process(fs.readFileSync(cssFile,'utf8'),{from:cssFile})).css;
 const image=fs.readFileSync(path.join(root,'public/icon-v2-192x192.png'));
 const bundle=await esbuild.build({absWorkingDir:root,entryPoints:['lab/authentication-360/cv01-entry.tsx'],bundle:true,write:false,platform:'browser',format:'iife',jsx:'automatic',tsconfig:'tsconfig.json',define:{
 'process.env.NEXT_PUBLIC_SUPABASE_URL':JSON.stringify(api),'process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY':JSON.stringify(key),'process.env.NEXT_PUBLIC_VAULT_NATIVE_RUNTIME':JSON.stringify('web'),'process.env.NODE_ENV':JSON.stringify('production')
 },plugins:[{name:'cv01-navigation-fixture',setup(build){
 build.onResolve({filter:/^next\/navigation$/},()=>({path:'fixture-router',namespace:'cv01'}));
 build.onLoad({filter:/.*/,namespace:'cv01'},()=>({contents:'const router={push:(p)=>location.assign(p),replace:(p)=>location.replace(p)}; export const useRouter=()=>router;',loader:'js'}));
 }}]});
 const server=http.createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
 if(req.url==='/entry.js'){res.setHeader('Content-Type','application/javascript');return res.end(bundle.outputFiles[0].contents);}
 if(req.url==='/styles.css'){res.setHeader('Content-Type','text/css');return res.end(css);}
 if(req.url==='/icon-v2-192x192.png'){res.setHeader('Content-Type','image/png');return res.end(image);}
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><html class="dark" lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><link rel="stylesheet" href="/styles.css"></head><body class="min-h-[100dvh] bg-void pb-safe pt-safe"><div id="root"></div><script src="/entry.js"></script></body></html>');
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(3000,'127.0.0.1',resolve)});
 let browser;
 try{
  browser=await chromium.launch({headless:true});
  async function context(width,scale){
   const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
   await ctx.route('**/*',route=>{const url=route.request().url();return local(url,3000)||local(url,54321)?route.continue():route.abort();});
   await ctx.addInitScript(scale=>document.addEventListener('DOMContentLoaded',()=>{document.documentElement.style.fontSize=scale+'%';}),scale);
   return ctx;
  }
  for(const width of [320,360,390,430])for(const scale of [100,125]){
   const ctx=await context(width,scale);
   try{
    const page=await ctx.newPage();await page.goto(origin+'/login');
    const email=page.getByLabel('E-mail',{exact:true}),pw=page.getByLabel('Senha',{exact:true});
    const eye=page.getByRole('button',{name:'Mostrar senha',exact:true});
    await visible(email);await visible(pw);await visible(eye);
    assert.ok(await page.getByRole('img',{name:'Vault',exact:true}).evaluate(el=>el.complete&&el.naturalWidth>0),'Canonical brand must load');
    assert.equal(await page.getByText('Cadastre-se',{exact:true}).count(),0);
    const e=await email.boundingBox(),p=await pw.boundingBox(),b=await eye.boundingBox();
    assert.ok(e&&p&&b&&Math.abs(e.width-p.width)<1&&Math.abs(e.x-p.x)<1,'Input widths and left edges must match');
    assert.ok(b.width>=44&&b.height>=44&&b.x>=p.x&&b.x+b.width<=p.x+p.width+1&&b.y>=p.y-1&&b.y+b.height<=p.y+p.height+1,'Visibility control must fit inside password input');
    await pw.focus();await eye.click();
    assert.equal(await pw.getAttribute('type'),'text');assert.ok(await pw.evaluate(el=>document.activeElement===el),'Password focus lost on eye toggle');
    await page.getByRole('button',{name:'Ocultar senha',exact:true}).click();
    assert.equal(await pw.getAttribute('type'),'password');
    await email.fill('invalid');await page.getByRole('button',{name:'Entrar',exact:true}).click();
    await visible(page.getByText('Informe um e-mail válido.',{exact:true}));
    const geometry=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
    assert.ok(geometry.scroll<=geometry.width+1,'Horizontal overflow');
    await screenshot(page,'login-'+width+'-'+scale);
    await page.getByRole('button',{name:'Esqueci minha senha',exact:true}).click();
    await visible(page.getByRole('heading',{name:'Recuperar senha',exact:true}));
    await email.fill('qa-auth@useonevault.com.br.');
    let recoveryRequests=0;
    const observe=request=>{if(new URL(request.url()).pathname==='/auth/v1/recover')recoveryRequests++;};
    page.on('request',observe);
    await page.getByRole('button',{name:'Enviar link de recuperação',exact:true}).click();
    await visible(page.getByText('Informe um e-mail válido.',{exact:true}));
    assert.equal(recoveryRequests,0,'Malformed email must not call Auth');
    assert.equal(await email.inputValue(),'qa-auth@useonevault.com.br.');
    assert.ok(await email.evaluate(el=>document.activeElement===el),'Invalid email should regain focus');
    page.off('request',observe);
    await email.fill('fixture@example.com');
    await ctx.setOffline(true);
    await page.getByRole('button',{name:'Enviar link de recuperação',exact:true}).click();
    await visible(page.getByText('Você está sem conexão. Conecte-se à internet e tente novamente.',{exact:true}));
    await ctx.setOffline(false);
    await screenshot(page,'recovery-'+width+'-'+scale);
    pass('Login/recovery geometry '+width+'px '+scale+'%');
   }finally{await ctx.close();}
  }
  const fixture={email:'vault-cv01-'+randomUUID()+'@example.com',password:'V@ult-Old-'+randomUUID()};
  const created=await make().auth.signUp(fixture);assert.ok(created.data.user&&created.data.session&&!created.error,'Synthetic signup failed');
  const next='V@ult-New-'+randomUUID(),ctx=await context(390,100);
  try{
   const page=await ctx.newPage();await page.goto(origin+'/login');
   await page.getByRole('button',{name:'Esqueci minha senha',exact:true}).click();
   await page.getByLabel('E-mail',{exact:true}).fill(fixture.email);
   await page.getByRole('button',{name:'Enviar link de recuperação',exact:true}).click();
   await visible(page.getByText('Se houver uma conta associada a este e-mail, você receberá instruções para redefinir sua senha.',{exact:true}));
   assert.equal(await page.getByRole('button',{name:'Enviar link de recuperação',exact:true}).count(),0);
   await screenshot(page,'recovery-accepted');
   const link=await mailLink(fixture.email);
   try{await page.goto(link);}catch{throw Error('Recovery navigation failed');}
   await visible(page.getByRole('heading',{name:'Link validado',exact:true}));
   await screenshot(page,'callback-valid');
   await page.getByRole('button',{name:'Definir nova senha',exact:true}).click();
   await page.getByLabel('Nova senha',{exact:true}).fill(next);
   await page.getByLabel('Confirmar nova senha',{exact:true}).fill('wrong');
   await visible(page.getByText('As senhas ainda não coincidem.',{exact:true}));
   assert.ok(await page.getByRole('button',{name:'Redefinir senha',exact:true}).isDisabled());
   // Never capture a synthetic secret while visible.
   await screenshot(page,'password-mismatch');
   await page.getByLabel('Confirmar nova senha',{exact:true}).fill(next);
   await page.getByRole('button',{name:'Redefinir senha',exact:true}).click();
   await visible(page.getByRole('heading',{name:'Senha redefinida',exact:true}));
   await screenshot(page,'password-confirmed');
   assert.ok((await make().auth.signInWithPassword(fixture)).error,'Old password must fail');
   await page.getByRole('button',{name:'Voltar ao login',exact:true}).click();
   await page.getByLabel('E-mail',{exact:true}).fill(fixture.email);
   await page.getByLabel('Senha',{exact:true}).fill(next);
   await page.getByRole('button',{name:'Entrar',exact:true}).click();
   await visible(page.getByRole('heading',{name:'Segurança da conta',exact:true}));
   assert.equal(await page.evaluate(()=>window.vaultCv01.sessionOwner()),created.data.user.id);
   await page.getByRole('button',{name:'Sessões',exact:true}).click();
   await visible(page.getByText('A listagem de outros dispositivos não está disponível.',{exact:false}));
   const launch=page.getByRole('button',{name:'Encerrar outras sessões',exact:true});
   await launch.click();
   const dialog=page.getByRole('dialog',{name:'Encerrar outras sessões?'});
   await visible(dialog);
   await screenshot(page,'sessions-confirmation');
   await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
   await dialog.waitFor({state:'detached'});
   assert.equal(await page.evaluate(()=>window.vaultCv01.sessionOwner()),created.data.user.id);
   await launch.click();await dialog.getByRole('button',{name:'Encerrar outras sessões',exact:true}).click();
   await visible(page.getByText('Encerramento das outras sessões confirmado pelo serviço de autenticação.',{exact:true}));
   assert.equal(await page.evaluate(()=>window.vaultCv01.sessionOwner()),created.data.user.id);
   await screenshot(page,'sessions-result');
   pass('Real local Mailpit UI recovery, old/new password, explicit sessions confirm/cancel and owner preservation');
  }finally{await ctx.close();}
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
 fs.writeFileSync(path.join(evidence,'result.json'),JSON.stringify({classification:'real product components + local Supabase/Mailpit + Chromium; Next routing fixture; not physical Android or production SMTP',checks},null,2));
 console.log('CV01_R03_DIRECTED_PASS='+checks.length);
}
run().catch(()=>{console.error('CV01-R03 gate failed; no credentials or callback URLs emitted. Inspect synthetic visual artifacts.');process.exitCode=1;});
