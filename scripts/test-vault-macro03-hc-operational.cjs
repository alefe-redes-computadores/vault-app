'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),{test}=require('node:test');
require('fake-indexeddb/auto');const Dexie=require('dexie').default;
const root=path.resolve(__dirname,'..');
const A={user_id:'10000000-0000-4000-8000-000000000001',person_id:'10000000-0000-4000-8000-000000000002'};
const A2={user_id:A.user_id,person_id:'10000000-0000-4000-8000-000000000003'};
const B={user_id:'10000000-0000-4000-8000-000000000004',person_id:'10000000-0000-4000-8000-000000000005'};
function loadWith(stubs){const cache=new Map();function load(name){const file=path.resolve(root,name);if(cache.has(file))return cache.get(file);const mod={exports:{}};cache.set(file,mod.exports);const text=fs.readFileSync(file,'utf8');const js=ts.transpileModule(text,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 new Function('require','module','exports',js)(name=>{if(Object.hasOwn(stubs,name))return stubs[name];if(name.startsWith('@/'))return load(name.slice(2)+'.ts');if(name.startsWith('.'))return load(path.resolve(path.dirname(file),name)+'.ts');return require(name);},mod,mod.exports);cache.set(file,mod.exports);return mod.exports;}return load;}

test('operational import and foreground keep use durable receipt; loss of ACK, independent cache, changed head and source conflict',async()=>{
 const db=new Dexie('guardian-hc-operational-'+crypto.randomUUID());db.version(1).stores({persons:'id,user_id',health_devices:'id',registros_saude:'id,user_id,person_id',health_connect_connections:'id,user_id,person_id',health_connect_imports:'id,user_id,person_id,record_id',syncQueue:'id'});
 let uid=A.user_id,pin=null,granted=['peso','passos'];
 const bridge={bindDeviceScope:async({scopeToken})=>{if(pin&&pin!==scopeToken)throw Error('outro titular');pin=scopeToken;return {bound:true}},verifyDeviceScope:async({scopeToken})=>{if(pin!==scopeToken)throw Error('sem vínculo');return {bound:true}},status:async()=>({availability:'available',granted,scopeBindingVersion:1})};
 const load=loadWith({'@/lib/db':{db},'@/lib/supabase/local-auth':{getLocalFirstAuthUser:async()=>({data:{user:{id:uid}},error:null})},'@/lib/health-connect/bridge':{healthConnectBridge:bridge},'@/lib/sync/enfileirarOperacao':{enfileirarOperacao:async()=>{throw Error('generic writer reached');},solicitarProcessamentoSync:()=>{throw Error('generic dispatcher reached');}}});
 const repo=load('lib/repositories/healthConnect.ts'),normalize=load('lib/health-connect/normalize.ts').normalizeConnectRecord,auth=load('lib/health-connect/review-authority.ts');
 const cap={protocol:auth.HC_REVIEW_PROTOCOL,baseline:'a'.repeat(40),enabled:true},receipts=new Map(),heads=new Map(),requests=[];let lose=true,offline=false;
 const rpc={rpc:async(name,args)=>{
  if(offline)throw Error('offline');
  if(name==='vault_hc_review_heads')return {data:args.p_ids.map(id=>heads.get(id)).filter(Boolean),error:null};
  if(name==='vault_hc_review_read'){
   const receipt=receipts.get(args.p_case);
   if(!receipt)return {data:null,error:null};
   const active=receipt.case.facts.every(f=>JSON.stringify(f)===JSON.stringify(heads.get(f.id)));
   return {data:{status:'read',active,receipt},error:null};
  }
  assert.equal(name,'vault_hc_review_apply');const q=args.p_request,k=auth.healthReviewCaseKey(q.case),previous=receipts.get(k);
  requests.push(q.operation);
  if(previous?.operation===q.operation)return {data:{status:'retry',active:true,receipt:previous},error:null};
  assert.equal(q.expected,previous?.operation??null);
  assert.ok(q.case.facts.every(f=>JSON.stringify(f)===JSON.stringify(heads.get(f.id))));
  const receipt={version:1,operation:q.operation,expected:q.expected,caseKey:k,ordinal:(previous?.ordinal??0)+1,case:q.case,choice:q.choice};
  receipts.set(k,receipt);
  if(lose){lose=false;throw Error('ACK perdido');}
  return {data:{status:'applied',active:true,receipt},error:null};
 }};
 const lab={rpc,cap,baseline:cap.baseline};
 try{
  await db.open();await db.persons.bulkPut([A,A2,B].map(s=>({id:s.person_id,user_id:s.user_id})));
  const c=await repo.saveConnectConnection({person_id:A.person_id,types:['peso','passos'],device_ids:{},auto_sync:false},true);
  const now=new Date(Date.now()-3600000).toISOString(),raw={id:'external-one',type:'peso',origin:'com.sec.android.app.shealth',time:now,value:70,lastModified:now};
  const n=normalize(raw),manual={...A,id:crypto.randomUUID(),tipo:n.tipo,data:n.data,horario:n.horario,valor_medicao:n.valor_medicao,source:'manual'};
  await db.registros_saude.put(manual);heads.set(manual.id,auth.healthFactRef(A,manual,1));
  let result=await repo.importConnectRecords(c,[raw],undefined,lab);assert.equal(result.ambiguous,1);
  const key=JSON.stringify([A.user_id,A.person_id,n.source_record_id]);let pending=await db.health_connect_imports.get(key);
  assert.equal(pending.authority_required,true);assert.equal(pending.review.state,'pending');
  await assert.rejects(repo.resolveConnectOverlap(A.person_id,c.revision,key,'keep',manual.id),/autoridade durável/);
  await assert.rejects(repo.resolveConnectOverlap(A.person_id,c.revision,key,'distinct',undefined,lab),/CAS/);
  await assert.rejects(repo.resolveConnectOverlap(A.person_id,c.revision,key,'keep',manual.id,lab),/ACK perdido/);
  assert.equal((await db.health_connect_imports.get(key)).review.state,'pending');
  const intent=(await db.health_connect_imports.toArray()).find(x=>x.authority_intent).authority_intent;assert.equal(intent.ack,null);
  db.close();await db.open();
  result=await repo.resolveConnectOverlap(A.person_id,c.revision,key,'keep',manual.id,lab);assert.equal(result.kept,1);
  assert.equal(requests.length,2);assert.equal(requests[0],requests[1]);assert.equal(requests[0],intent.request.operation);
  assert.deepEqual(await db.registros_saude.get(manual.id),manual);assert.equal(await db.syncQueue.count(),0);
  await db.health_connect_imports.delete(key); // device without the original local source ledger
  result=await repo.importConnectRecords(c,[raw],undefined,lab);assert.equal(result.kept,1);assert.equal(requests.length,2);
  offline=true;result=await repo.importConnectRecords(c,[raw],undefined,lab);assert.equal(result.ambiguous,1);assert.equal(result.kept,0);offline=false;
  // ABA: identical values, newer revision, old receipt must not authorize.
  heads.set(manual.id,auth.healthFactRef(A,manual,3));
  result=await repo.importConnectRecords(c,[raw],undefined,lab);assert.equal(result.ambiguous,1);assert.equal(result.kept,0);
  result=await repo.resolveConnectOverlap(A.person_id,c.revision,key,'keep',manual.id,lab);assert.equal(result.kept,1);assert.equal(requests.length,3);assert.notEqual(requests[2],requests[1]);
  // Unversioned source conflict: retain the existing canonical fact without changing provider revision.
  const extRaw={...raw,id:'source-conflict',value:72,lastModified:undefined},en=normalize(extRaw);
  const external={...A,...en,id:crypto.randomUUID(),source:'health_connect',valor_numerico:69,valor_medicao:'69 kg'};
  await db.registros_saude.put(external);heads.set(external.id,auth.healthFactRef(A,external,1));
  const ekey=JSON.stringify([A.user_id,A.person_id,en.source_record_id]);
  result=await repo.importConnectRecords(c,[extRaw],undefined,lab);assert.equal(result.ambiguous,1);assert.equal((await db.health_connect_imports.get(ekey)).review.state,'source_conflict');
  granted=[];await assert.rejects(repo.resolveConnectOverlap(A.person_id,c.revision,ekey,'keep',external.id,lab),/Autorize/);granted=['peso','passos'];
  result=await repo.resolveConnectOverlap(A.person_id,c.revision,ekey,'keep',external.id,lab);assert.equal(result.kept,1);assert.deepEqual(await db.registros_saude.get(external.id),external);
  const ledger=await db.health_connect_imports.get(ekey);assert.equal(ledger.source_revision,undefined);assert.equal(ledger.record_id,external.id);
  result=await repo.importConnectRecords(c,[extRaw],undefined,lab);assert.equal(result.kept,1);
  const newRaw={...raw,id:'new-unrelated',time:new Date(Date.now()-86400000*2).toISOString()};
  await assert.rejects(repo.importConnectRecords(c,[newRaw],undefined,lab),/CAS/);
  assert.equal(await db.registros_saude.count(),2);assert.equal(await db.syncQueue.count(),0);
  uid=B.user_id;await assert.rejects(repo.importConnectRecords(c,[extRaw],undefined,lab));uid=A.user_id;
  assert.equal(auth.certifiedHealthConnectReviewRelease(),null);
 }finally{db.close();await db.delete();}
});
