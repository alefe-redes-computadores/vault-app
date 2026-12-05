'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {createClient}=require('@supabase/supabase-js');
const tmp=process.env.RUNNER_TEMP, root=path.resolve(__dirname,'../../out');
const {chromium}=require(path.join(tmp,'auth360-browser/node_modules/playwright-core'));
const status=JSON.parse(fs.readFileSync(path.join(tmp,'auth360-local-status.json'),'utf8'));
const api=status.API_URL,key=status.PUBLISHABLE_KEY||status.ANON_KEY,mail=status.MAILPIT_URL||status.INBUCKET_URL||'http://127.0.0.1:54324';
function local(raw,port){const u=new URL(raw);return u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&u.port===String(port)}
assert.ok(local(api,54321)&&local(mail,54324),'Only isolated local services');
const origin='http://127.0.0.1:3000',pause=ms=>new Promise(r=>setTimeout(r,ms));
const make=()=>createClient(api,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const pass=s=>console.log('PWA_PASS '+s);
const password=()=> 'V@ult-Pwa-'+randomUUID();
const A={email:'pwa-a-'+randomUUID()+'@example.com',password:password()};
const B={email:'pwa-b-'+randomUUID()+'@example.com',password:password()};
async function signup(f){const {data,error}=await make().auth.signUp(f);assert.ok(!error&&data.user&&data.session,'Synthetic signup');f.id=data.user.id;}
async function mailLink(email){
 for(let i=0;i<80;i++){
  const {messages=[]}=await (await fetch(mail+'/api/v1/messages')).json();
  const msg=messages.find(x=>x.To?.some(t=>t.Address===email)&&/reset|recover|password/i.test(x.Subject));
  if(msg){
   const data=await (await fetch(mail+'/api/v1/message/'+encodeURIComponent(msg.ID))).json();
   const links=[...(data.HTML||'').matchAll(/href=["']([^"']+)["']/gi)].map(m=>m[1].replace(/&amp;/g,'&').replace(/&#38;/g,'&'));
   const link=links.find(raw=>{try{const u=new URL(raw);return local(raw,54321)&&u.pathname==='/auth/v1/verify'&&u.searchParams.get('type')==='recovery'}catch{return false}});
   assert.ok(link,'Actual SMTP recovery link not found');return link;
  }
  await pause(250);
 }
 throw Error('SMTP message missing');
}
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.txt':'text/plain','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.jpg':'image/jpeg'};
const server=http.createServer((req,res)=>{
 try{
  const u=new URL(req.url,origin);const p=decodeURIComponent(u.pathname);
  const base=path.resolve(root,'.'+p);
  if(base!==root&&!base.startsWith(root+path.sep)){res.statusCode=403;return res.end()}
  const options=p==='/'?[path.join(root,'index.html')]:[base,base+'.html',path.join(base,'index.html')];
  const file=options.find(x=>fs.existsSync(x)&&fs.statSync(x).isFile());
  if(!file){res.statusCode=404;return res.end('Not found')}
  if(p.startsWith('/auth/callback')||p==='/sw.js'){res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer')}
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
  fs.createReadStream(file).pipe(res);
 }catch{res.statusCode=400;res.end('Bad request')}
});
async function owner(page){
 return page.evaluate(()=>{for(const k of Object.keys(localStorage)){if(!/^sb-.*-auth-token$/.test(k))continue;try{const p=JSON.parse(localStorage.getItem(k));if(p?.user?.id)return p.user.id}catch{}}return null});
}
async function run(){
 await signup(A);await signup(B);
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(3000,'127.0.0.1',resolve)});
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'allow'});
  const page=await context.newPage();
  page.setDefaultTimeout(30000);
  await page.goto(origin+'/login');
  await page.getByRole('button',{name:'Esqueci minha senha',exact:true}).waitFor();
  // Seed real product IndexedDB with two independent owners and a future-backoff queue item.
  // No fixture touches a hosted project; the local Auth stack has no clinical schema.
  await page.waitForFunction(()=>!!window.db?.persons&&!!window.db?.syncQueue);
  const pid=randomUUID(),foreignPid=randomUUID(),qid=randomUUID(),now=new Date().toISOString(),nextRetry=new Date(Date.now()+86400000).toISOString();
  const person={id:pid,user_id:B.id,name:'Synthetic B',color:'#38BDF8',created_at:now,updated_at:now,synced:false};
  const foreign={...person,id:foreignPid,user_id:A.id,name:'Synthetic A'};
  const queue={id:qid,chave:'persons:'+pid,table:'persons',operation:'add',payload:person,created_at:now,updated_at:now,retry_count:1,failed:false,next_retry_at:nextRetry};
  await page.evaluate(async({person,foreign,queue})=>{await window.db.persons.bulkPut([person,foreign]);await window.db.syncQueue.put(queue)},{person,foreign,queue});
  await page.getByRole('button',{name:'Esqueci minha senha',exact:true}).click();
  await page.getByLabel('E-mail',{exact:true}).fill(A.email);
  await page.getByRole('button',{name:'Enviar link',exact:true}).click();
  await page.getByText(/Se houver uma conta elegível/).waitFor();
  const link=await mailLink(A.email);pass('Real login UI requested SMTP recovery');
  await page.goto(link);
  await page.getByRole('heading',{name:'Redefinir senha'}).waitFor();
  assert.ok(!new URL(page.url()).searchParams.has('code'),'Credential remains in browser URL');
  const newA=password();
  await page.getByLabel('Nova senha',{exact:true}).fill(newA);
  await page.getByLabel('Confirmar nova senha',{exact:true}).fill('Mismatch');
  assert.equal(await page.getByRole('button',{name:'Redefinir senha',exact:true}).isDisabled(),true);
  await page.getByRole('button',{name:'Mostrar nova senha',exact:true}).click();
  assert.equal(await page.getByLabel('Nova senha',{exact:true}).getAttribute('type'),'text');
  await page.getByRole('button',{name:'Ocultar nova senha',exact:true}).click();
  assert.equal(await page.getByLabel('Nova senha',{exact:true}).getAttribute('type'),'password');
  await page.getByLabel('Confirmar nova senha',{exact:true}).fill(newA);
  await page.getByRole('button',{name:'Redefinir senha',exact:true}).click();
  await page.getByRole('heading',{name:'Senha atualizada'}).waitFor();
  assert.equal(await owner(page),null,'Recovery session contaminated primary local session');
  const state=await page.evaluate(async({pid,foreignPid,qid})=>({a:await window.db.persons.get(foreignPid),b:await window.db.persons.get(pid),q:await window.db.syncQueue.get(qid)}),{pid,foreignPid,qid});
  assert.deepEqual(state,{a:foreign,b:person,q:queue});
  pass('Reset form validation, visibility, owner isolation, exact local person and queue persistence');
  assert.ok((await make().auth.signInWithPassword({email:A.email,password:A.password})).error);
  const newSession=await make().auth.signInWithPassword({email:A.email,password:newA});
  assert.equal(newSession.data.user?.id,A.id);
  await page.getByRole('button',{name:'Voltar ao login',exact:true}).click();
  await page.getByRole('button',{name:'Esqueci minha senha',exact:true}).waitFor();
  await page.goto(link);
  await page.getByRole('heading',{name:'Link não validado'}).waitFor();
  pass('Reused link rejected by real callback UI');
  await page.getByRole('button',{name:'Voltar e solicitar novo link',exact:true}).click();
  await page.getByRole('button',{name:'Esqueci minha senha',exact:true}).waitFor();
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  const cacheSafe=await page.evaluate(async()=>{
   for(const name of await caches.keys()){const c=await caches.open(name);for(const r of await c.keys()){const u=new URL(r.url);if(u.pathname.startsWith('/auth/callback')||u.searchParams.has('code')||u.searchParams.has('access_token'))return false;}}
   return true;
  });
  assert.equal(cacheSafe,true,'Sensitive callback cached');
  pass('Service Worker active and no callback credential in Cache Storage');
  await page.reload();await page.getByRole('button',{name:'Esqueci minha senha',exact:true}).waitFor();
  const restored=await page.evaluate(async({pid,foreignPid,qid})=>({a:await window.db.persons.get(foreignPid),b:await window.db.persons.get(pid),q:await window.db.syncQueue.get(qid)}),{pid,foreignPid,qid});
  assert.deepEqual(restored,{a:foreign,b:person,q:queue});pass('Reload preserves exact local rows and pending queue');
  console.log('AUTH360_PWA_REAL_PASS');
 }finally{await browser.close();await new Promise(r=>server.close(r))}
}
run().catch(e=>{console.error('AUTH360_PWA_FAIL',e?.name||'Error',String(e?.message||'').replace(/https?:[^\s]+/g,'[url omitted]'));process.exitCode=1});
