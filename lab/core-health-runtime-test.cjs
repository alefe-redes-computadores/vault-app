const assert=require('node:assert/strict'),cp=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(path.join(process.env.RUNNER_TEMP,'core-runtime-driver/node_modules/playwright-core'));
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function until(label,f,ms=60000){let last;const end=Date.now()+ms;while(Date.now()<end){try{const v=await f();if(v)return v;}catch(e){last=e.message;}await pause(750);}throw Error(label+' timed out '+(last||''));}
function adb(...args){return cp.execFileSync('adb',args,{encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']}).trim();}
async function attach(){const pid=await until('Android process',()=>adb('shell','pidof','com.alefejohsefe.vault').split(/\s+/)[0]);assert.match(pid,/^\d+$/);adb('forward','tcp:9222','localabstract:webview_devtools_remote_'+pid);await until('WebView debug port',async()=>{const r=await fetch('http://127.0.0.1:9222/json/list',{signal:AbortSignal.timeout(2000)});return r.ok&&(await r.json()).some(t=>t.type==='page');});const b=await chromium.connectOverCDP('http://127.0.0.1:9222',{noDefaults:true,timeout:30000});const ctx=b.contexts()[0];const page=await until('actual WebView',()=>ctx.pages().find(p=>/^https?:\/\/localhost(?::\d+)?\//.test(p.url())));return {b,ctx,page};}
const runtime=process.env.VAULT_CORE_RUNTIME;
(async()=>{let s,browser,ctx,page,restarted;try{
 if(runtime==='android'){const connected=await attach();({b:browser,ctx,page}=connected);}
 else{
  const root=path.resolve('out'),types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.webp':'image/webp'};
  s=http.createServer((req,res)=>{try{const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname),raw=path.resolve(root,'.'+pathname);if(raw!==root&&!raw.startsWith(root+path.sep)){res.writeHead(403).end();return;}const file=[raw,path.join(raw,'index.html'),raw+'.html'].find(f=>fs.existsSync(f)&&fs.statSync(f).isFile());if(!file){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.writeHead(500).end();}});
  await new Promise(r=>s.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+s.address().port;
  const chrome=cp.spawnSync('which',['google-chrome'],{encoding:'utf8'});ctx=await chromium.launchPersistentContext(path.join(process.env.RUNNER_TEMP,'core-web-profile'),{headless:true,executablePath:chrome.status===0?chrome.stdout.trim():undefined,args:['--no-sandbox'],viewport:{width:390,height:844},isMobile:true,hasTouch:true});page=ctx.pages()[0]||await ctx.newPage();await ctx.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
 }
 const email=page.locator('input[type=email]'),pass=page.locator('input[type=password]'),submit=page.getByRole('button',{name:'Entrar',exact:true});
 await email.waitFor({state:'visible',timeout:60000});await page.getByRole('status',{name:'Abrindo o Vault'}).waitFor({state:'hidden',timeout:60000});
 const geometry=await page.evaluate(()=>({vw:innerWidth,sw:document.documentElement.scrollWidth}));assert(geometry.sw<=geometry.vw+1,'horizontal overflow');
 await page.screenshot({path:'artifacts/'+runtime+'-login.png'});
 await email.fill('core-fixture@example.invalid');await pass.fill('synthetic-not-a-real-password');assert(await page.locator('form').evaluate(e=>e.checkValidity()));await submit.click();
 const alert=page.locator('form').getByRole('alert');await alert.waitFor({state:'visible',timeout:60000});const copy=await alert.innerText();assert(/não foi possível|erro ao autenticar|conexão|tente novamente/i.test(copy));assert(!/M02_|MACRO\d|PGRST|TypeError|https?:\/\/|fixture\.invalid|Failed to fetch/i.test(copy));assert(await submit.isVisible());
 await email.fill('');await pass.fill('');
 await page.screenshot({path:'artifacts/'+runtime+'-offline-feedback.png'});
 if(runtime==='android'){adb('shell','am','force-stop','com.alefejohsefe.vault');adb('shell','monkey','-p','com.alefejohsefe.vault','-c','android.intent.category.LAUNCHER','1');restarted=await attach();await restarted.page.locator('input[type=email]').waitFor({state:'visible',timeout:60000});}
 fs.writeFileSync('artifacts/'+runtime+'-receipt.json',JSON.stringify({runtime,boot:true,offlineAuthFeedback:true,geometry,authenticated:false,synthetic:true,productionAccess:false,physical:false},null,2));
 console.log('CORE_RUNTIME_'+runtime.toUpperCase()+'_PASS: actual pre-auth runtime, local-only fixture, human offline failure. Not authenticated clinical certification.');
 }finally{if(runtime==='web')await ctx?.close();else{await restarted?.b?.close().catch(()=>{});await browser?.close().catch(()=>{});}if(s)await new Promise(r=>s.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
