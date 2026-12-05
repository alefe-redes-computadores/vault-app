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
const pwd=()=> 'V@ult-Android-'+randomUUID();
async function signup(){const f={email:'android-'+randomUUID()+'@example.com',password:pwd()};const r=await make().auth.signUp(f);assert.ok(!r.error&&r.data.user&&r.data.session,'Synthetic signup');f.id=r.data.user.id;return f}
async function mailLink(email){for(let i=0;i<80;i++){const {messages=[]}=await (await fetch(mail+'/api/v1/messages')).json();const msg=messages.find(x=>x.To?.some(t=>t.Address===email)&&/reset|recover|password/i.test(x.Subject));if(msg){const d=await (await fetch(mail+'/api/v1/message/'+encodeURIComponent(msg.ID))).json();const links=[...(d.HTML||'').matchAll(/href=["']([^"']+)["']/gi)].map(m=>m[1].replace(/&amp;/g,'&').replace(/&#38;/g,'&'));const link=links.find(raw=>{try{const u=new URL(raw);return local(raw,54321)&&u.pathname==='/auth/v1/verify'&&u.searchParams.get('type')==='recovery'}catch{return false}});assert.ok(link,'SMTP recovery message lacks real verification link');return link}await pause(250)}throw Error('SMTP recovery missing')}
async function intentFromMail(link){const r=await fetch(link,{redirect:'manual'});const raw=r.headers.get('location');assert.ok(raw,'Missing native redirect');const u=new URL(raw);assert.equal(u.protocol,'vault:');assert.equal(u.hostname,'callback');assert.ok(u.searchParams.has('code')&&u.searchParams.get('recovery')==='1','Native PKCE code missing');return raw}
let device;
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
   const page=await view.page();
   stage='Capacitor bridge readiness';
   page.setDefaultTimeout(45000);
   await page.waitForFunction(()=>window.Capacitor?.getPlatform?.()==='android',{},{timeout:15000});
   console.log('ANDROID_DIAG actual WebView attached '+view.pkg());
   return {page};
  }catch(e){console.log('ANDROID_ATTACH_RETRY '+stage+' '+String(e?.name||'Error'));await pause(1000)}
 }
 diagnostics();throw Error('Actual Android WebView unavailable at '+stage);
}
function deliver(raw){assert.ok(!raw.includes("'"),'Unsafe intent');adb('shell',"am start -W -a android.intent.action.VIEW -d '"+raw+"' "+app)}
async function request(page,f){await page.goto(origin+'/login/');await page.getByRole('button',{name:'Esqueci minha senha',exact:true}).click();await page.getByLabel('E-mail',{exact:true}).fill(f.email);await page.getByRole('button',{name:'Enviar link',exact:true}).click();await page.getByText(/Se houver uma conta elegível/).waitFor();return intentFromMail(await mailLink(f.email))}
async function reset(page,f){await page.getByRole('heading',{name:'Redefinir senha',exact:true}).waitFor();assert.ok(!new URL(page.url()).searchParams.has('code'),'Credential retained in native router URL');const next=pwd();await page.getByLabel('Nova senha',{exact:true}).fill(next);await page.getByLabel('Confirmar nova senha',{exact:true}).fill(next);await page.getByRole('button',{name:'Redefinir senha',exact:true}).click();await page.getByRole('heading',{name:'Senha atualizada',exact:true}).waitFor();assert.ok((await make().auth.signInWithPassword({email:f.email,password:f.password})).error);assert.equal((await make().auth.signInWithPassword({email:f.email,password:next})).data.user?.id,f.id);await page.getByRole('button',{name:'Voltar ao login',exact:true}).click();await page.getByRole('button',{name:'Esqueci minha senha',exact:true}).waitFor()}
async function run(){adb('wait-for-device');assert.equal(adb('shell','getprop','sys.boot_completed'),'1');adb('shell','input','keyevent','82');console.log('ANDROID_DIAG boot ready');adb('reverse','tcp:54321','tcp:54321');adb('install','-r','android/app/build/outputs/apk/debug/app-debug.apk');console.log('ANDROID_DIAG launch '+adb('shell','am','start','-W','-n',app+'/.MainActivity'));diagnostics();let {page}=await attach();const a=await signup();const warm=await request(page,a);deliver(warm);await reset(page,a);pass('Actual warm Android intent and native WebView SMTP PKCE reset');const b=await signup();const cold=await request(page,b);await device.close();device=undefined;adb('shell','am','force-stop',app);deliver(cold);({page}=await attach());await reset(page,b);pass('Cold Android start persisted PKCE verifier and reset synthetic account');deliver(cold);await page.getByRole('heading',{name:'Link não validado',exact:true}).waitFor();pass('Actual native deep link replay rejected');await device.close();console.log('AUTH360_ANDROID_REAL_EMULATOR_PASS')}
run().catch(async e=>{diagnostics();if(device)await device.close().catch(()=>{});console.error('AUTH360_ANDROID_FAIL',e?.name||'Error',String(e?.message||'').replace(/(?:https?:|vault:)[^\s]+/g,'[url omitted]'));process.exitCode=1});
