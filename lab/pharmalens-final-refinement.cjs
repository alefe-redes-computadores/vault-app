const assert=require('node:assert/strict'),cp=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(path.join(process.env.RUNNER_TEMP,'core-runtime-driver/node_modules/playwright-core'));
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function until(label,f,ms=60000){let last;const end=Date.now()+ms;while(Date.now()<end){try{const v=await f();if(v)return v;}catch(e){last=e.message;}await pause(750);}throw Error(label+' timed out '+(last||''));}
function adb(...args){return cp.execFileSync('adb',args,{encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']}).trim();}
async function attach(){const pid=await until('Android process',()=>adb('shell','pidof','com.alefejohsefe.vault').split(/\s+/)[0]);assert.match(pid,/^\d+$/);adb('forward','tcp:9222','localabstract:webview_devtools_remote_'+pid);await until('WebView debug port',async()=>{const r=await fetch('http://127.0.0.1:9222/json/list',{signal:AbortSignal.timeout(2000)});return r.ok&&(await r.json()).some(t=>t.type==='page');});const b=await chromium.connectOverCDP('http://127.0.0.1:9222',{noDefaults:true,timeout:30000});const ctx=b.contexts()[0];const page=await until('actual WebView',()=>ctx.pages().find(p=>/^https?:\/\/localhost(?::\d+)?\//.test(p.url())));return {b,ctx,page};}
const runtime=process.env.VAULT_CORE_RUNTIME;

const api='https://vault-core-fixture.invalid',uid='00000000-0000-4000-8000-000000000901',pid='00000000-0000-4000-8000-000000000902';
const now=new Date().toISOString(),user={id:uid,aud:'authenticated',role:'authenticated',email:'core-fixture@example.invalid',email_confirmed_at:now,created_at:now,updated_at:now,app_metadata:{provider:'email',providers:['email']},user_metadata:{full_name:'Pessoa Sintética'}};
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),exp=Math.floor(Date.now()/1000)+3600,token=enc({alg:'HS256',typ:'JWT'})+'.'+enc({sub:uid,role:'authenticated',aud:'authenticated',exp})+'.'+Buffer.from('fixture-only').toString('base64url');
const session={access_token:token,refresh_token:'fixture-refresh',token_type:'bearer',expires_in:3600,expires_at:exp,user};
let mode='failed',remote=[],ownerReads=0,personWrites=0,authCalls=0,origin='',server,ctx,browser,page;
const report=[];
async function fixture(p){
 await p.route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url());if(u.origin!==api){if(u.origin===origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();return r.abort();}
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,DELETE,OPTIONS','Content-Type':'application/json','Content-Range':'0-0/*'};
  const send=(status,body)=>r.fulfill({status,headers,body:status===204?'':JSON.stringify(body)});
  if(req.method()==='OPTIONS')return send(204,null);
  if(u.pathname==='/auth/v1/token'){authCalls++;return send(200,session);}
  if(u.pathname==='/auth/v1/user')return send(200,user);
  if(u.pathname==='/auth/v1/logout')return send(204,null);
  if(u.pathname==='/auth/v1/signup'){authCalls++;return send(200,session);}
  if(!u.pathname.startsWith('/rest/v1/'))return send(404,{message:'fixture endpoint unavailable'});
  if(u.pathname==='/rest/v1/persons'){
   if(req.method()==='GET'){ownerReads++;if(mode==='failed')return send(503,{message:'fixture private detail'});if(mode==='invalid')return send(200,null);if(mode==='foreign')return send(200,[{id:pid,user_id:'00000000-0000-4000-8000-000000000999',name:'Foreign fixture'}]);return send(200,remote);}
   if(['POST','PATCH'].includes(req.method())){const body=req.postDataJSON(),rows=Array.isArray(body)?body:[body];for(const row of rows){assert.equal(row.user_id,uid);assert(row.id);remote=remote.filter(x=>x.id!==row.id).concat(row);personWrites++;}return send(201,rows);}
  }
  if(u.pathname.startsWith('/rest/v1/rpc/'))return send(404,{message:'fixture RPC unavailable'});
  if(req.method()==='GET'||req.method()==='HEAD')return send(200,[]);
  // Only the synthetic settings endpoint may accept writes in this route fixture.
  if(u.pathname==='/rest/v1/settings'){const body=req.postDataJSON();return send(201,Array.isArray(body)?body:[body]);}
  return send(403,{message:'fixture write not allowed'});
 });
}
async function go(route){await page.goto(origin+route,{waitUntil:'domcontentloaded',timeout:45000});}
const onboarding=()=>page.getByRole('heading',{name:'Sua pessoa principal',exact:true});
const login=()=>page.locator('input[type=email]');
const prepare=()=>page.getByRole('heading',{name:'Preparando seu Vault',exact:true});
const retry=()=>page.getByRole('button',{name:'Tentar novamente',exact:true});
async function loginUI(){
 const before=authCalls;
 await login().waitFor({state:'visible',timeout:60000});await page.getByRole('status',{name:'Abrindo o Vault'}).waitFor({state:'hidden',timeout:60000});
 await login().fill(user.email);await page.locator('input[type=password]').fill('synthetic-only-password');await page.getByRole('button',{name:'Entrar',exact:true}).click();
 await until('SDK login request',()=>authCalls>before,20000);
}
async function state(){return page.evaluate(async uid=>{if(!window.db)return null;return {persons:await window.db.persons.where('user_id').equals(uid).toArray(),queue:await window.db.syncQueue.toArray()}},uid)}
async function geometry(label){const g=await page.evaluate(()=>({vw:innerWidth,sw:document.documentElement.scrollWidth,text:document.body.innerText.trim().length}));assert(g.sw<=g.vw+1,label+' overflow');assert(g.text>10,label+' blank screen');await page.screenshot({path:'artifacts/'+runtime+'-'+label+'.png'});}
async function openClient(fresh=false){
 if(runtime==='android'){
  if(fresh){adb('shell','am','force-stop','com.alefejohsefe.vault');adb('shell','pm','clear','com.alefejohsefe.vault');adb('shell','monkey','-p','com.alefejohsefe.vault','-c','android.intent.category.LAUNCHER','1');}
  const x=await attach();browser=x.b;ctx=x.ctx;page=x.page;origin=new URL(page.url()).origin;
 }else{
  const chrome=cp.spawnSync('which',['google-chrome'],{encoding:'utf8'});ctx=await chromium.launchPersistentContext(path.join(process.env.RUNNER_TEMP,fresh?'p4-web-second':'p4-web-first'),{headless:true,executablePath:chrome.status===0?chrome.stdout.trim():undefined,args:['--no-sandbox'],viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});page=ctx.pages()[0]||await ctx.newPage();
 }
 await fixture(page);
}
async function closeClient(){if(runtime==='web')await ctx?.close();else{await browser?.close().catch(()=>{});browser=null;}}
async function expectExisting(label){
 await until(label,async()=>{const s=await state();return s?.persons.length===1&&new URL(page.url()).pathname.replace(/\/+$/,'')!=='/onboarding'&&!(await prepare().isVisible())&&!(await login().isVisible())&&!(await onboarding().isVisible());},90000);
 assert.equal((await state()).persons[0].id,remote[0].id);await geometry(label);
}
(async()=>{try{
 if(runtime==='web'){
  const root=path.resolve('out'),types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.webp':'image/webp','.txt':'text/plain'};
  server=http.createServer((req,res)=>{try{const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname),raw=path.resolve(root,'.'+pathname);if(raw!==root&&!raw.startsWith(root+path.sep)){res.writeHead(403).end();return;}const f=[raw,path.join(raw,'index.html'),raw+'.html'].find(x=>fs.existsSync(x)&&fs.statSync(x).isFile());if(!f){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f));}catch{res.writeHead(500).end();}});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 }
 await openClient();
 for(const route of ['/login','/login/','/onboarding','/onboarding/','/recuperacao','/recuperacao/']){await go(route);await login().waitFor({state:'visible',timeout:60000});assert(!(await onboarding().isVisible()));}
 report.push('anonymous login, onboarding and recovery slash variants preserve access guard');
 await go('/login/');
 await page.getByRole('button',{name:'Selecionar modo Criar conta'}).click();
 await page.getByRole('heading',{name:'Crie seu Vault'}).waitFor();
 await page.locator('input[name=email]').fill(user.email);
 await page.locator('input[name=password]').fill('Synthetic-Only-123!');
 await page.getByRole('button',{name:'Mostrar senha',exact:true}).click();
 assert.equal(await page.locator('input[name=password]').getAttribute('type'),'text');
 await page.getByRole('button',{name:'Ocultar senha',exact:true}).click();
 await page.locator('input[name=confirmation]').fill('different');
 assert(await page.getByRole('button',{name:'Criar conta',exact:true}).isDisabled());
 assert.equal(authCalls,0);
 await page.locator('input[name=confirmation]').fill('Synthetic-Only-123!');
 assert(!(await page.getByRole('button',{name:'Criar conta',exact:true}).isDisabled()));
 await geometry('registration');
 await page.getByRole('button',{name:'Selecionar modo Entrar'}).click();
 assert.equal(await page.locator('input[name=password]').inputValue(),'');
 assert.equal(await page.locator('input[name=email]').inputValue(),user.email);
 await page.getByRole('heading',{name:'Bem-vindo de volta'}).waitFor();
 await geometry('login-refined');
 report.push('auth mode, local password strength, mismatch, visibility, no submit and credential clearing');
 await loginUI();
 await prepare().waitFor({state:'visible',timeout:60000});
 for(const route of ['/onboarding','/onboarding/']){await go(route);await retry().waitFor({state:'visible',timeout:90000});assert(!(await onboarding().isVisible()));assert.equal((await state()).persons.length,0);}
 assert.equal(personWrites,0);await geometry('blocked-owner-read');
 for(const bad of ['invalid','foreign']){mode=bad;await go('/onboarding/');await retry().waitFor({state:'visible',timeout:90000});assert(!(await onboarding().isVisible()));assert.equal((await state()).persons.length,0);assert.equal(personWrites,0);await geometry('blocked-'+bad);}
 // Recover the exact same signed-in client; no fresh authentication or local data injection.
 mode='empty';await retry().click();await onboarding().waitFor({state:'visible',timeout:90000});
 for(const route of ['/onboarding','/onboarding/']){await go(route);await onboarding().waitFor({state:'visible',timeout:90000});assert.equal((await state()).persons.length,0);await geometry('new-'+(route.endsWith('/')?'slash':'plain'));}
 assert(ownerReads>=3);await page.getByRole('button',{name:'Confirmar e entrar',exact:true}).click();
 const created=await until('local profile creation',async()=>{const s=await state();return s?.persons.length===1?s.persons[0]:null;},60000);
 assert.equal(created.user_id,uid);assert.equal(created.name,'Pessoa Sintética');
 // Fixture represents the remote owner independently; not evidence of real backend sync.
 remote=[{...created,synced:undefined}];mode='existing';
 await expectExisting('created-home');
 await go('/onboarding/');await expectExisting('existing-onboarding-slash');
 await go('/onboarding');await expectExisting('existing-onboarding-plain');
 for(const route of ['/auth/callback','/auth/callback/']){await go(route);await expectExisting('callback-'+(route.endsWith('/')?'slash':'plain'));}
 report.push('owner lookup HTTP failure, malformed response and foreign owner block onboarding; retry empty account creates one local owner; existing owner and callback redirect correctly');
 if(runtime==='android'){await closeClient();adb('shell','am','force-stop','com.alefejohsefe.vault');adb('shell','monkey','-p','com.alefejohsefe.vault','-c','android.intent.category.LAUNCHER','1');await openClient();}
 else{await closeClient();await openClient();await go('/');}
 await expectExisting('restart');assert.equal((await state()).persons[0].id,created.id);
 await closeClient();await openClient(true);const secondRoutes=[];page.on('framenavigated',frame=>{if(frame===page.mainFrame())secondRoutes.push(new URL(frame.url()).pathname)});await go('/');await loginUI();await expectExisting('second-device');assert(!secondRoutes.some(x=>x.replace(/\/+$/,'')==='/onboarding'),'second device must not navigate to onboarding after owner pull');assert.equal((await state()).persons[0].id,created.id);
 await go('/onboarding/');await expectExisting('second-device-direct');assert.equal(remote.length,1);
 report.push('actual process restart and fresh client recover the same owner without duplicate');
 fs.writeFileSync('artifacts/'+runtime+'-receipt.json',JSON.stringify({runtime,report,ownerReads,personWrites,backend:'synthetic HTTP fixture',production:false,physical:false,actualApp:true,realGoTrue:false},null,2));console.log('CORE_P4_'+runtime.toUpperCase()+'_PASS');
 }finally{await closeClient();if(server)await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
