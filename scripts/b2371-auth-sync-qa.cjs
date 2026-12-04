'use strict';
// B2371 signed APK + its unmodified static export. Real password Auth, RLS,
// UI, network and IndexedDB. Synthetic QA accounts only. No secret/admin key,
// no fabricated JWT, no interception of remote responses, no local DB writes.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),cp=require('node:child_process'),a=require('node:assert/strict');
const temp=process.env.RUNNER_TEMP,root=path.join(temp,'b2371-web'),receiptFile=path.join(temp,'b2371-qa-receipt.json');
const {chromium}=require(path.join(temp,'b2371-driver/node_modules/playwright-core'));
const project='gqxqbfkcgfhsqtwjlhvz',apiOrigin='https://'+project+'.supabase.co',key=fs.readFileSync(path.join(temp,'b2371-public-key'),'utf8').trim();
const keyClaims=JSON.parse(Buffer.from(key.split('.')[1],'base64url'));a.equal(keyClaims.role,'anon');a.equal(keyClaims.ref,project);
const run=process.env.GITHUB_RUN_ID+'-'+process.env.GITHUB_RUN_ATTEMPT+'-'+crypto.randomBytes(5).toString('hex');
a.match(run,/^\d+-\d+-[a-f0-9]{10}$/);const marker='vault-b2371-qa-'+run;
const accounts=[],gates=[],sensitive=[key];let stage='F01_PRE_AUTH',server,browser,android,web,other;
const pause=ms=>new Promise(r=>setTimeout(r,ms)),uuid=()=>crypto.randomUUID();
const stable=o=>Array.isArray(o)?o.map(stable):o&&typeof o==='object'?Object.fromEntries(Object.keys(o).sort().map(k=>[k,stable(o[k])])):o;
const hash=o=>crypto.createHash('sha256').update(JSON.stringify(stable(o))).digest('hex');
const record=(gate,data={})=>{gates.push({gate,at:new Date().toISOString(),...data});console.log('B2371_QA '+gate+' '+JSON.stringify(data));save()};
function save(extra={}){fs.writeFileSync(receiptFile,JSON.stringify({format:'vault-b2371-actual-qa-v1',run,apk_sha256:'66fc37377e2b7f749d3bed9a50bc8f0bbecbdae6c48d1b48bc43088994052b99',gates,...extra},null,2))}
function scrub(s){for(const v of sensitive)if(v)s=String(s).split(v).join('[redacted]');return String(s).replace(/[A-Za-z0-9._%+-]+@(?:example\.com|example\.invalid)/g,'[qa-email]').replace(/eyJ[A-Za-z0-9_.-]{40,}/g,'[redacted-jwt]').slice(0,800)}
async function eventually(label,fn,timeout=90000){const end=Date.now()+timeout;let last='';while(Date.now()<end){try{const x=await fn();if(x)return x}catch(e){last=scrub(e.message)}await pause(1250)}throw Error(label+' timeout '+last)}
async function req(route,{method='GET',token,body,prefer,allowed}={}){
 const headers={apikey:key,'content-type':'application/json'};if(token)headers.Authorization='Bearer '+token;if(prefer)headers.Prefer=prefer;
 const r=await fetch(apiOrigin+route,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 const raw=await r.text();let data;try{data=raw?JSON.parse(raw):null}catch{data=null}
 if(!r.ok&&!(allowed||[]).includes(r.status))throw Error('API '+method+' '+route.split('?')[0]+' HTTP '+r.status+' code='+String(data?.code||data?.error_code||'unknown').slice(0,40));
 return {status:r.status,data};
}
async function createAccount(label){
 const email='vault-qa-b2371-'+run+'-'+label.toLowerCase()+'@example.com',password='Q!'+crypto.randomBytes(24).toString('hex');
 sensitive.push(email,password);
 const {data}=await req('/auth/v1/signup',{method:'POST',body:{email,password,data:{vault_qa_marker:marker,vault_qa_label:label}}});
 const user=data?.user,token=data?.access_token;
 if(!user?.id||!token)throw Error('official signup did not yield authenticated session; HOLD');
 sensitive.push(token,data.refresh_token);
 const acc={id:user.id,email,password,token,label,persons:[],rows:[]};accounts.push(acc);
 const me=(await req('/auth/v1/user',{token})).data;a.equal(me.id,acc.id);a.equal(me.email,email);a.equal(me.user_metadata.vault_qa_marker,marker);
 a.equal(me.is_anonymous,false);a.equal((await list(acc,'persons')).length,0);a.equal((await list(acc,'medicamentos')).length,0);
 return acc;
}
async function list(acc,table,extra=''){
 a.ok(['persons','medicamentos'].includes(table));
 return (await req('/rest/v1/'+table+'?select=*&user_id=eq.'+acc.id+extra,{token:acc.token})).data;
}
async function person(acc,name){
 const row={id:uuid(),user_id:acc.id,name,color:'#38BDF8',created_at:new Date().toISOString(),updated_at:new Date().toISOString()};
 const data=(await req('/rest/v1/persons',{method:'POST',token:acc.token,body:row,prefer:'return=representation'})).data;a.equal(data.length,1);a.equal(data[0].id,row.id);a.equal(data[0].user_id,acc.id);acc.persons.push(row);return row;
}
async function enrollment(acc){return (await req('/rest/v1/rpc/vault_macro02_read_enrollment_r5',{method:'POST',token:acc.token,body:{}})).data}
function adb(...args){return cp.execFileSync('adb',args,{encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']}).trim()}
async function attachAndroid(){
 const pid=await eventually('Android process',()=>adb('shell','pidof','com.alefejohsefe.vault').split(/\s+/)[0]);
 a.match(pid,/^\d+$/);adb('forward','tcp:9222','localabstract:webview_devtools_remote_'+pid);
 await eventually('debuggable original WebView',async()=>{let r=await fetch('http://127.0.0.1:9222/json/list',{signal:AbortSignal.timeout(3000)});return r.ok&&(await r.json()).some(t=>t.type==='page')},30000);
 const b=await chromium.connectOverCDP('http://127.0.0.1:9222',{timeout:30000,noDefaults:true}),ctx=b.contexts()[0];
 const page=await eventually('WebView page',()=>ctx.pages().find(p=>/^https?:\/\/localhost(?::\d+)?\//.test(p.url())),30000);
 return {b,ctx,page,origin:new URL(page.url()).origin};
}
async function launchWeb(profile){
 const chrome=cp.spawnSync('which',['google-chrome'],{encoding:'utf8'});const executablePath=chrome.status===0?chrome.stdout.trim():undefined;
 const ctx=await chromium.launchPersistentContext(profile,{headless:true,executablePath,args:['--no-sandbox'],viewport:{width:420,height:880}});
 return {ctx,page:ctx.pages()[0]||await ctx.newPage(),origin:'http://127.0.0.1:8371'};
}
function startServer(){
 const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.webp':'image/webp','.txt':'text/plain; charset=utf-8','.ico':'image/x-icon'};
 return http.createServer((q,res)=>{
  if(q.headers.host!=='127.0.0.1:8371'||!['GET','HEAD'].includes(q.method)){res.writeHead(403);return res.end()}
  try{let p=decodeURIComponent(new URL(q.url,'http://127.0.0.1:8371').pathname);let f=path.resolve(root,'.'+p);
   if(f!==root&&!f.startsWith(root+path.sep)){res.writeHead(403);return res.end()}
   if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');
   else if(!fs.existsSync(f)&&fs.existsSync(path.join(f,'index.html')))f=path.join(f,'index.html');
   if(!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end()}
   res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream','content-length':fs.statSync(f).size,'x-content-type-options':'nosniff'});if(q.method==='HEAD')return res.end();fs.createReadStream(f).pipe(res);
  }catch{res.writeHead(400);res.end()}
 });
}
async function go(c,route){await c.page.goto(c.origin+route,{waitUntil:'domcontentloaded',timeout:35000})}
async function enterRoute(c,route,target){
 const u=new URL(route,c.origin),stem=u.pathname.replace(/\/$/,'');
 const variants=[route,stem+u.search,stem+'/index.html'+u.search];
 const failures=[];
 for(const r of [...new Set(variants)]){
  try{await go(c,r);await target.waitFor({state:'visible',timeout:18000});return}catch(e){
   const d=await c.page.evaluate(()=>({path:location.pathname,headings:[...document.querySelectorAll('h1,h2')].map(x=>x.textContent).slice(0,5),busy:document.querySelector('[aria-busy=true]')!==null,inputCount:document.querySelectorAll('input').length})).catch(()=>({path:'unavailable'}));
   failures.push({route:r,...d,reason:scrub(e.message).slice(0,130)});
  }
 }
 record('ROUTE_HOLD',{client:c===android?'apk':'pwa',failures});throw Error('Expected route UI unavailable '+u.pathname);
}
async function login(c,acc){
 const p=c.page,client=c===android?'apk':'pwa';
 const email=p.locator('input[type="email"][placeholder="seu@email.com"]'),pass=p.locator('input[type="password"]'),submit=p.getByRole('button',{name:'Entrar',exact:true});
 if(!(await email.isVisible()))await go(c,'/');
 await email.waitFor({state:'visible',timeout:30000});
 await p.getByRole('status',{name:'Abrindo o Vault'}).waitFor({state:'hidden',timeout:30000});
 // No credentials or response bodies in receipts. Observe actual network
 // submission, distinguish pre-submit hydration from server rejection.
 let sent=0,results=[],failed=0;
 const match=r=>{try{const u=new URL(r.url());return u.origin===apiOrigin&&u.pathname==='/auth/v1/token'&&u.searchParams.get('grant_type')==='password'&&r.method()==='POST'}catch{return false}};
 const onReq=r=>{if(match(r))sent++},onRes=r=>{if(match(r.request()))results.push(r.status())},onFail=r=>{if(match(r))failed++};
 p.on('request',onReq);p.on('response',onRes);p.on('requestfailed',onFail);
 try{
  for(let attempt=1;attempt<=2;attempt++){
   await email.fill(acc.email);await pass.fill(acc.password);
   a.equal(await email.inputValue(),acc.email);a.equal(await pass.inputValue(),acc.password);
   a.equal(await p.locator('form').evaluate(x=>x.checkValidity()),true);
   await submit.click();await pause(2500);
   if(sent||!await submit.isVisible())break;
   // Retry only when no password request was sent, no in-flight submit
   // and the real login form remains. Never retry failed authentication.
   a.equal(await p.locator('form').getAttribute('aria-busy'),'false');
   record('QA_LOGIN_NO_REQUEST',{client,attempt});
   await pause(2000);
  }
  await eventually('actual app login '+client,async()=>!new URL(p.url()).pathname.startsWith('/login')&&!(await submit.isVisible()),60000);
  a.ok(sent>=1&&results.includes(200),'no observed password HTTP 200');
 }finally{
  record('QA_LOGIN_TRANSPORT',{client,sent,statuses:results,failed,path:new URL(p.url()).pathname});
  p.off('request',onReq);p.off('response',onRes);p.off('requestfailed',onFail);
 }
}
async function idb(c,acc){
 return c.page.evaluate(async uid=>{
  const dbs=await indexedDB.databases();for(const meta of dbs){if(!meta.name)continue;
   const db=await new Promise((resolve,reject)=>{const q=indexedDB.open(meta.name);q.onupgradeneeded=()=>{q.transaction.abort();reject(Error('unexpected IDB upgrade'))};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});
   try{if(!['medicamentos','persons','syncQueue'].every(n=>db.objectStoreNames.contains(n)))continue;
    const tx=db.transaction(['medicamentos','persons','syncQueue'],'readonly');
    const get=n=>new Promise((res,rej)=>{let q=tx.objectStore(n).getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});
    const [meds,persons,queue]=await Promise.all([get('medicamentos'),get('persons'),get('syncQueue')]);
    if(persons.some(p=>p.user_id!==uid)||meds.some(m=>m.user_id!==uid))throw Error('non-QA account present in clean client');
    return {meds,persons,queue};
   }finally{db.close()}
  }return null;
 },acc.id);
}
async function waitPerson(c,acc,pid){await eventually('actual local person pull',async()=>{const d=await idb(c,acc);return d?.persons.some(x=>x.id===pid)},90000)}
const rowsFor=(d,id)=>d?.queue?.filter(q=>JSON.stringify(q).includes(id))||[];
function projection(r){return {id:r.id,user_id:r.user_id,person_id:r.person_id,nome:r.nome,dosagem:r.dosagem,formato:r.formato,tipo_uso:r.tipo_uso,updated_at:new Date(r.updated_at).toISOString(),catalog_snapshot:r.catalog_snapshot??null}}
async function remoteName(acc,pid,name){const arr=await list(acc,'medicamentos','&person_id=eq.'+pid);return arr.filter(x=>x.nome.trim().toUpperCase()===name.trim().toUpperCase())}
async function ack(c,acc,pid,name,expectedRef){
 const result=await eventually('durable remote and local ACK '+stage,async()=>{
  const rows=await remoteName(acc,pid,name);if(rows.length!==1)return null;const r=rows[0],d=await idb(c,acc),l=d?.meds.find(x=>x.id===r.id);
  if(!l||l.synced!==true||rowsFor(d,r.id).length||hash(projection(l))!==hash(projection(r)))return null;
  if(expectedRef&&r.catalog_snapshot?.reference?.regulatoryIdentity?.registrationNumber!==expectedRef)return null;
  if(expectedRef&&r.catalog_snapshot.selection!=='user_confirmed')return null;
  if(!expectedRef&&r.catalog_snapshot)return null;
  return r;
 },120000);if(!acc.rows.includes(result.id))acc.rows.push(result.id);return result;
}
async function peer(c,acc,r){
 await eventually('peer exact persistent row',async()=>{const d=await idb(c,acc),l=d?.meds.find(x=>x.id===r.id);return l&&l.synced===true&&!rowsFor(d,r.id).length&&hash(projection(l))===hash(projection(r))},120000);
}
// A peer must converge with the *current* durable revision, not an obsolete
// pre-hydration snapshot. Never accept different clinical fields or identity.
async function converge(acc,original,registration,clients){
 const core=r=>{const {updated_at,catalog_snapshot,...clinical}=projection(r);return clinical};
 const identity=r=>r.catalog_snapshot?.reference?.id;
 let last=null,stableRead=null;
 const result=await eventually('exact remote and two-client convergence',async()=>{
  const rows=await list(acc,'medicamentos','&id=eq.'+original.id);
  a.equal(rows.length,1);const r=rows[0];
  a.deepEqual(core(r),core(original));a.equal(r.catalog_snapshot?.selection,'user_confirmed');
  a.equal(r.catalog_snapshot?.reference?.regulatoryIdentity?.registrationNumber,registration);
  a.equal(identity(r),identity(original));a.ok(Date.parse(r.updated_at)>=Date.parse(original.updated_at));
  const local=[];for(const c of clients){const d=await idb(c,acc),l=d?.meds.find(m=>m.id===r.id);local.push({l,queue:rowsFor(d,r.id).length})}
  const describe=l=>l?{projection:hash(projection(l)),revision:l.updated_at,snapshot:hash(l.catalog_snapshot??null),selection:l.catalog_snapshot?.selection,registration:l.catalog_snapshot?.reference?.regulatoryIdentity?.registrationNumber,signature:l.catalog_snapshot?.catalog_signature??null,synced:l.synced}:null;
  const diag={server:describe(r),clients:local.map(x=>({row:describe(x.l),queue:x.queue,different:x.l?Object.keys(projection(r)).filter(k=>hash(projection(x.l)[k]??null)!==hash(projection(r)[k]??null)):[]}))};
  if(hash(diag)!==last){last=hash(diag);record('QA_CONVERGENCE_OBSERVED',diag)}
  const same=local.every(x=>x.l?.synced===true&&!x.queue&&hash(projection(x.l))===hash(projection(r)));
  if(!same){stableRead=null;return null}
  const h=hash(projection(r));if(stableRead===h)return r;stableRead=h;return null;
 },150000);
 record('QA_EXACT_CURRENT_REVISION',{initial:hash(projection(original)),current:hash(projection(result)),changed:hash(projection(original))!==hash(projection(result)),revision:result.updated_at});return result;
}
async function syncNow(c){
 const p=c.page;const b=p.getByRole('button',{name:'Conferir e sincronizar',exact:true});
 await enterRoute(c,'/recuperacao/',b);
 await b.click({timeout:45000});await c.page.getByRole('button',{name:'Conferindo dados…',exact:true}).waitFor({state:'visible',timeout:15000}).catch(()=>{});await b.waitFor({state:'visible',timeout:90000});await pause(1000);
}
async function catalogSelect(p,search,registration,canonical,strength,edit){
 const input=edit?p.getByPlaceholder('Nome comercial ou princípio ativo'):p.getByPlaceholder('Nome, princípio ativo ou registro');
 await input.fill(search);
 const option=p.getByRole('button',{name:new RegExp('^Usar referência '+canonical+'$','i')});
 await option.waitFor({timeout:45000});a.equal(await option.count(),1);await option.click();
 const suggestion=p.locator('button[title]').filter({hasText:new RegExp('^'+strength,'i')});
 // Selection and hydration are genuine UI operations. Exact source
 // identity is subsequently checked against the persisted snapshot.
 await eventually('catalog hydrated',async()=>{
  const n=await input.inputValue();if(n.toUpperCase()===canonical.toUpperCase())return true;
  const b=p.getByRole('button',{name:'Usar nome da referência',exact:true});
  if(await b.isVisible()){await b.click();return true}return false
 },45000);
 const label=p.locator('button[title^="'+strength+' MG COM"]');
 if(edit){
  // In Informações Básicas, official presentation cards update the dosage
  // and format together; the separate dosage input is not mounted here.
  await label.first().waitFor({state:'visible',timeout:45000});await label.first().click();
  record('QA_EDIT_OFFICIAL_PRESENTATION',{registration,strength,title:await label.first().getAttribute('title')});
 }else{if(await label.first().isVisible())await label.first().click();const dosage=p.getByLabel(/^Dosagem/i).first();await dosage.fill(strength+' mg')}

}
async function createMedication(c,name,{catalog=false,double=false,offlineBeforeSave=false}={}){
 const p=c.page;
 // Use the genuine app router from the Home Compose control. Loading an
 // export's index.html directly may render markup without canonical pathname.
 const nav=p.getByRole('navigation',{name:'Navegação principal'});
 if(await nav.isVisible())await nav.getByRole('button',{name:'Início',exact:true}).click();
 else await go(c,'/');
 const add=p.getByRole('button',{name:'Adicionar',exact:true});
 await add.waitFor({state:'visible',timeout:45000});await add.click();
 const dialog=p.getByRole('dialog',{name:'Adicionar novo registro'});
 await dialog.getByRole('button',{name:/^Medicamentos e tratamentos/}).click();
 await dialog.getByRole('button',{name:'Medicamento',exact:true}).click();
 const field=p.getByPlaceholder('Nome, princípio ativo ou registro');
 try{await field.waitFor({state:'visible',timeout:45000})}catch(e){
  record('QA_CREATE_NAV_HOLD',{client:c===android?'apk':'pwa',path:new URL(p.url()).pathname,headings:await p.locator('h1,h2').allTextContents()});throw e
 }
 a.equal(await p.getByRole('progressbar',{name:'Progresso do cadastro do medicamento'}).count(),1);
 if(catalog)await catalogSelect(p,'101180130','101180130','DONAREN','50',false);
 else{await p.getByPlaceholder('Nome, princípio ativo ou registro').fill(name);await p.getByLabel(/^Dosagem/i).first().fill('1 mg')}
 await p.getByRole('button',{name:'SOS',exact:true}).click();
 const progress=p.getByRole('progressbar',{name:'Progresso do cadastro do medicamento'});
 for(let i=1;i<=2;i++){await p.getByRole('button',{name:/^Avançar/}).click();await eventually('wizard step '+(i+1),async()=>await progress.getAttribute('aria-valuenow')===String(i+1),20000)}
 const save=p.getByRole('button',{name:'Concluir Cadastro',exact:true});
 let offlineFeedback=null;
 if(offlineBeforeSave){
  const alert=p.getByRole('alert').filter({hasText:/Erro ao cadastrar medicamento/i}).first();
  a.equal(await alert.isVisible(),false,'stale submission error before offline attempt');
  await c.ctx.setOffline(true);
  a.equal(await p.evaluate(()=>navigator.onLine),false);
  // Observe the actual submission alert before clicking; do not sample the
  // whole body at a fixed time or accept unrelated network/authority text.
  offlineFeedback=alert.waitFor({state:'visible',timeout:15000}).then(()=>alert.innerText()).catch(()=>null);
 }
 await save.click({clickCount:double?2:1});return {offlineFeedback};
}
async function editReference(c,r,toRetard){
 const p=c.page;await openDetails(c,r);await p.getByRole('button',{name:'Mais ações',exact:true}).click();await p.getByRole('button',{name:'Editar medicamento',exact:true}).click();await p.getByRole('button',{name:/Informações Básicas/}).click();await p.getByPlaceholder('Nome comercial ou princípio ativo').waitFor({timeout:45000});
 const canonical=toRetard?'DONAREN RETARD':'DONAREN',strength=toRetard?'150':'50';
 await catalogSelect(p,canonical,toRetard?'101180601':'101180130',canonical,strength,true);
 const save=p.getByRole('button',{name:/^Salvar Alterações$/i});await save.click({timeout:35000});
}
async function openDetails(c,r){
 await enterRoute(c,'/saude/medicamentos/detalhes/?id='+encodeURIComponent(r.id),c.page.getByText(r.nome,{exact:true}).first());
}
async function switchPerson(c,from,to){
 await go(c,'/');let b=c.page.getByRole('button',{name:new RegExp(from)});
 if(!(await b.first().isVisible()))b=c.page.getByRole('button',{name:/Trocar pessoa/i});
 await b.first().click();await c.page.getByRole('button',{name:new RegExp(to)}).last().click();
}
async function closeClient(c){if(!c)return;try{await c.ctx.close()}catch{}}
async function cleanup(){
 // Close local clients before deleting only exact rows of new legacy QA accounts.
 // Protected Premium rows are not forced through REST deletion.
 for(const acc of accounts){
  try{
   const e=await enrollment(acc);if(e?.state==='legacy'){
    const meds=await list(acc,'medicamentos');
    for(const row of meds){a.ok(acc.persons.some(p=>p.id===row.person_id),'foreign person in QA cleanup');await req('/rest/v1/medicamentos?id=eq.'+row.id+'&user_id=eq.'+acc.id+'&person_id=eq.'+row.person_id,{method:'DELETE',token:acc.token,prefer:'return=minimal'})}
    for(const p of acc.persons)await req('/rest/v1/persons?id=eq.'+p.id+'&user_id=eq.'+acc.id,{method:'DELETE',token:acc.token,prefer:'return=minimal'});
    const leftM=await list(acc,'medicamentos'),leftP=await list(acc,'persons');record('QA_LEGACY_CLEANUP_'+acc.label,{remainingMedications:leftM.length,remainingPersons:leftP.length});a.equal(leftM.length+leftP.length,0)
   }else record('QA_PROTECTED_HISTORY_RETAINED_'+acc.label,{state:e?.state||'unknown'});
  }catch(e){record('QA_CLEANUP_HOLD_'+acc.label,{reason:scrub(e.message)})}
  try{await req('/auth/v1/logout?scope=global',{method:'POST',token:acc.token});record('QA_SESSION_REVOKED_'+acc.label)}catch(e){record('QA_REVOKE_HOLD_'+acc.label,{reason:scrub(e.message)})}
 }
}
(async()=>{
 let A,B,A1,B1,A2,manual,chosen,edited;let success=false;
 try{
  server=startServer();await new Promise((res,rej)=>server.listen(8371,'127.0.0.1',res).on('error',rej));
  android=await attachAndroid();web=await launchWeb(path.join(temp,'vault-qa-profile-A'));
  // First let each untouched app perform its own startup/auth redirect.
  for(const [name,client] of [['apk',android],['pwa',web]]){
   const p=client.page;const errors=[];p.on('pageerror',e=>{if(errors.length<4)errors.push(scrub(e.message))});
   const email=p.locator('input[type="email"][placeholder="seu@email.com"]');
   for(const route of ['/','/login','/login/','/login/index.html']){
    if(await email.isVisible().catch(()=>false))break;
    try{await go(client,route);await email.waitFor({timeout:18000})}catch{}
   }
   const diag=await p.evaluate(()=>({path:location.pathname,title:document.title,body:(document.body?.innerText||'').slice(0,350),inputs:[...document.querySelectorAll('input')].map(x=>({type:x.type,placeholder:x.placeholder})).slice(0,8)}));
   record('F01_PREAUTH_'+name.toUpperCase(),{...diag,errors});
   a.equal(await email.count(),1,name+' login email control absent');a.equal(await email.isVisible(),true,name+' login email control hidden');
   a.equal(await p.locator('input[type="password"]').isVisible(),true,name+' login password control absent');
  }
  record('QA_EXACT_RUNTIME_PREREQUISITE',{androidOrigin:android.origin,webOrigin:web.origin,androidVersion:adb('shell','getprop','ro.build.version.sdk')});
  const settings=(await req('/auth/v1/settings')).data;a.equal(settings.disable_signup,false);a.equal(settings.mailer_autoconfirm,true);
  A=await createAccount('A');B=await createAccount('B');A1=await person(A,'QA A1 '+run);B1=await person(B,'QA B1 '+run);
  a.equal((await enrollment(A)).state,'legacy');a.equal((await enrollment(B)).state,'legacy');
  await login(android,A);await login(web,A);await waitPerson(android,A,A1.id);await waitPerson(web,A,A1.id);
  record('QA_F02_PREREQUISITE_SESSION',{account:hash(A.id),person:hash(A1.id),authority:'legacy',runMarker:marker});
  // F02/F07 preserved in receipt 15839557827; do not re-run.
  stage='F03_CATALOG_CREATE';await createMedication(android,'DONAREN',{catalog:true});chosen=await ack(android,A,A1.id,'DONAREN','101180130');record('QA_F04_SOURCE_PREREQUISITE_ACK',{id:hash(chosen.id),snapshot:hash(chosen.catalog_snapshot),registration:'101180130'});
  await openDetails(android,chosen);await syncNow(web);chosen=await converge(A,chosen,'101180130',[android,web]);record('QA_F04_SOURCE_PREREQUISITE_CONVERGED',{id:hash(chosen.id),snapshot:hash(chosen.catalog_snapshot),registration:'101180130'});
  stage='F04_EDIT_PWA';await editReference(web,chosen,true);edited=await ack(web,A,A1.id,'DONAREN RETARD','101180601');a.equal(edited.id,chosen.id);a.notEqual(hash(edited.catalog_snapshot),hash(chosen.catalog_snapshot));record('F04_ORIGIN_REMOTE_ACK',{id:hash(edited.id),snapshot:hash(edited.catalog_snapshot)});await syncNow(android);edited=await converge(A,edited,'101180601',[web,android]);record('F04_REVERSE_SYNC_SAME_ID',{id:hash(edited.id),snapshot:hash(edited.catalog_snapshot),revision:edited.updated_at});
  stage='F05_RESTART';await closeClient(web);web=await launchWeb(path.join(temp,'vault-qa-profile-A'));await go(web,'/');await waitPerson(web,A,A1.id);
  adb('shell','am','force-stop','com.alefejohsefe.vault');adb('shell','monkey','-p','com.alefejohsefe.vault','-c','android.intent.category.LAUNCHER','1');android=await attachAndroid();await go(android,'/');await waitPerson(android,A,A1.id);await openDetails(android,edited);await openDetails(web,edited);edited=await converge(A,edited,'101180601',[android,web]);record('F05_BOTH_CLIENTS_REOPEN_EXACT',{id:hash(edited.id),snapshot:hash(edited.catalog_snapshot)});
  stage='F06_OFFLINE';
  try{const {offlineFeedback}=await createMedication(web,'QA OFFLINE '+run,{offlineBeforeSave:true});
   const feedback=await offlineFeedback;const d=await idb(web,A);a.ok(d,'offline IndexedDB unavailable');const local=d.meds.find(m=>m.nome==='QA OFFLINE '+run);
   a.equal((await remoteName(A,A1.id,'QA OFFLINE '+run)).length,0);
   if(local){a.equal(local.synced,false);a.ok(rowsFor(d,local.id).length>0);await web.page.reload({waitUntil:'domcontentloaded'});const d2=await idb(web,A);a.ok(d2.meds.some(m=>m.id===local.id)&&rowsFor(d2,local.id).length>0);await web.ctx.setOffline(false);await syncNow(web);const off=await ack(web,A,A1.id,'QA OFFLINE '+run,null);a.equal(off.id,local.id);await syncNow(android);await peer(android,A,off);record('F06_OFFLINE_DURABLE_ACK',{id:hash(off.id)})}
   else{
    const pending=d.queue.filter(q=>q.table==='medicamentos'&&q.payload?.nome==='QA OFFLINE '+run);
    a.equal(pending.length,0,'blocked operation left a medication intent');
    const online=await web.page.evaluate(()=>navigator.onLine);a.equal(online,false);
    record('QA_F06_FEEDBACK_OBSERVED',{feedback:feedback===null?null:scrub(feedback),online,local:false,remote:false,pending:pending.length});
    a.ok(feedback,'no visible submission error while offline');
    a.match(feedback.toLowerCase(),/sem conexão|offline|não foi possível|conexão|autoridade/);
    record('F06_EXPLICIT_OFFLINE_BLOCK');
   }
  }finally{await web.ctx.setOffline(false)}
  stage='F08_SCOPE';A2=await person(A,'QA A2 '+run);await syncNow(web);await waitPerson(web,A,A2.id);await switchPerson(web,A1.name,A2.name);await go(web,'/saude/medicamentos/');await pause(1500);a.equal(await web.page.getByText(edited.nome,{exact:true}).count(),0);await switchPerson(web,A2.name,A1.name);await openDetails(web,edited);
  const foreignRead=(await req('/rest/v1/medicamentos?select=id&id=eq.'+edited.id,{token:B.token})).data;a.deepEqual(foreignRead,[]);
  const denied=await req('/rest/v1/medicamentos?id=eq.'+edited.id+'&user_id=eq.'+A.id,{method:'PATCH',token:A.token,body:{person_id:B1.id},prefer:'return=representation',allowed:[403,400]});a.ok([403,400].includes(denied.status),'cross-owner person reassignment unexpectedly accepted');
  other=await launchWeb(path.join(temp,'vault-qa-profile-B'));await login(other,B);await waitPerson(other,B,B1.id);await go(other,'/saude/medicamentos/detalhes/?id='+edited.id);await pause(2000);a.equal(await other.page.getByText(edited.nome,{exact:true}).count(),0);
  record('F08_ACCOUNT_AND_PERSON_ISOLATION',{crossAccountRead:0,crossOwnerPersonWrite:denied.status});
  stage='F09_RECONCILE_LEGACY';edited=await converge(A,edited,'101180601',[android,web]);const ra=await list(A,'medicamentos');a.ok(ra.every(r=>r.user_id===A.id&&r.person_id===A1.id));for(const c of [android,web]){const d=await idb(c,A);for(const r of ra)a.ok(d.meds.some(l=>l.id===r.id&&l.synced===true&&hash(projection(l))===hash(projection(r)))&&!rowsFor(d,r.id).length)}
  record('F09_LEGACY_REAL_RECONCILED',{count:ra.length,hash:hash(ra.map(projection).sort((a,b)=>a.id.localeCompare(b.id)))});
  // The actual Premium operator enrollment is a separate mandatory gate. This
  // run does not fabricate preparation, freeze, recovery receipts or authority.
  record('HOLD_PREMIUM_ENROLLMENT_REQUIRED',{legacyActualSync:true});success=true;
 }catch(e){record('HOLD',{stage,reason:scrub(e.message)});process.exitCode=1}
 finally{
  await closeClient(other);await closeClient(web);try{adb('shell','am','force-stop','com.alefejohsefe.vault')}catch{}
  try{await cleanup()}catch(e){record('QA_CLEANUP_HOLD',{reason:scrub(e.message)});process.exitCode=1}
  if(server)await new Promise(r=>server.close(r));save({legacyCompleted:success,premiumCompleted:false,releaseAuthorized:false});process.exitCode=success?2:(process.exitCode||1);
 }
})().catch(e=>{console.error('HOLD '+stage+' '+scrub(e.message));process.exitCode=1});
