'use strict';
// PERF11 source-matched historical comparison. Synthetic data only, no production
// network, no actual clinical action, no restored old writer in the application.
const assert=require('node:assert/strict'),path=require('node:path'),Module=require('node:module'),{execFileSync}=require('node:child_process'),{performance}=require('node:perf_hooks');
const PRE='40640ba53b4a94791e922ecf3d3d2cc9c510d4c7',BASE='814a0e32818fecad3e5bd45e50dd1fa83939a57b';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:12*1024*1024,stdio:['ignore','pipe','ignore']});
function stats(values){const s=[...values].sort((a,b)=>a-b);return {n:s.length,p50:s[Math.ceil(s.length*.5)-1],p95:s[Math.ceil(s.length*.95)-1],min:s[0],max:s.at(-1)};}
async function worker(ref,latency){
 require('fake-indexeddb/auto');const ts=require('typescript');
 const uid='90000000-0000-4000-8000-000000000001',pid='90000000-0000-4000-8000-000000000002',mid='90000000-0000-4000-8000-000000000003';
 const kv=new Map();global.window=new EventTarget();window.localStorage={getItem:k=>kv.get(k)??null,setItem:(k,v)=>kv.set(k,String(v)),removeItem:k=>kv.delete(k)};
 global.localStorage=window.localStorage;global.document=Object.assign(new EventTarget(),{visibilityState:'visible'});Object.defineProperty(global,'navigator',{value:{onLine:true},configurable:true});
 global.fetch=async()=>{throw Error('PERF11 network prohibited');};
 let sample=null;
 async function measured(name,fn){const started=performance.now();try{return await fn();}finally{if(sample){sample[name+'Ms']=(sample[name+'Ms']??0)+performance.now()-started;sample[name+'Calls']=(sample[name+'Calls']??0)+1;}}}
 const pause=()=>latency?new Promise(resolve=>setTimeout(resolve,latency)):Promise.resolve();
 const user={id:uid};
 const token='synthetic-perf11';
 const supabase={auth:{getSession:()=>measured('localSession',async()=>({data:{session:{user,access_token:token}},error:null})),getUser:jwt=>measured('remoteAuth',async()=>{if(jwt!==undefined)assert.equal(jwt,token);await pause();return {data:{user},error:null};}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},rpc:(name)=>{
  const run=()=>measured('enrollmentRpc',async()=>{assert.equal(name,'vault_macro02_read_enrollment_r5');await pause();return {data:{format:'macro02-enrollment-r3',account_id:uid,state:'legacy',epoch:null,minimum_protocol:3,generation:0},error:null};});
  // Historical versions await the builder directly; candidate pins the exact
  // bearer. Both use the identical synthetic network delay and result.
  return {then:(resolve,reject)=>run().then(resolve,reject),setHeader:(key,value)=>{assert.equal(key,'Authorization');assert.equal(value,'Bearer '+token);return run();}};
 }};
 const modules=new Map(),sources=new Map();
 function source(file){if(!sources.has(file)){let value;try{value=git('show',ref+':'+file);}catch{value=null;}sources.set(file,value);}return sources.get(file);}
 function resolve(name,from){const base=name.startsWith('@/')?name.slice(2):path.posix.normalize(path.posix.join(path.posix.dirname(from),name));for(const p of (/\.(?:ts|tsx|js|mjs|cjs)$/.test(base)?[base]:[base+'.ts',base+'.tsx',base+'/index.ts',base+'.js',base+'.mjs',base+'/index.js']))if(source(p)!==null)return p;throw Error('PERF11 dependency unavailable: '+base);}
 function load(file){
  if(modules.has(file))return modules.get(file).exports;
  const content=source(file);if(content===null)throw Error('PERF11 missing source '+file);
  const m=new Module(path.resolve(file),module);m.filename=path.resolve(file);m.paths=Module._nodeModulePaths(path.dirname(m.filename));modules.set(file,m);
  m.require=name=>{
   if(name==='@/lib/supabase/client')return {supabase};
   if(name==='@/lib/supabase/local-auth')return {getLocalFirstAuthUser:()=>measured('localIdentity',async()=>({data:{user},error:null}))};
   if(name==='@/lib/supabase/storage')return {deleteFile:async()=>{throw Error('PERF11 storage prohibited');}};
   if(name.startsWith('@/')||name.startsWith('.'))return load(resolve(name,file));
   return require(name);
  };
  m._compile(ts.transpileModule(content,{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX}}).outputText,m.filename);
  if(file==='lib/sync/macro02-authority.ts'){const original=m.exports.prepareMacro02ClinicalWrite;m.exports.prepareMacro02ClinicalWrite=(...args)=>measured('authority',()=>original(...args));}
  if(file==='lib/sync/enfileirarOperacao.ts'){const original=m.exports.enfileirarOperacao;m.exports.enfileirarOperacao=(...args)=>measured('outbox',()=>original(...args));}
  return m.exports;
 }
 const {db}=load('lib/db/index.ts'),repo=load('lib/repositories/doseLogs.ts').doseLogsRepository;
 const sourceHasR5=source('lib/repositories/doseLogs.ts').includes('prepareMacro02ClinicalWrite');
 assert.equal(sourceHasR5,ref!==PRE);
 await db.open();
 try{
  const tx=db.transaction.bind(db);
  db.transaction=(...args)=>measured('transaction',()=>tx(...args));
  const day='2026-11-25',stamp=day+'T08:00:00Z';
  await db.persons.put({id:pid,user_id:uid,name:'Synthetic fixture'});
  const seed={id:mid,user_id:uid,person_id:pid,nome:'Synthetic fixture',dosagem:'Synthetic',status:'ativo',tipo_uso:'continuo',estoque_quantidade:100,estoque_unidade_medida:'comprimido',estoque_unidade_por_dose:1,created_at:stamp,updated_at:stamp,synced:true};
  await db.medicamentos.put(seed);
  // A single warm-up is excluded from reported samples, not from validation.
  const samples=[];
  for(let i=0;i<21;i++){
   const hour='08:'+String(i).padStart(2,'0'),input={personId:pid,medicamentoId:mid,data:day,horario:hour,status:'taken',quantidade:1,tomadoEm:day+'T'+hour+':00Z',requireRegisteredStock:true};
   sample={localSessionMs:0,localSessionCalls:0,localIdentityMs:0,localIdentityCalls:0,remoteAuthMs:0,remoteAuthCalls:0,enrollmentRpcMs:0,enrollmentRpcCalls:0,authorityMs:0,authorityCalls:0,transactionMs:0,transactionCalls:0,outboxMs:0,outboxCalls:0};
   const start=performance.now(),id=await repo.setStatus(input);sample.actionToCommitMs=performance.now()-start;
   const read=performance.now(),[dose,med,queue]=await Promise.all([db.doseLogs.get(id),db.medicamentos.get(mid),db.syncQueue.toArray()]);
   sample.verificationReadMs=performance.now()-read;sample.pendingRows=queue.length;
   assert(dose&&dose.user_id===uid&&dose.person_id===pid&&dose.medicamento_id===mid&&dose.tomado_em);assert.equal(med.estoque_quantidade,99-i);
   assert(queue.some(q=>q.table==='doseLogs'&&q.payload.id===id&&q.payload.user_id===uid));
   assert(queue.some(q=>q.table==='medicamentos'&&q.payload.id===mid&&q.payload.user_id===uid));
   if(i>0)samples.push(sample);sample=null;
  }
  assert.equal(await db.doseLogs.count(),21);
  return {ref,latencyMs:latency,authority:sourceHasR5?'R5 legacy enrollment':'pre-Macro02',samples,metrics:Object.fromEntries(Object.keys(samples[0]).map(k=>[k,stats(samples.map(s=>s[k]))]))};
 }finally{await db.delete();}
}
async function main(){
 if(process.argv[2]==='--worker'){const result=await worker(process.argv[3],Number(process.argv[4]));process.stdout.write('\nPERF11_WORKER='+JSON.stringify(result)+'\n');return;}
 const fs=require('node:fs'),output=process.argv[2]||'artifacts/xxi/perf11-history.json',head=git('rev-parse','HEAD').trim();
 const runs=[];for(const latency of [0,30,80])for(const ref of [PRE,BASE,head]){
  const raw=execFileSync(process.execPath,[__filename,'--worker',ref,String(latency)],{encoding:'utf8',maxBuffer:16*1024*1024,timeout:180000});
  const line=raw.split('\n').find(l=>l.startsWith('PERF11_WORKER='));assert(line);const result=JSON.parse(line.slice('PERF11_WORKER='.length));runs.push(result);
  console.log('PERF11 matched source',ref,latency,JSON.stringify(result.metrics));
 }
 const result={historicalSha:PRE,baselineSha:BASE,candidateSha:head,synthetic:true,networkDisabled:true,remoteAckMeasured:false,physicalDeviceMeasured:false,projectionMeasured:false,scope:'same legacy-compatible single local record+stock confirmation, actual historical repository/DB/outbox source, fake IndexedDB and current runner dependencies; synthetic remote auth and enrollment delays; one excluded warmup and 20 samples per version/delay',limitations:'Timings are nested (authority contains auth/RPC, transaction contains outbox). No server ACK, actual network, Premium writer equivalence, Android storage latency, UI projection or causation of physical latency is inferred. No timing threshold or automatic performance approval.',runs};
 // Preserve all nine raw cells even when the new material-improvement
 // criterion fails. No replacement or removal of unfavorable measurements.
 const comparisons=[30,80].map(latency=>{
  const baseline=runs.find(x=>x.ref===BASE&&x.latencyMs===latency).metrics;
  const candidate=runs.find(x=>x.ref===head&&x.latencyMs===latency).metrics;
  const improvement=key=>1-candidate.actionToCommitMs[key]/baseline.actionToCommitMs[key];
  return {latencyMs:latency,p50Improvement:improvement('p50'),p95Improvement:improvement('p95'),baselineRemoteCalls:baseline.remoteAuthCalls.p50+baseline.enrollmentRpcCalls.p50,candidateRemoteCalls:candidate.remoteAuthCalls.p50+candidate.enrollmentRpcCalls.p50};
 });
 result.materialRecovery={criterion:'At both 30 and 80 ms synthetic link delays: >=25% lower action-to-local-commit P50 and P95 vs B2415, exactly two server requests vs three. Not physical or Premium certification.',comparisons,pass:comparisons.every(c=>c.p50Improvement>=.25&&c.p95Improvement>=.25&&c.baselineRemoteCalls===3&&c.candidateRemoteCalls===2)};
 fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n');
 console.log('PERF11 material recovery',JSON.stringify(result.materialRecovery));
 if(!result.materialRecovery.pass)throw Error('PERF11 material recovery gate failed; preserve all nine measurements');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
