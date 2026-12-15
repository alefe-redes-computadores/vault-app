'use strict';
// PERF11 source-matched historical comparison. Synthetic data only, no production
// network, no actual clinical action, no restored old writer in the application.
const assert=require('node:assert/strict'),path=require('node:path'),Module=require('node:module'),{execFileSync}=require('node:child_process'),{performance}=require('node:perf_hooks');
const PRE='40640ba53b4a94791e922ecf3d3d2cc9c510d4c7',BASE='814a0e32818fecad3e5bd45e50dd1fa83939a57b';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:12*1024*1024,stdio:['ignore','pipe','ignore']});
function stats(values){const s=[...values].sort((a,b)=>a-b);return {n:s.length,p50:s[Math.ceil(s.length*.5)-1],p95:s[Math.ceil(s.length*.95)-1],min:s[0],max:s.at(-1)};}
async function worker(ref,latency,mode='legacy'){
 require('fake-indexeddb/auto');const ts=require('typescript');
 const uid='90000000-0000-4000-8000-000000000001',pid='90000000-0000-4000-8000-000000000002',mid='90000000-0000-4000-8000-000000000003';
 const kv=new Map();global.window=new EventTarget();window.localStorage={getItem:k=>kv.get(k)??null,setItem:(k,v)=>kv.set(k,String(v)),removeItem:k=>kv.delete(k)};
 global.localStorage=window.localStorage;global.document=Object.assign(new EventTarget(),{visibilityState:'visible'});Object.defineProperty(global,'navigator',{value:{onLine:true},configurable:true});
 global.fetch=async()=>{throw Error('PERF11 network prohibited');};
 let sample=null;
 window.addEventListener('sync:process',()=>{if(sample&&Object.hasOwn(sample,'syncWakeCalls'))sample.syncWakeCalls++;});
 async function measured(name,fn){const started=performance.now();try{return await fn();}finally{if(sample){sample[name+'Ms']=(sample[name+'Ms']??0)+performance.now()-started;sample[name+'Calls']=(sample[name+'Calls']??0)+1;}}}
 const pause=()=>latency?new Promise(resolve=>setTimeout(resolve,latency)):Promise.resolve();
 const user={id:uid},premium=mode!=='legacy',epoch='90000000-0000-4000-8000-000000000004';
 const token='synthetic-perf11';
 const supabase={auth:{getSession:()=>measured('localSession',async()=>({data:{session:{user,access_token:token}},error:null})),getUser:jwt=>measured('remoteAuth',async()=>{if(jwt!==undefined)assert.equal(jwt,token);await pause();return {data:{user},error:null};}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},rpc:(name)=>{
  const run=()=>measured('enrollmentRpc',async()=>{assert.equal(name,'vault_macro02_read_enrollment_r5');await pause();return {data:{format:'macro02-enrollment-r3',account_id:uid,state:premium?'premium':'legacy',epoch:premium?epoch:null,minimum_protocol:3,generation:premium?2:0},error:null};});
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
  if(premium){
   // Synthetic verified-device marker and exact real repository. Each item
   // has an independent medication/cycle, avoiding invented historical
   // receipts. The real writer still performs every live queue/stock check.
   await db.table('macro02_device_enrollment').put({format:'macro02-device-r5',account_id:uid,epoch,generation:2,local_sha256:'a'.repeat(64),remote_sha256:'b'.repeat(64)});
   const count=mode==='premium-single'?1:8,iterations=mode==='premium-single'?21:11;
   const ids=Array.from({length:count},(_,i)=>'90000000-0000-4000-8000-'+String(100+i).padStart(12,'0'));
   const bases=Array.from({length:count},(_,i)=>'90000000-0000-4000-8000-'+String(200+i).padStart(12,'0'));
   const seeds=ids.map((id,i)=>({...seed,id,estoque_ciclo_id:bases[i],macro02_stock_managed:true}));
   const unit={unidade_dose:'tablet',unidade_dose_rotulo:null,fonte_unidade:'declared'};
   const inputs=ids.map(id=>({personId:pid,medicamentoId:id,data:day,horario:'08:01',status:'taken',quantidade:1,tomadoEm:day+'T08:01:00.000Z',requireRegisteredStock:true,automaticStock:true,onlyIfPending:true,expected:null,unit,adjustStock:true}));
   const samples=[];
   for(let i=0;i<iterations;i++){
    // Synthetic database reset OUTSIDE timing. No production data/network.
    await db.doseLogs.clear();await db.syncQueue.clear();await db.medicamentos.bulkPut(seeds);
    sample={syncWakeCalls:0,localSessionMs:0,localSessionCalls:0,localIdentityMs:0,localIdentityCalls:0,remoteAuthMs:0,remoteAuthCalls:0,enrollmentRpcMs:0,enrollmentRpcCalls:0,authorityMs:0,authorityCalls:0,transactionMs:0,transactionCalls:0,outboxMs:0,outboxCalls:0};
    const start=performance.now(),saved=[];
    if(count>1)await repo.assertCollectiveStock({user_id:uid,person_id:pid},inputs.map(x=>({medicationId:x.medicamentoId,actualAt:x.tomadoEm,quantity:x.quantidade,unit:x.unit})),new Date().toISOString());
    if(count>1&&typeof repo.prepareCollectiveStatusWave==='function'){
     for(let offset=0;offset<inputs.length;offset+=4){
      const wave=inputs.slice(offset,offset+4),tickets=await repo.prepareCollectiveStatusWave({user_id:uid,person_id:pid},wave);
      try{for(let j=0;j<wave.length;j++)saved.push(await repo.setStatus({...wave[j],collectivePreparation:tickets[j]}));}
      finally{repo.releaseCollectiveStatusWave(tickets);}
     }
    }else for(const input of inputs)saved.push(await repo.setStatus(input));
    sample.actionToCommitMs=performance.now()-start;
    const read=performance.now(),[doses,meds,queue]=await Promise.all([db.doseLogs.bulkGet(saved),db.medicamentos.bulkGet(ids),db.syncQueue.toArray()]);
    sample.verificationReadMs=performance.now()-read;sample.pendingRows=queue.length;
    assert.equal(queue.length,count);assert.equal(await db.doseLogs.count(),count);
    for(let j=0;j<count;j++){
     const dose=doses[j],med=meds[j],q=queue.find(q=>q.payload.id===saved[j]);
     assert(dose&&dose.user_id===uid&&dose.person_id===pid&&dose.medicamento_id===ids[j]&&dose.tomado_em&&dose.synced===false);
     assert.equal(med.estoque_quantidade,99);assert.equal(med.estoque_ciclo_id,bases[j]);
     assert(q&&q.payload.macro02_epoch===epoch&&q.payload.macro02_atomic&&q.payload.macro02_atomic.delta===1);
     assert.equal(dose.estoque_movimento.state,'applied');
    }
    if(i>0)samples.push(sample);sample=null;
   }
   return {ref,latencyMs:latency,mode,count,authority:'R5 Premium verified-device synthetic',samples,metrics:Object.fromEntries(Object.keys(samples[0]).map(k=>[k,stats(samples.map(s=>s[k]))]))};
  }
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
 if(process.argv[2]==='--worker'){const result=await worker(process.argv[3],Number(process.argv[4]),process.argv[5]||'legacy');process.stdout.write('\nPERF11_WORKER='+JSON.stringify(result)+'\n');return;}
 const fs=require('node:fs'),output=process.argv[2]||'artifacts/xxi/perf11-history.json',head=git('rev-parse','HEAD').trim();
 if(process.argv[2]==='--premium'){
  const prior='450b80972b8c1ad0577fba41a415ce7af590c275',file=process.argv[3]||'artifacts/xxi-perf11/perf11-premium.json';
  const result={baselineSha:BASE,priorCandidateSha:prior,candidateSha:head,synthetic:true,networkDisabled:true,remoteAckMeasured:false,physicalDeviceMeasured:false,projectionMeasured:false,scope:'real source-matched Premium repository/authority/IndexedDB outbox; single and explicit 8-occurrence batch incl stock preflight; independent medication cycles, 20 measured single / 10 measured batch samples per cell',limitations:'Local commit only. Independent medications avoid historical receipt recovery; same-medication chains and physical process lifecycle require separate browser/device tests. Overlapping authority times are summed, not elapsed wall time.',runs:[]};
  fs.mkdirSync(path.dirname(file),{recursive:true});
  for(const mode of ['premium-single','premium-wave'])for(const latency of [0,30,80])for(const ref of [BASE,prior,head]){
   const raw=execFileSync(process.execPath,[__filename,'--worker',ref,String(latency),mode],{encoding:'utf8',maxBuffer:16*1024*1024,timeout:180000});
   const line=raw.split('\n').find(l=>l.startsWith('PERF11_WORKER='));assert(line);const row=JSON.parse(line.slice('PERF11_WORKER='.length));result.runs.push(row);
   console.log('PERF11 Premium',mode,ref,latency,JSON.stringify(row.metrics));fs.writeFileSync(file,JSON.stringify(result,null,2)+'\n');
  }
  const get=(mode,ref,latency)=>result.runs.find(x=>x.ref===ref&&x.mode===mode&&x.latencyMs===latency).metrics;
  const compare=(mode,reference,latency)=>{
   const a=get(mode,reference,latency),b=get(mode,head,latency);
   return {mode,reference,latencyMs:latency,p50Improvement:1-b.actionToCommitMs.p50/a.actionToCommitMs.p50,p95Improvement:1-b.actionToCommitMs.p95/a.actionToCommitMs.p95,baselineRemoteCalls:a.remoteAuthCalls.p50+a.enrollmentRpcCalls.p50,candidateRemoteCalls:b.remoteAuthCalls.p50+b.enrollmentRpcCalls.p50};
  };
  const comparisons=[30,80].flatMap(latency=>[compare('premium-single',BASE,latency),compare('premium-wave',prior,latency)]);
  // Preserve the historical Phase F contract verbatim as evidence. Phase H
  // deliberately requires a stronger call-count contract: zero on *every*
  // measured local action, while historical latency thresholds stay intact.
  result.phaseFHistoricalExactCallGate={criterion:'Single: 3->2; wave: 18->6; historical exact call count (not the H target)',pass:comparisons.every(c=>c.mode==='premium-single'?c.baselineRemoteCalls===3&&c.candidateRemoteCalls===2:c.baselineRemoteCalls===18&&c.candidateRemoteCalls===6)};
  const phaseH=git('show',head+':lib/sync/macro02-authority.ts').includes('.prepareLocalWrite(');
  result.materialRecovery={criterion:phaseH?'H: same historical P50/P95 improvement floors (25% single, 50% wave), exact baseline 3/18, zero remote auth/RPC on every verified Premium local action; strict transport gates independent.':'F: single >=25%, 3->2; wave >=50%, 18->6',comparisons,pass:comparisons.every(c=>c.mode==='premium-single'?c.p50Improvement>=.25&&c.p95Improvement>=.25&&c.baselineRemoteCalls===3&&c.candidateRemoteCalls===(phaseH?0:2):c.p50Improvement>=.5&&c.p95Improvement>=.5&&c.baselineRemoteCalls===18&&c.candidateRemoteCalls===(phaseH?0:6))&&(!phaseH||result.runs.filter(x=>x.ref===head).every(x=>x.samples.every(s=>s.remoteAuthCalls===0&&s.enrollmentRpcCalls===0)))};
  result.syncWakeRecovery={criterion:'At 30 and 80 ms: retain one wake per individual, and at most two per eight-item batch at P50/P95; bounded fallback may increase counts and must be recorded.',rows:[30,80].map(latency=>({latencyMs:latency,baseline:get('premium-wave',BASE,latency).syncWakeCalls,prior:get('premium-wave',prior,latency).syncWakeCalls,candidate:get('premium-wave',head,latency).syncWakeCalls,single:get('premium-single',head,latency).syncWakeCalls}))};
  result.syncWakeRecovery.pass=result.syncWakeRecovery.rows.every(x=>x.candidate.p50<=2&&x.candidate.p95<=2&&x.single.p50===1&&x.single.p95===1);
  fs.writeFileSync(file,JSON.stringify(result,null,2)+'\n');console.log('PERF11 Premium material recovery',JSON.stringify(result.materialRecovery));console.log('PERF11 sync wake recovery',JSON.stringify(result.syncWakeRecovery));if(!result.materialRecovery.pass||!result.syncWakeRecovery.pass)throw Error('PERF11 Premium material or wake gate failed');return;
 }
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
