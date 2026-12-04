const assert=require('node:assert/strict'),cp=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(path.join(process.env.RUNNER_TEMP,'context-native-driver/node_modules/playwright-core'));
const pkg='com.alefejohsefe.vault.contextlab',pause=ms=>new Promise(r=>setTimeout(r,ms)),adb=(...args)=>cp.execFileSync('adb',args,{encoding:'utf8',timeout:30000}).trim();
async function until(label,f,ms=120000){let last;const end=Date.now()+ms;while(Date.now()<end){try{const v=await f();if(v)return v}catch(e){last=e.message}await pause(1000)}throw Error(label+' timed out '+(last||''))}
async function attach(){const pid=await until('process',()=>adb('shell','pidof',pkg).split(/\s+/)[0]);adb('forward','tcp:9222','localabstract:webview_devtools_remote_'+pid);await until('CDP',async()=>{const r=await fetch('http://127.0.0.1:9222/json/list',{signal:AbortSignal.timeout(2000)});return r.ok&&(await r.json()).some(t=>t.type==='page')});const browser=await chromium.connectOverCDP('http://127.0.0.1:9222',{noDefaults:true,timeout:30000});const page=await until('WebView',()=>browser.contexts()[0].pages().find(p=>/^https?:\/\/localhost/.test(p.url())));await page.waitForFunction(()=>window.Capacitor?.Plugins?.LocalNotifications);return {browser,page}}
const launch=()=>adb('shell','monkey','-p',pkg,'-c','android.intent.category.LAUNCHER','1');
const schedule=(p,id,seconds)=>p.evaluate(async({id,seconds})=>{const n=window.Capacitor.Plugins.LocalNotifications;await n.createChannel({id:'context_lab_private',name:'Vault laboratório',importance:4,visibility:0});await n.schedule({notifications:[{id,title:'Lembrete do Vault',body:'Abra o Vault para conferir seus próximos passos.',channelId:'context_lab_private',schedule:{at:new Date(Date.now()+seconds*1000),allowWhileIdle:true}}]});return (await n.getPending()).notifications.some(x=>x.id===id)},{id,seconds});
const delivered=(id)=>{const dump=adb('shell','dumpsys','notification','--noredact');const active=dump.split('Notification List:')[1]?.split('  Zen Mode:')[0]??'';return active.split('\n').some(l=>l.includes('NotificationRecord(')&&l.includes(pkg)&&new RegExp('(?:id=|[|])'+id+'(?:[| ,)])').test(l))};
(async()=>{let x;const report={synthetic:true,physical:false,clinicalFlow:false,exactProductAPK:true};try{
 launch();x=await attach();
 // Denied/granted paths on disposable emulator only.
 adb('shell','pm','revoke',pkg,'android.permission.POST_NOTIFICATIONS');await pause(1500);launch();x=await attach();
 assert.notEqual((await x.page.evaluate(()=>window.Capacitor.Plugins.LocalNotifications.checkPermissions())).display,'granted');
 adb('shell','pm','grant',pkg,'android.permission.POST_NOTIFICATIONS');adb('shell','appops','set',pkg,'SCHEDULE_EXACT_ALARM','allow');await pause(1000);launch();x=await attach();
 assert.equal((await x.page.evaluate(()=>window.Capacitor.Plugins.LocalNotifications.checkPermissions())).display,'granted');report.permission=true;console.log('CONTEXT_NATIVE_PERMISSION_PASS');
 assert(await schedule(x.page,70201,35));assert(await schedule(x.page,70202,35));await x.page.evaluate(()=>window.Capacitor.Plugins.LocalNotifications.cancel({notifications:[{id:70202}]}));
 await x.page.evaluate(()=>window.Capacitor.Plugins.LocalNotifications.schedule({notifications:[{id:70201,title:'Lembrete do Vault',body:'Abra o Vault para conferir seus próximos passos.',channelId:'context_lab_private',schedule:{at:new Date(Date.now()+40000),allowWhileIdle:true}}]}));
 const count=await x.page.evaluate(async()=>(await window.Capacitor.Plugins.LocalNotifications.getPending()).notifications.filter(n=>n.id===70201).length);assert.equal(count,1);report.pendingDedup=true;
 adb('shell','input','keyevent','3');adb('shell','am','kill',pkg);adb('shell','input','keyevent','223');
 await until('OS actually posted closed-app notification',()=>delivered(70201),100000);assert(!delivered(70202));report.closedDelivery=true;report.cancelledNotPosted=true;console.log('CONTEXT_NATIVE_CLOSED_DELIVERY_PASS');
 adb('shell','input','keyevent','224');adb('shell','input','keyevent','82');launch();x=await attach();
 const posted=await x.page.evaluate(async()=>(await window.Capacitor.Plugins.LocalNotifications.getDeliveredNotifications()).notifications.filter(n=>n.id===70201));
 assert.equal(posted.length,1);assert.equal(posted[0].title,'Lembrete do Vault');assert.equal(posted[0].body,'Abra o Vault para conferir seus próximos passos.');report.privatePayload=true;console.log('CONTEXT_NATIVE_PRIVATE_PAYLOAD_PASS');
 assert(await schedule(x.page,70203,180));adb('shell','input','keyevent','3');adb('reboot');
 await until('reboot completed',()=>adb('shell','getprop','sys.boot_completed')==='1',240000);adb('shell','input','keyevent','82');
 await until('OS actually posted after reboot',()=>delivered(70203),240000);report.rebootDelivery=true;console.log('CONTEXT_NATIVE_REBOOT_DELIVERY_PASS');
 console.log('CONTEXT_NATIVE_OS_PASS: existing APK, real Android emulator, permission, closed delivery, cancel, dedup, private payload, reboot; not clinical journey or physical handset');
 }finally{fs.writeFileSync('artifacts/context-native-receipt.json',JSON.stringify(report,null,2));}})().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
