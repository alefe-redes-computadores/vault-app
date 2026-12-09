#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process'),Module=require('node:module');
const ts=require(process.env.VAULT_TYPESCRIPT||'typescript'),root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'macro02-atomic-'));
const args=['--strict','--esModuleInterop','--skipLibCheck','--target','ES2022','--module','commonjs','--moduleResolution','node','--outDir',dir,...fs.readdirSync(path.join(root,'lib/dose-premium')).filter(f=>f.endsWith('.ts')).map(f=>path.join(root,'lib/dose-premium',f))];
const tsc=process.env.VAULT_TSC_JS||path.join(root,'node_modules/typescript/lib/tsc.js');assert.equal(cp.spawnSync(fs.existsSync(tsc)?process.execPath:'tsc',fs.existsSync(tsc)?[tsc,...args]:args,{stdio:'inherit'}).status,0);
const atomic=require(path.join(dir,'atomic-envelope.js')),hist=require(path.join(dir,'historical-unit.js'));
const u='u',p='p',medId='m',cycle='11111111-1111-4111-8111-111111111111',op1='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',op2='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',t0='2026-11-25T08:00:00Z',t1='2026-11-25T09:00:00Z',t2='2026-11-25T10:00:00Z',scope={user_id:u,person_id:p,medicationId:medId};
const stock=balance=>({...scope,balance,basis:cycle,unit:'ml'});
const dose=(id,t)=>({id,user_id:u,person_id:p,medicamento_id:medId,data:'2026-11-25',horario:id==='d1'?'08:00':'09:00',quantidade:5,...hist.declareDoseUnit('drop','declared'),tomado_em:t,ignorado_em:null,dose_kind:'scheduled',created_at:t,updated_at:t,estoque_movimento:{state:'applied',receipt:{...scope,doseId:id,basis:cycle,unit:'ml',amount:.25,appliedAt:t}}});
const d1=dose('d1',t1),d2=dose('d2',t2);
const intent=(id,after,before,post,rev,prevRev,predecessor,sequence)=>({version:1,operationId:id,previous:null,after,stockBefore:stock(before),stockAfter:stock(post),stockRevisionBefore:prevRev,stockRevisionAfter:rev,stockReferenceAfter:'2026-11-25',delta:.25,predecessor,sequence});
const a=intent(op1,d1,12,11.75,t1,t0,null,1),b=intent(op2,d2,11.75,11.5,t2,t1,op1,2);
const item=(i,n)=>({id:n,table:'doseLogs',operation:'update',chave:atomic.atomicQueueKey(i),updated_at:i.stockRevisionAfter,payload:{...i.after,macro02_atomic:i}});
const i1=item(a,1),i2=item(b,2),ack=i=>({version:1,operationId:i.operationId,dose:i.after,stock:i.stockAfter,stockRevision:i.stockRevisionAfter,stockReference:i.stockReferenceAfter,deleted:false});
let state,account,calls,response,depth=0,count=0,authEvents,afterRpc,beforeLocalAuth,beforeQueueDelete;const epoch='11111111-1111-4111-8111-111111111111';
const copy=x=>structuredClone(x);
const reset=()=>{state={queue:new Map([[1,copy(i1)],[2,copy(i2)]]),dose:new Map([['d1',copy(d1)],['d2',copy(d2)]]),med:{id:medId,user_id:u,person_id:p,estoque_ciclo_id:cycle,estoque_unidade_medida:'ml',estoque_quantidade:11.5,updated_at:t2,synced:false},person:{id:p,user_id:u}};account=u;calls=0;response={data:ack(a),error:null};authEvents=null;afterRpc=null;beforeLocalAuth=null;beforeQueueDelete=null;};
function queueWhere(index) {
 return {equals(key) {
  const matches = () => [...state.queue.values()].filter(row => Array.isArray(key)
   ? [row.payload.user_id,row.payload.person_id,row.payload[index.includes('payload.medicamento_id')?'medicamento_id':'id']].every((value,i)=>value===key[i])
   : row[index]===key);
  return {and:predicate=>({toArray:async()=>matches().filter(predicate).map(copy)}),first:async()=>copy(matches()[0])};
 }};
}
const db={persons:{get:async id=>id===p?copy(state.person):undefined},syncQueue:{toArray:async()=>[...state.queue.values()].map(copy),get:async id=>copy(state.queue.get(id)),where:queueWhere,delete:async id=>{assert(depth);if(beforeQueueDelete)beforeQueueDelete();state.queue.delete(id);}},doseLogs:{get:async id=>copy(state.dose.get(id)),update:async(id,patch)=>{assert(depth);state.dose.set(id,{...state.dose.get(id),...patch});}},medicamentos:{get:async id=>id===medId?copy(state.med):undefined,update:async(id,patch)=>{assert(depth);Object.assign(state.med,patch);}},transaction:async(...args)=>{const backup=copy(state);depth++;try{return await args.at(-1)()}catch(e){state=backup;throw e;}finally{depth--;}}};
const {createServer}=require('node:http'),{once}=require('node:events'),{createClient}=require('@supabase/supabase-js');
const deadlineMod=new Module(path.join(root,'lib/sync/pull-request-deadline.ts'),module);deadlineMod._compile(ts.transpileModule(fs.readFileSync(deadlineMod.id,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,deadlineMod.id);
let httpClient=null, measureAuth=null, measureRpc=null;
const filename=path.join(root,'lib/sync/macro02-atomic.ts'),mod=new Module(filename,module);mod.require=name=>{if(name==='@/lib/sync/medication-chain'){const file=path.join(root,'lib/sync/medication-chain.ts'),child=new Module(file,mod);child.require=mod.require;child._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return child.exports;}if(name==='@/lib/sync/pull-request-deadline')return {runSyncWriteWithDeadline:fn=>deadlineMod.exports.runSyncWriteWithDeadline(fn,800)};if(name.startsWith('@/lib/dose-premium/'))return require(path.join(dir,name.split('/').at(-1)+'.js'));if(name==='@/lib/db')return{db};if(name==='@/lib/supabase/local-auth')return{getLocalFirstAuthUser:async()=>{if(beforeLocalAuth)beforeLocalAuth();return {data:{user:{id:account}},error:null};}};if(name==='@/lib/supabase/client')return{supabase:{auth:{getUser:async()=>{if(measureAuth)await measureAuth();return {data:{user:{id:account}},error:null};},onAuthStateChange:cb=>{authEvents=cb;return {data:{subscription:{unsubscribe:()=>{authEvents=null;}}}};}},rpc:(name,args)=>{if(httpClient)return httpClient.rpc(name,args);const run=async()=>{if(measureRpc)await measureRpc();calls++;assert.ok(['vault_macro02_commit_dose','vault_macro02_commit_atomic_r5'].includes(name));if(name==='vault_macro02_commit_atomic_r5')assert.equal(args.p_epoch,epoch);assert.equal(args.p_intent.operationId,op1);if(afterRpc)afterRpc();if(response instanceof Error)throw response;return response;};return name==='vault_macro02_commit_atomic_r5'?{abortSignal:signal=>{assert(signal instanceof AbortSignal);return run();}}:run();}}};throw Error(name);};mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);const x=mod.exports;
const check=async(name,fn)=>{await fn();count++;console.log('PASS '+name);};
(async()=>{
 await check('real adapter blocks successor before head',async()=>{reset();assert.equal(await x.pendingAtomicPredecessor(i1),false);assert.equal(await x.pendingAtomicPredecessor(i2),true);});
 await check('scoped indexed read still rejects a matching envelope on a wrong table',async()=>{
  reset();state.queue.get(2).table='documents';
  await assert.rejects(x.pendingAtomicPredecessor(i1),/Identidade da intenção divergente/);
  assert.equal(state.queue.size,2);
 });
 await check('one RPC receives exact scoped immutable intention',async()=>{reset();assert.deepEqual(await x.sendMacro02Atomic(i1,u),ack(a));assert.equal(calls,1);assert.equal(state.queue.size,2);});
 await check('missing RPC retains intention and never falls back',async()=>{reset();response={data:null,error:{message:'unknown function'}};await assert.rejects(x.sendMacro02Atomic(i1,u),/aguardam sincronização/);assert.equal(state.queue.size,2);assert.equal(calls,1);});
 await check('ID-only ACK is not proof',async()=>{reset();response={data:{id:'d1'},error:null};await assert.rejects(x.sendMacro02Atomic(i1,u),/não confirmados/);});
 await check('R5 exact receipt accepts only original scoped request',async()=>{reset();const item={...i1,payload:{...i1.payload,macro02_epoch:epoch}};assert.deepEqual(await x.sendMacro02AtomicR5(item,u),ack(a));assert.equal(calls,1);assert.equal(authEvents,null);assert.equal(state.queue.size,2);});
 await check('R5 null, HTML, empty or malformed successful receipt is uncertain and preserves the same queue',async()=>{for(const data of [null,'','<html>synthetic</html>',{id:'d1'}, {...ack(a),stock:stock(99)}]){reset();response={data,error:null};const before=copy(state);const item={...i1,payload:{...i1.payload,macro02_epoch:epoch}};await assert.rejects(x.sendMacro02AtomicR5(item,u),/^Error: M02_R5_ATOMIC_ACK$/);assert.deepEqual(state,before);assert.equal(calls,1);assert.equal(authEvents,null);}});
 await check('R5 transport rejection does not disclose payload and does not consume queue',async()=>{for(const failure of [new Error('fixture private transport detail'),{data:null,error:{message:'fixture private server detail'},status:502}]){reset();response=failure;const before=copy(state);await assert.rejects(x.sendMacro02AtomicR5({...i1,payload:{...i1.payload,macro02_epoch:epoch}},u),/^Error: M02_R5_ATOMIC_REMOTE_UNAVAILABLE$/);assert.deepEqual(state,before);assert.equal(calls,1);}});
 await check('R5 identity changes during response never acknowledge the operation',async()=>{reset();afterRpc=()=>{account='other';authEvents('SIGNED_OUT');};const before=copy(state);await assert.rejects(x.sendMacro02AtomicR5({...i1,payload:{...i1.payload,macro02_epoch:epoch}},u),/^Error: M02_R5_ATOMIC_ACCOUNT_CHANGED$/);assert.deepEqual(state,before);assert.equal(calls,1);});
 await check('R5 continuous transport and finalization uses two live user proofs and preserves later chain',async()=>{
  reset();const item={...i1,payload:{...i1.payload,macro02_epoch:epoch}};state.queue.set(1,copy(item));let authCount=0;measureAuth=async()=>{authCount++;};
  try{assert.equal(await x.sendAndFinalizeMacro02AtomicR5(item,u),true);assert.equal(authCount,2);assert.equal(calls,1);assert.equal(state.queue.size,1);assert.equal(state.med.synced,false);assert.equal(state.dose.get('d1').synced,true);assert.equal(authEvents,null);}finally{measureAuth=null;}
 });
 await check('R5 continuous guard rejects even same-user return between receipt and local CAS',async()=>{
  reset();const item={...i1,payload:{...i1.payload,macro02_epoch:epoch}};state.queue.set(1,copy(item));const before=copy(state);
  beforeLocalAuth=()=>{assert.equal(typeof authEvents,'function');authEvents('SIGNED_OUT');authEvents('SIGNED_IN');};
  await assert.rejects(x.sendAndFinalizeMacro02AtomicR5(item,u),/M02_R5_ATOMIC_ACCOUNT_CHANGED/);
  assert.deepEqual(state,before);assert.equal(authEvents,null);
 });
 await check('R5 session change during durable local finalization rolls back queue and sync marks',async()=>{
  reset();const item={...i1,payload:{...i1.payload,macro02_epoch:epoch}};state.queue.set(1,copy(item));const before=copy(state);
  beforeQueueDelete=()=>{assert.equal(typeof authEvents,'function');authEvents('TOKEN_REFRESHED');};
  await assert.rejects(x.sendAndFinalizeMacro02AtomicR5(item,u),/M02_R5_ATOMIC_ACCOUNT_CHANGED/);
  assert.deepEqual(state,before);assert.equal(authEvents,null);
 });
 await check('R5 independent finalization still verifies live identity',async()=>{
  reset();const item={...i1,payload:{...i1.payload,macro02_epoch:epoch}};state.queue.set(1,copy(item));let authCount=0;measureAuth=async()=>{authCount++;};account='foreign';const before=copy(state);
  try{await assert.rejects(x.finalizeMacro02AtomicR5(item,ack(a)),/M02_R5_ATOMIC_AUTH/);assert.equal(authCount,1);assert.deepEqual(state,before);assert.equal(authEvents,null);}finally{measureAuth=null;}
 });
 await check('R5 continuous path does not finalize uncertain receipt',async()=>{
  reset();const item={...i1,payload:{...i1.payload,macro02_epoch:epoch}};state.queue.set(1,copy(item));const before=copy(state);response={data:null,error:null};
  await assert.rejects(x.sendAndFinalizeMacro02AtomicR5(item,u),/M02_R5_ATOMIC_ACK/);assert.deepEqual(state,before);assert.equal(authEvents,null);
 });
 await check('R5 lost ACK retry reuses immutable intent and exact operation ID',async()=>{reset();const item={...i1,payload:{...i1.payload,macro02_epoch:epoch}};response={data:null,error:null};await assert.rejects(x.sendMacro02AtomicR5(item,u),/M02_R5_ATOMIC_ACK/);response={data:ack(a),error:null};assert.deepEqual(await x.sendMacro02AtomicR5(item,u),ack(a));assert.equal(calls,2);assert.equal(state.queue.size,2);});
 await check('R5 real SDK HTTP faults and lost ACK retain immutable queue until exact replay receipt',async()=>{
  reset();const item={...i1,payload:{...i1.payload,macro02_epoch:epoch}},before=copy(state),seen=[];
  let mode='204',commits=0,ledger=null;
  const server=createServer(async(req,res)=>{try{
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   const body=JSON.parse(Buffer.concat(chunks).toString());seen.push(body);
   assert.equal(req.method,'POST');assert.equal(req.url,'/rest/v1/rpc/vault_macro02_commit_atomic_r5');assert.deepEqual(body,{p_epoch:epoch,p_intent:a});
   if(mode==='hang'||mode==='ok'){if(!ledger){ledger=ack(a);commits++;}if(mode==='hang')return;res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(ledger));return;}
   if(mode==='drop'){res.destroy();return;}
   if(mode==='html'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<html>fixture private content</html>');return;}
   if(mode==='invalid'){res.writeHead(200,{'Content-Type':'application/json'});res.end('{');return;}
   if(mode==='empty'){res.writeHead(200,{'Content-Type':'application/json'});res.end();return;}
   res.writeHead(Number(mode),{'Content-Type':'application/json'});res.end(mode==='204'?undefined:JSON.stringify({message:'fixture private content'}));
  }catch(error){res.destroy(error);}});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  try{
   httpClient=createClient('http://127.0.0.1:'+server.address().port,'synthetic-public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
   for(const fault of ['204','html','empty','invalid','401','403','404','409','429','500','502','503','drop','hang']){
    mode=fault;const start=Date.now();await assert.rejects(x.sendMacro02AtomicR5(item,u),/^(Error: )?M02_R5_ATOMIC_(ACK|REMOTE_UNAVAILABLE)$/);assert(Date.now()-start<5000,'network deadline must release write');assert.deepEqual(state,before);assert.equal(authEvents,null);
   }
   assert.equal(commits,1);mode='ok';assert.deepEqual(await x.sendMacro02AtomicR5(item,u),ack(a));assert.equal(commits,1);assert(seen.length>=15);for(const body of seen)assert.deepEqual(body,{p_epoch:epoch,p_intent:a});assert.deepEqual(state,before);
  }finally{httpClient=null;server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
 });
 await check('wrong stock, wrong person, changed unit or stale revision reject ACK',()=>{for(const patch of [{stock:stock(99)},{stock:{...a.stockAfter,person_id:'x'}},{dose:{...d1,unidade_dose:'ml'}},{stockRevision:t0},{deleted:true}])assert.throws(()=>atomic.assertAtomicAck(a,{...ack(a),...patch}));});
 await check('cross-account/patient RPC is blocked before network',async()=>{reset();await assert.rejects(x.sendMacro02Atomic(i1,'other'));state.person.user_id='other';await assert.rejects(x.sendMacro02Atomic(i1,u));assert.equal(calls,0);});
 await check('head ACK removes only head and does not mark later stock synced',async()=>{reset();assert.equal(await x.finalizeMacro02Atomic(i1,ack(a)),true);assert.equal(state.queue.size,1);assert.equal(state.med.synced,false);assert.equal(state.dose.get('d1').synced,true);assert.equal(state.dose.get('d2').synced,undefined);assert.equal(await x.pendingAtomicPredecessor(i2),false);});
 await check('last ACK confirms current balance and dose',async()=>{reset();await x.finalizeMacro02Atomic(i1,ack(a));assert.equal(await x.finalizeMacro02Atomic(i2,ack(b)),true);assert.equal(state.queue.size,0);assert.equal(state.med.synced,true);assert.equal(state.dose.get('d2').synced,true);});
 await check('scope change before finalize preserves queue',async()=>{reset();account='other';await assert.rejects(x.finalizeMacro02Atomic(i1,ack(a)));assert.equal(state.queue.size,2);});
 await check('updated payload cannot be finalized by stale ACK',async()=>{reset();state.queue.get(1).updated_at=t2;assert.equal(await x.finalizeMacro02Atomic(i1,ack(a)),false);assert.equal(state.queue.size,2);});
 await check('divergent balance rolls back dose sync mark',async()=>{reset();state.med.estoque_quantidade=99;await assert.rejects(x.finalizeMacro02Atomic(i1,ack(a)));assert.equal(state.queue.size,2);assert.equal(state.dose.get('d1').synced,undefined);});
 await check('tampered predecessor cannot be consumed',()=>{const bad={...b,predecessor:'cccccccc-cccc-4ccc-8ccc-cccccccccccc'};assert.throws(()=>atomic.medicationPending([i1,item(bad,2)],scope));});
 await check('historical totals only aggregate identical explicit units',()=>{const r=hist.summarizeHistoricalQuantities([d1,d2,{quantidade:1,...hist.declareDoseUnit('tablet','declared')},{quantidade:5}]);assert.equal(r.groups.length,2);assert.equal(r.unknown,1);assert.equal(r.complete,false);assert.equal(r.groups.find(g=>g.fields.unidade_dose==='drop').quantity,10);});
 await check('Dexie upgrade indexes persisted payloads without rewriting their contents',async()=>{
  require('fake-indexeddb/auto');
  const Dexie=require('dexie'), name='macro02-index-'+Date.now();
  const schema=fs.readFileSync(path.join(root,'lib/db/index.ts'),'utf8').match(/syncQueue: "(id, chave, table,[^"]+payload\.medicamento_id[^"]*)"/)[1];
  const old=new Dexie(name);old.version(61).stores({syncQueue:'id,chave'});
  const rows=[i1,i2,{...i2,id:3,table:'documents'},{...i2,id:4,payload:{...i2.payload,user_id:'foreign'}}];
  await old.syncQueue.bulkAdd(rows);old.close();
  const upgraded=new Dexie(name);upgraded.version(61).stores({syncQueue:'id,chave'});
  upgraded.version(62).stores({syncQueue:schema});
  try{
   assert.deepEqual(await upgraded.syncQueue.toArray(),rows);
   const index='[payload.user_id+payload.person_id+payload.medicamento_id]';
   const found=await upgraded.syncQueue.where(index).equals([u,p,medId]).toArray();
   assert.deepEqual(found.map(row=>row.id),[1,2,3]);
   assert.throws(()=>atomic.medicationPending(found,scope),/Identidade da intenção divergente/);
   if(process.env.VAULT_MACRO02_BENCHMARK==='1'){
    await upgraded.syncQueue.delete(3);
    await upgraded.syncQueue.bulkAdd(Array.from({length:10000},(_,n)=>({id:n+10,table:'documents',payload:{id:'other-'+n,user_id:u,person_id:p}})));
    const samples={scan:[],index:[]},key=[u,p,medId];
    const read={
     scan:()=>upgraded.syncQueue.toArray(),
     index:async()=>{
      const [meds,related]=await Promise.all([
       upgraded.syncQueue.where('[payload.user_id+payload.person_id+payload.id]').equals(key).and(r=>r.table==='medicamentos').toArray(),
       upgraded.syncQueue.where(index).equals(key).and(r=>r.table!=='medicamentos').toArray(),
      ]);
      return [...meds,...related];
     },
    };
    for(let sample=0;sample<27;sample++){
     for(const mode of sample%2?['index','scan']:['scan','index']){
      const start=performance.now();
      const chain=await upgraded.transaction('r',upgraded.syncQueue,async()=>atomic.medicationPending(await read[mode](),scope));
      assert.deepEqual(chain,[a,b]);
      if(sample>=3)samples[mode].push(performance.now()-start);
     }
    }
    console.log('MACRO02_DEXIE_BENCHMARK '+JSON.stringify(samples));
   }
  }finally{await upgraded.delete();}
 });
 await check('authority-only indexed read preserves complete classifier domain and rejects malformed protected scope',async()=>{
  require('fake-indexeddb/auto');
  const Dexie=require('dexie'), name='macro02-authority-index-'+Date.now();
  const schema=fs.readFileSync(path.join(root,'lib/db/index.ts'),'utf8').match(/syncQueue: "(id, chave, table,[^"]+payload\.medicamento_id[^"]*)"/)[1];
  const real=new Dexie(name);real.version(62).stores({syncQueue:schema});
  const {countMacro02Pending,MACRO02_AUTHORITY_TABLES}=require(path.join(dir,'authority-session.js'));
  const {countMacro02ActivePending,allowMacro02QueueR5}=require(path.join(dir,'cutover-active-queue-r5.js'));
  const filename=path.join(root,'lib/sync/macro02-authority-queue.ts'),h=new Module(filename,module);
  h.require=n=>n==='@/lib/db'?{db:real}:n==='@/lib/dose-premium/authority-session'?require(path.join(dir,'authority-session.js')):require(n);
  h._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
  const read=h.exports.readMacro02AuthorityQueue;
  const owner='00000000-0000-4000-8000-000000000101';
  const owned=row=>{
   const r=JSON.parse(JSON.stringify(row).replaceAll(JSON.stringify(u),JSON.stringify(owner)));
   r.payload.macro02_epoch=epoch;
   r.chave=atomic.atomicQueueKey(r.payload.macro02_atomic);
   return r;
  };
  const premium=owned(i1),second=owned(i2);
  const enrollment={format:'macro02-enrollment-r3',account_id:owner,state:'premium',epoch,minimum_protocol:3,generation:2};
  const sets=[
   [],
   [premium],
   [premium,second],
   [premium,{id:3,table:'medicamentos',payload:{id:'legacy',user_id:owner}}],
   [premium,{id:3,table:'renovacoes',payload:{macro02_metadata:{bad:true}}}],
   [premium,{id:3,table:'retiradas',payload:null}],
   [premium,{id:3,table:'doseLogs',payload:{user_id:'foreign',macro02_atomic:{bad:true}}}],
   [premium,{id:3,table:'doseLogs',payload:{user_id:owner,macro02_atomic:{bad:true},macro02_epoch:epoch}}],
   [premium,{id:3,table:'doseLogs',payload:{...second.payload,macro02_epoch:'foreign'}}],
  ];
  const irrelevant=[{id:90,table:'documents',payload:{macro02_metadata:{bad:true}}},{id:91,table:'settings',payload:null},{id:92,payload:{user_id:owner}},{id:93,table:['doseLogs'],payload:{}}];
  const assertEquivalent=async()=>{
   const all=await real.syncQueue.toArray(),indexed=await read();
   assert.deepEqual(indexed.map(x=>x.id).sort(),all.filter(x=>MACRO02_AUTHORITY_TABLES.includes(x.table)).map(x=>x.id).sort());
   assert.deepEqual(countMacro02Pending(indexed,owner),countMacro02Pending(all,owner));
   assert.deepEqual(countMacro02ActivePending(indexed,owner,epoch),countMacro02ActivePending(all,owner,epoch));
   assert.equal(allowMacro02QueueR5(enrollment,premium,indexed,owner),allowMacro02QueueR5(enrollment,premium,all,owner));
  };
  try{
   for(const rows of sets){await real.syncQueue.clear();await real.syncQueue.bulkAdd([...rows,...irrelevant]);await real.transaction('r',real.syncQueue,assertEquivalent);}
   await real.syncQueue.clear();await real.syncQueue.add(premium);
   await real.transaction('rw',real.syncQueue,async()=>{await real.syncQueue.add({id:4,table:'doseLogs',payload:{}});assert.equal(countMacro02ActivePending(await read(),owner,epoch).unclassified,1);await real.syncQueue.delete(4);});
   assert.equal(countMacro02ActivePending(await read(),owner,epoch).unclassified,0);
   if(process.env.VAULT_AUTHORITY_INDEX_BENCHMARK==='1'){
    const samples=[];
    for(const n of [0,10000]){
     if(n)await real.syncQueue.bulkAdd(Array.from({length:n},(_,i)=>({id:100+i,table:'documents',payload:{id:'unrelated-'+i,user_id:owner,person_id:p}})));
     const times={scan:[],index:[]};
     for(let i=0;i<27;i++)for(const mode of i%2?['index','scan']:['scan','index']){
      const start=performance.now();
      const result=await real.transaction('r',real.syncQueue,async()=>countMacro02ActivePending(await (mode==='index'?read():real.syncQueue.toArray()),owner,epoch));
      assert.deepEqual(result,{legacy:0,premium:1,unclassified:0});
      if(i>=3)times[mode].push(performance.now()-start);
     }
     const summary=v=>{const x=[...v].sort((a,b)=>a-b);return {n:x.length,p50:x[Math.ceil(.5*x.length)-1],p95:x[Math.ceil(.95*x.length)-1]};};
     samples.push({unrelated:n,scan:summary(times.scan),index:summary(times.index)});
    }
    console.log('XVIII_AUTHORITY_INDEX_BENCHMARK='+JSON.stringify(samples));
   }
  }finally{await real.delete();}
 });
 if(process.env.VAULT_MACRO02_BENCHMARK === '1'){
  const {performance}=require('node:perf_hooks'),{setTimeout:delay}=require('node:timers/promises');
  const scenarios=[];
  for(const [authMs,rpcMs,unrelated] of [[0,0,0],[0,0,10000],[10,20,0],[35,70,0]])for(const mode of ['separate','continuous']){
   const samples=[];
   for(let run=0;run<27;run++){
    reset();
    for(let n=0;n<unrelated;n++)state.queue.set(n+3,{id:n+3,table:'documents',payload:{id:'fixture-'+n,user_id:u}});
    const auth=[],rpc=[],item={...i1,payload:{...i1.payload,macro02_epoch:epoch}};
    state.queue.set(1,copy(item));
    const timed=async(ms,array)=>{const start=performance.now();if(ms)await delay(ms);array.push(performance.now()-start);};
    measureAuth=()=>timed(authMs,auth);measureRpc=()=>timed(rpcMs,rpc);
    const start=performance.now();
    assert.equal(await x.pendingAtomicPredecessor(item),false);
    const predecessor=performance.now();
    let received=null;
    if(mode==='separate'){
     const receipt=await x.sendMacro02AtomicR5(item,u);
     received=performance.now();
     assert.equal(await x.finalizeMacro02AtomicR5(item,receipt),true);
    }else assert.equal(await x.sendAndFinalizeMacro02AtomicR5(item,u),true);
    const end=performance.now();
    assert.equal(auth.length,mode==='separate'?3:2);assert.equal(rpc.length,1);
    measureAuth=null;measureRpc=null;
    if(run>=3)samples.push({predecessor:predecessor-start,transport:received===null?null:received-predecessor,finalize:received===null?null:end-received,total:end-start,auth,rpc});
   }
   const ordered=samples.map(x=>x.total).sort((a,b)=>a-b);
   const percentile=p=>ordered[Math.ceil(p*ordered.length)-1];
   scenarios.push({mode,authMs,rpcMs,unrelated,p50:percentile(.5),p95:percentile(.95),samples});
  }
  console.log('MACRO02_BENCHMARK '+JSON.stringify(scenarios));
 }
 console.log(`MACRO02_ATOMIC_TRANSPORT_DOUBLES_PASS=${count}`);
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
