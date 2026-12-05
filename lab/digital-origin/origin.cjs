'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {createClient}=require('@supabase/supabase-js');
const tmp=process.env.RUNNER_TEMP,root=path.resolve(__dirname,'../../out');
const {chromium}=require(path.join(tmp,'auth360-browser/node_modules/playwright-core'));
const status=JSON.parse(fs.readFileSync(path.join(tmp,'auth360-local-status.json'),'utf8'));
const api=new URL(status.API_URL),key=status.PUBLISHABLE_KEY||status.ANON_KEY;
assert.ok(api.protocol==='http:'&&['127.0.0.1','localhost'].includes(api.hostname)&&api.port==='54321','Only isolated Auth');
const origins=['http://127.0.0.1:3000','http://127.0.0.1:3001'];
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.txt':'text/plain','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.jpg':'image/jpeg'};
function serve(port){return new Promise((resolve,reject)=>{const server=http.createServer((req,res)=>{try{
 const p=decodeURIComponent(new URL(req.url,origins[0]).pathname),base=path.resolve(root,'.'+p);
 if(base!==root&&!base.startsWith(root+path.sep)){res.statusCode=403;return res.end()}
 const options=p==='/'?[path.join(root,'index.html')]:[base,base+'.html',path.join(base,'index.html')],file=options.find(x=>fs.existsSync(x)&&fs.statSync(x).isFile());
 if(!file){res.statusCode=404;return res.end('Not found')}
 if(p.startsWith('/auth/callback')||p==='/sw.js'){res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer')}
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)
 }catch{res.statusCode=400;res.end()}});server.once('error',reject);server.listen(port,'127.0.0.1',()=>resolve(server))})}
const pass=s=>console.log('DOMAIN_PASS '+s);
async function session(page){return page.evaluate(()=>{for(const k of Object.keys(localStorage)){if(!/^sb-.*-auth-token$/.test(k))continue;try{const s=JSON.parse(localStorage.getItem(k));if(!s?.user?.id||!s?.access_token)continue;const p=s.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');return {owner:s.user.id,session:JSON.parse(atob(p)).session_id}}catch{}}return null})}
async function login(page,fixture){await page.getByLabel('E-mail',{exact:true}).fill(fixture.email);await page.getByLabel('Senha',{exact:true}).fill(fixture.password);await page.getByRole('button',{name:'Entrar',exact:true}).click();await page.waitForFunction(owner=>Object.keys(localStorage).some(k=>{if(!/^sb-.*-auth-token$/.test(k))return false;try{return JSON.parse(localStorage.getItem(k))?.user?.id===owner}catch{return false}}),fixture.id,{timeout:45000});const s=await session(page);assert.ok(s?.owner===fixture.id&&s.session,'Actual authenticated session');return s}
async function snapshot(page,ids){return page.evaluate(async({pid,qid,did})=>({person:(await window.db.persons.get(pid))??null,queue:(await window.db.syncQueue.get(qid))??null,draft:(await window.db.table('vital_drafts').get(did))??null,marker:localStorage.getItem('domain-lab-marker')}),ids)}
async function run(){
 const client=createClient(api.href.replace(/\/$/,''),key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const f={email:'origin-'+randomUUID()+'@example.com',password:'V@ult-Origin-'+randomUUID()};
 const result=await client.auth.signUp(f);assert.ok(!result.error&&result.data.user&&result.data.session);f.id=result.data.user.id;
 const servers=await Promise.all([serve(3000),serve(3001)]),browser=await chromium.launch({headless:true});
 try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'allow'});
 const old=await context.newPage(),fresh=await context.newPage();old.setDefaultTimeout(45000);fresh.setDefaultTimeout(45000);
 await old.goto(origins[0]+'/login');await old.getByRole('button',{name:'Esqueci minha senha',exact:true}).waitFor();await old.waitForFunction(()=>!!window.db?.persons&&!!window.db?.syncQueue);
 const pid=randomUUID(),qid=randomUUID(),did=randomUUID(),now=new Date().toISOString(),stamp=Date.now(),ids={pid,qid,did};
 const person={id:pid,user_id:f.id,name:'Synthetic local only',color:'#38BDF8',created_at:now,updated_at:now,synced:false};
 const queue={id:qid,chave:'persons:'+pid,table:'persons',operation:'add',payload:person,created_at:now,updated_at:now,retry_count:1,failed:false,next_retry_at:new Date(stamp+86400000).toISOString()};
 const draft={id:did,user_id:f.id,person_id:pid,kind:'meal',schema_version:1,payload:{data:{day:'2026-12-05',kind:'breakfast',items:[]},reason:''},expected_revision:null,draft_revision:1,updated_at:stamp,expires_at:stamp+86400000};
 await old.evaluate(async({person,queue,draft})=>{await window.db.persons.put(person);await window.db.syncQueue.put(queue);await window.db.table('vital_drafts').put(draft);localStorage.setItem('domain-lab-marker','old-only')},{person,queue,draft});
 const expected={person,queue,draft,marker:'old-only'};assert.deepEqual(await snapshot(old,ids),expected);
 await fresh.goto(origins[1]+'/login');await fresh.getByRole('button',{name:'Esqueci minha senha',exact:true}).waitFor();await fresh.waitForFunction(()=>!!window.db?.persons&&!!window.db?.syncQueue);
 assert.deepEqual(await snapshot(fresh,ids),{person:null,queue:null,draft:null,marker:null});assert.equal(await session(fresh),null);
 pass('Actual Dexie stores, local-only drafts, queued changes and localStorage isolated between origins; no implicit migration');
 const scopes=await Promise.all([old,fresh].map(page=>page.evaluate(async()=>{const reg=await navigator.serviceWorker.ready;return {scope:reg.scope,origin:location.origin}})));
 assert.equal(scopes[0].scope,origins[0]+'/');assert.equal(scopes[1].scope,origins[1]+'/');pass('Actual Service Workers have independent origin scopes');
 // No destructive account operation, no token copying. Verify new-origin login
 // cannot create an authenticated session in the old origin.
 const second=await login(fresh,f);assert.equal(await session(old),null);assert.deepEqual(await snapshot(old,ids),expected);
 pass('Real login at second origin leaves first origin unauthenticated and local data unchanged');
 await old.reload();await old.getByRole('button',{name:'Esqueci minha senha',exact:true}).waitFor();await old.waitForFunction(()=>!!window.db?.persons);assert.deepEqual(await snapshot(old,ids),expected);
 assert.deepEqual(await session(fresh),second);pass('Return to legacy origin preserves exact rows, queue, draft and localStorage; new session unchanged');
 console.log('DOMAIN_ORIGIN_BOUNDARY_PASS');
 }finally{await browser.close();await Promise.all(servers.map(s=>new Promise(r=>s.close(r))))}
}
run().catch(e=>{console.error('DOMAIN_ORIGIN_FAIL',e?.name||'Error',String(e?.message||'').replace(/https?:[^\s]+/g,'[url omitted]'));process.exitCode=1});
