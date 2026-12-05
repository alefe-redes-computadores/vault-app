'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{execFileSync}=require('node:child_process');
const {createClient}=require('@supabase/supabase-js');
const tmp=process.env.RUNNER_TEMP;
const {_android}=require(path.join(tmp,'auth360-browser/node_modules/playwright-core'));
const status=JSON.parse(fs.readFileSync(path.join(tmp,'auth360-local-status.json'),'utf8'));
const api=status.API_URL,key=status.PUBLISHABLE_KEY||status.ANON_KEY,mail=status.MAILPIT_URL||status.INBUCKET_URL||'http://127.0.0.1:54324';
const local=(raw,port)=>{const u=new URL(raw);return ['localhost','127.0.0.1'].includes(u.hostname)&&u.port===String(port)&&u.protocol==='http:'};
assert.ok(local(api,54321)&&local(mail,54324),'Synthetic loopback backend only');
const app='com.alefejohsefe.vault', origin='https://localhost', pause=ms=>new Promise(r=>setTimeout(r,ms));
const make=()=>createClient(api,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const pass=x=>console.log('ANDROID_PASS '+x);
const serial=process.env.ANDROID_SERIAL||'emulator-5554';
const adb=(...args)=>{try{return execFileSync('adb',['-s',serial,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:60000}).trim()}catch{throw Error('ADB operation failed: '+args[0])}};
const pid=()=>{try{return adb('shell','pidof',app).split(/\s+/)[0]||null}catch{return null}};
let stage='boot', nativeTrace, traceBuffer='', traceLines=[];
const traceLine=line=>{
 const relevant=/ActivityManager|ActivityTaskManager|am_kill|am_proc_died|am_crash|am_anr|lowmemorykiller|lmkd|chromium|AndroidRuntime|WebView|Capacitor|libc|DEBUG|Watchdog|am_meminfo|am_low_memory/i.test(line);
 if(!relevant)return;
 // System logs can contain callback data; omit whole sensitive lines.
 if(/https?:|vault:|code=|token|password|@example\.com|eyJ/i.test(line))return;
 traceLines.push(line.slice(0,400));if(traceLines.length>300)traceLines.shift();
};
function startTrace(){
 nativeTrace=require('node:child_process').spawn('adb',['-s',serial,'logcat','-b','all','-v','threadtime','-T','1'],{stdio:['ignore','pipe','ignore']});
 nativeTrace.stdout.on('data',b=>{traceBuffer+=b.toString();const lines=traceBuffer.split('\n');traceBuffer=lines.pop();for(const l of lines)traceLine(l)});
}
function state(label){
 const current=pid();console.log('ANDROID_LIFECYCLE '+label+' pid='+(current||'absent'));
 try{const l=adb('shell','dumpsys','activity','activities').split('\n').find(x=>x.includes('topResumedActivity'));console.log('ANDROID_FOREGROUND '+label+' '+safe(l))}catch{}
 return current;
}
function exitDiagnostics(){
 try{console.log('ANDROID_EXIT_INFO '+safe(adb('shell','dumpsys','activity','exit-info',app).split('\n').filter(x=>/reason=|subreason=|description=|importance=|timestamp=|pss=|rss=|status=/.test(x)).slice(0,20).join('\n')))}catch{}
 try{console.log('ANDROID_DEVICE_MEMORY '+safe(adb('shell','cat','/proc/meminfo').split('\n').slice(0,7).join('\n')))}catch{}
 try{console.log('ANDROID_HOST_MEMORY '+safe(execFileSync('free',['-m'],{encoding:'utf8'})))}catch{}
 console.log('ANDROID_LIFECYCLE_TRACE_BEGIN');for(const l of traceLines)console.log(l);console.log('ANDROID_LIFECYCLE_TRACE_END');
}
const pwd=()=> 'V@ult-Android-'+randomUUID();
async function signup(){const f={email:'android-'+randomUUID()+'@example.com',password:pwd()};const r=await make().auth.signUp(f);assert.ok(!r.error&&r.data.user&&r.data.session,'Synthetic signup');f.id=r.data.user.id;return f}
async function mailLink(email){for(let i=0;i<80;i++){const {messages=[]}=await (await fetch(mail+'/api/v1/messages')).json();const msg=messages.find(x=>x.To?.some(t=>t.Address===email)&&/reset|recover|password/i.test(x.Subject));if(msg){const d=await (await fetch(mail+'/api/v1/message/'+encodeURIComponent(msg.ID))).json();const links=[...(d.HTML||'').matchAll(/href=["']([^"']+)["']/gi)].map(m=>m[1].replace(/&amp;/g,'&').replace(/&#38;/g,'&'));const link=links.find(raw=>{try{const u=new URL(raw);return local(raw,54321)&&u.pathname==='/auth/v1/verify'&&u.searchParams.get('type')==='recovery'}catch{return false}});assert.ok(link,'SMTP recovery message lacks real verification link');return link}await pause(250)}throw Error('SMTP recovery missing')}
async function intentFromMail(link){const r=await fetch(link,{redirect:'manual'});const raw=r.headers.get('location');assert.ok(raw,'Missing native redirect');console.log('ANDROID_HOST_REDIRECT_SHAPE '+JSON.stringify({length:raw.length,literalAmp:raw.includes('&'),literalCode:raw.includes('&code='),htmlAmp:raw.includes('&amp;')}));const u=new URL(raw);assert.equal(u.protocol,'vault:');assert.equal(u.hostname,'callback');assert.ok(u.searchParams.has('code')&&u.searchParams.get('recovery')==='1','Native PKCE code missing');return raw}
let device;
const safe=s=>String(s||'').replace(/(?:https?:|vault:)[^\s]+/g,'[url omitted]').replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,'[synthetic email omitted]').replace(/eyJ[A-Za-z0-9._-]+/g,'[token omitted]').slice(0,500);
let observedPage;
function observe(page){
 if(observedPage===page)return;observedPage=page;
 page.on('close',()=>console.log('ANDROID_CDP_CLOSE stage='+stage+' pid='+(pid()||'absent')));
 page.on('crash',()=>console.log('ANDROID_CDP_CRASH stage='+stage+' pid='+(pid()||'absent')));
 page.on('framenavigated',f=>{if(f===page.mainFrame()){try{console.log('ANDROID_NAV '+new URL(f.url()).pathname)}catch{}}});
 page.on('pageerror',e=>console.log('ANDROID_WEBVIEW_PAGEERROR '+safe(e.message)));
 page.on('console',m=>{if(m.text().startsWith('AUTH360_OBSERVE ')){console.log('ANDROID_BRIDGE_SHAPE '+m.text().slice(16));return}if(m.type()==='error'||m.type()==='warning')console.log('ANDROID_WEBVIEW_CONSOLE '+m.type()+' '+safe(m.text()))});
 page.on('response',r=>{if(r.status()>=400){try{const u=new URL(r.url());console.log('ANDROID_WEBVIEW_HTTP '+r.status()+' '+u.origin+u.pathname)}catch{}}});
 page.on('requestfailed',r=>{try{const u=new URL(r.url());console.log('ANDROID_WEBVIEW_REQUEST_FAILED '+u.origin+u.pathname+' '+safe(r.failure()?.errorText))}catch{}});
}
async function screen(page,label){
 try{const t=await page.evaluate(()=>({trace:window.__auth360Trace||[],recoveryNetwork:performance.getEntriesByType('resource').filter(x=>{try{return new URL(x.name).pathname==='/auth/v1/token'}catch{return false}}).length}));console.log('ANDROID_BRIDGE_TRACE '+label+' '+JSON.stringify(t))}catch{}
 try{
  const d=await page.evaluate(()=>({path:location.pathname,title:document.title,ready:document.readyState,platform:window.Capacitor?.getPlatform?.(),headings:[...document.querySelectorAll('h1,h2,[role=status]')].map(x=>x.textContent?.trim()).slice(0,6),buttons:[...document.querySelectorAll('button')].map(x=>x.getAttribute('aria-label')||x.textContent?.trim()).slice(0,12),body:document.body?.innerText?.slice(0,400)}));
  console.log('ANDROID_SCREEN '+label+' '+safe(JSON.stringify(d)));
 }catch(e){console.log('ANDROID_SCREEN '+label+' unavailable '+safe(e.message))}
}
async function ensureLogin(page){
 const button=page.getByRole('button',{name:'Esqueci minha senha',exact:true});
 try{await button.waitFor({timeout:20000});console.log('ANDROID_LOGIN_VISIBLE initial or existing route');return button}catch{}
 await screen(page,'initial-login-not-visible');
 // The real app should route unauthenticated users to /login by itself. If that
 // fails, test the actual native exported login route and retain the startup evidence.
 for(const route of ['/login/','/login']){
  try{const response=await page.goto(origin+route,{waitUntil:'domcontentloaded',timeout:15000});console.log('ANDROID_LOGIN_ROUTE '+route+' '+(response?.status()??'native'));await button.waitFor({timeout:15000});console.log('ANDROID_LOGIN_VISIBLE direct route '+route);return button}catch(e){await screen(page,'route '+route);console.log('ANDROID_LOGIN_ROUTE_FAIL '+route+' '+safe(e.message))}
 }
 throw Error('Actual native login UI unavailable; inspect route and WebView evidence');
}
function diagnostics(){
 for(const [label,args] of [['boot',['shell','getprop','sys.boot_completed']],['provider',['shell','dumpsys','webviewupdate']],['process',['shell','pidof',app]],['sockets',['shell','cat','/proc/net/unix']],['activity',['shell','dumpsys','activity','activities']]]){
  try{let v=adb(...args);if(label==='sockets')v=v.split('\n').filter(x=>x.includes('webview_devtools_remote')).join('\n');if(label==='activity')v=v.split('\n').filter(x=>/mResumedActivity|topResumedActivity/.test(x)).join('\n');console.log('ANDROID_DIAG '+label+' '+v.slice(0,2400))}catch{console.log('ANDROID_DIAG '+label+' unavailable')}
 }
 try{console.log('ANDROID_DIAG crash '+adb('logcat','-d','-b','crash','-t','80').replace(/(?:https?:|vault:)[^\s]+/g,'[url omitted]').slice(-4000))}catch{}
}
async function attach(){
 const deadline=Date.now()+120000;
 let stage='device discovery';
 while(Date.now()<deadline){
  try{
   if(!device){const devices=await _android.devices();device=devices.find(d=>d.serial()===serial);if(!device)throw Error('device not found');device.setDefaultTimeout(15000)}
   stage='WebView discovery';
   const views=device.webViews();
   const view=views.find(v=>v.pkg()===app);
   if(!view){await pause(1000);continue}
   stage='Android WebView page';
   const page=await view.page();observe(page);
   stage='Capacitor bridge readiness';
   page.setDefaultTimeout(45000);
   await page.waitForFunction(()=>window.Capacitor?.getPlatform?.()==='android',{},{timeout:15000});
   console.log('ANDROID_DIAG actual WebView attached '+view.pkg());
   return {page};
  }catch(e){console.log('ANDROID_ATTACH_RETRY '+stage+' '+String(e?.name||'Error'));await pause(1000)}
 }
 diagnostics();throw Error('Actual Android WebView unavailable at '+stage);
}
function resolveIntent(){
 const resolved=adb('shell',"cmd package resolve-activity --brief -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'vault://callback?recovery=1' -p "+app);
 console.log('ANDROID_INTENT_RESOLVER '+safe(resolved));
 assert.ok(resolved.includes(app)&&resolved.includes('MainActivity'),'Installed APK does not resolve actual recovery intent');
}
function deliver(raw,label){
 stage='intent-'+label;state('before-'+label);
 const u=new URL(raw);assert.equal(u.protocol,'vault:');assert.equal(u.hostname,'callback');assert.ok(!raw.includes("'"),'Unsafe intent');
 const result=adb('shell',"am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d '"+raw+"' -p "+app);
 console.log('ANDROID_INTENT_RESULT '+label+' '+safe(result));
 assert.ok(!/Error:|unable to resolve|Exception/i.test(result),'Android intent failed to resolve or start');
 assert.ok(/Status: ok|intent has been delivered|Activity not started, its current task/i.test(result),'Android intent delivery not confirmed by Activity Manager');state('after-'+label);
}
async function watchWarmIntent(page){
 const ready=await page.evaluate(async()=>{
  const p=window.Capacitor?.Plugins?.App;if(!p)return false;
  if(window.__auth360ObserverHandle)await window.__auth360ObserverHandle.remove();
  window.__auth360IntentSeen=0;window.__auth360AppEvents=0;
  const nativeShape=raw=>{
   if(typeof raw!=='string')return false;
   const exact=/^vault:\/\/callback\/?(?:\?([^#]*))?(?:#([^#]*))?$/.exec(raw);
   if(!exact)return false;const q=new URLSearchParams(exact[1]||'');
   return q.get('recovery')==='1'&&q.has('code');
  };
  window.__auth360ObserverHandle=await p.addListener('appUrlOpen',event=>{
   window.__auth360AppEvents++;if(nativeShape(event?.url))window.__auth360IntentSeen++;
  });
  return true;
 });
 assert.equal(ready,true,'Standard Capacitor App plugin missing');
 console.log('ANDROID_INTENT_OBSERVER_READY standard App only');
}
async function confirmWarmIntent(page,label){
 await page.waitForFunction(()=>window.__auth360IntentSeen>0||location.pathname.includes('/auth/callback'),{},{timeout:20000});
 const counts=await page.evaluate(()=>({appEvents:window.__auth360AppEvents,validAppEvents:window.__auth360IntentSeen,route:location.pathname}));
 console.log('ANDROID_INTENT_TRANSPORT '+label+' '+JSON.stringify(counts));pass('Standard native App recovery link observed '+label);
}
async function ownerSession(page){
 return page.evaluate(async({api,key})=>{
  for(const k of Object.keys(localStorage)){
   if(!/^sb-.*-auth-token$/.test(k))continue;
   try{
    const s=JSON.parse(localStorage.getItem(k));if(!s?.access_token||!s?.user?.id)continue;
    const part=s.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
    const claims=JSON.parse(atob(part));const remote=await fetch(api+'/auth/v1/user',{headers:{apikey:key,Authorization:'Bearer '+s.access_token}});
    const live=await remote.json();return {owner:s.user.id,session:claims.session_id,live:remote.ok&&live.id===s.user.id};
   }catch{}
  }return null;
 },{api,key});
}
async function waitOwner(page,id){
 await page.waitForFunction(owner=>Object.keys(localStorage).some(k=>{if(!/^sb-.*-auth-token$/.test(k))return false;try{return JSON.parse(localStorage.getItem(k))?.user?.id===owner}catch{return false}}),id,{timeout:30000});
 const v=await ownerSession(page);assert.ok(v?.owner===id&&v.session&&v.live,'Actual signed-in owner and server session required');return v;
}
async function request(page,f){stage='request-recovery';await (await ensureLogin(page)).click();await page.getByLabel('E-mail',{exact:true}).fill(f.email);await page.getByRole('button',{name:'Enviar link',exact:true}).click();await page.getByText(/Se houver uma conta elegível/).waitFor();const link=await mailLink(f.email);pass('Real Android UI requested and Mailpit delivered recovery email');return intentFromMail(link)}
async function heading(page,name,label,expectedPid){
 stage=label;const deadline=Date.now()+45000;let lastRoute='';
 while(Date.now()<deadline){
  const current=pid();
  if(!current||current!==expectedPid){exitDiagnostics();throw Error('Unexpected Android process exit/restart at '+label+'; expected '+expectedPid+' actual '+(current||'absent'))}
  if(page.isClosed()){
   console.log('ANDROID_CDP_REATTACH '+label+' same live pid='+current);
   if(device)await device.close().catch(()=>{});device=undefined;
   ({page}=await attach());
   assert.equal(pid(),expectedPid,'Reattach must not relaunch Activity');
  }
  try{
   const route=new URL(page.url()).pathname;if(route!==lastRoute){console.log('ANDROID_STAGE_ROUTE '+label+' '+route);lastRoute=route}
   if(await page.getByRole('heading',{name,exact:true}).isVisible())return page;
   if(name==='Redefinir senha'&&await page.getByRole('heading',{name:'Link não validado',exact:true}).isVisible())throw Error('Recovery UI rejected link after actual native delivery');
  }catch(e){if(!page.isClosed())throw e}
  await pause(500);
 }
 await screen(page,label);throw Error('Expected heading not reached: '+name);
}
async function reset(page,f,label,expectedPid,returnToLogin=true){
 page=await heading(page,'Redefinir senha',label+'-proof',expectedPid);
 assert.ok(!new URL(page.url()).searchParams.has('code'),'Credential retained in native router URL');
 const next=pwd();stage=label+'-submit';
 await page.getByLabel('Nova senha',{exact:true}).fill(next);
 await page.getByLabel('Confirmar nova senha',{exact:true}).fill(next);
 await page.getByRole('button',{name:'Redefinir senha',exact:true}).click();
 page=await heading(page,'Senha atualizada',label+'-updated',expectedPid);
 assert.ok((await make().auth.signInWithPassword({email:f.email,password:f.password})).error);
 assert.equal((await make().auth.signInWithPassword({email:f.email,password:next})).data.user?.id,f.id);
 if(returnToLogin){await page.getByRole('button',{name:'Voltar ao login',exact:true}).click();await page.getByRole('button',{name:'Esqueci minha senha',exact:true}).waitFor();}
 return {next,page};
}
async function run(){
 adb('wait-for-device');assert.equal(adb('shell','getprop','sys.boot_completed'),'1');adb('shell','input','keyevent','82');
 console.log('ANDROID_DIAG boot ready');startTrace();adb('reverse','tcp:54321','tcp:54321');
 adb('install','-r','android/app/build/outputs/apk/debug/app-debug.apk');
 console.log('ANDROID_DIAG launch '+adb('shell','am','start','-W','-n',app+'/.MainActivity'));
 diagnostics();resolveIntent();let {page}=await attach();await ensureLogin(page);await watchWarmIntent(page);
 const a=await signup(),warm=await request(page,a),warmPid=pid();assert.ok(warmPid);
 deliver(warm,'warm');await confirmWarmIntent(page,'warm');assert.equal(pid(),warmPid);
 const warmResult=await reset(page,a,'warm',warmPid);page=warmResult.page;
 pass('Actual warm Android intent and native WebView SMTP PKCE reset');
 // Request a second owner's link while signed out, then establish the first
 // owner's normal session through the real UI before deliberately cold-starting.
 const b=await signup(),cold=await request(page,b);
 await page.getByRole('button',{name:'Voltar ao login',exact:true}).click();
 await ensureLogin(page);
 await page.getByLabel('E-mail',{exact:true}).fill(a.email);
 await page.getByLabel('Senha',{exact:true}).fill(warmResult.next);
 await page.getByRole('button',{name:'Entrar',exact:true}).click();
 const before=await waitOwner(page,a.id);pass('Recovered password signs in via actual Android UI');
 stage='intentional-cold-stop';const oldPid=pid();await device.close();device=undefined;
 adb('shell','am','force-stop',app);assert.equal(pid(),null,'Cold test requires stopped process');
 deliver(cold,'cold');({page}=await attach());const coldPid=pid();assert.ok(coldPid&&coldPid!==oldPid,'Cold start must create new process');
 const coldResult=await reset(page,b,'cold',coldPid,false);page=coldResult.page;
 pass('Cold Android start persisted PKCE verifier and reset second synthetic account');
 assert.deepEqual(await waitOwner(page,a.id),before,'Foreign recovery changed active owner or server session');
 pass('Cold start and foreign account recovery preserve original signed-in owner and session');
 // Same callback must be rejected after successful reset; wait beyond
 // deliberate three-second duplicate event coalescing before actual replay.
 await pause(3500);await watchWarmIntent(page);deliver(cold,'replay');await confirmWarmIntent(page,'replay');
 page=await heading(page,'Link não validado','replay-rejected',coldPid);
 assert.deepEqual(await waitOwner(page,a.id),before,'Replay changed active session');
 pass('Actual native deep link replay rejected; original session still valid');
 stage='complete';state('complete');await device.close();console.log('AUTH360_ANDROID_REAL_EMULATOR_PASS');
}
run().catch(async e=>{if(observedPage)await screen(observedPage,'failure');diagnostics();exitDiagnostics();if(device)await device.close().catch(()=>{});console.error('AUTH360_ANDROID_FAIL',e?.name||'Error',String(e?.message||'').replace(/(?:https?:|vault:)[^\s]+/g,'[url omitted]'));process.exitCode=1}).finally(()=>{if(nativeTrace)nativeTrace.kill()});
