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

test('canonical import stages existing queue and preserves immutable intent across lost ACK, reload, stale ACK, tombstone and restore',async()=>{
 const db=new Dexie('guardian-hc-canonical-'+crypto.randomUUID());db.version(1).stores({persons:'id,user_id',health_devices:'id,user_id',registros_saude:'id,user_id,person_id',health_connect_connections:'id,user_id,person_id',health_connect_imports:'id,user_id,person_id,record_id',syncQueue:'id,chave'});
 let uid=A.user_id,pin=null,dispatch=0,granted=['peso'];
 const bridge={bindDeviceScope:async({scopeToken})=>{pin=scopeToken;return {bound:true}},verifyDeviceScope:async({scopeToken})=>{if(pin!==scopeToken)throw Error('outro titular');return {bound:true}},status:async()=>({availability:'available',granted,scopeBindingVersion:1})};
 const load=loadWith({'@/lib/db':{db},'@/lib/supabase/local-auth':{getLocalFirstAuthUser:async()=>({data:{user:{id:uid}},error:null})},'@/lib/health-connect/bridge':{healthConnectBridge:bridge},'@/lib/sync/enfileirarOperacao':{enfileirarOperacao:async()=>{throw Error('legacy upsert reached');},solicitarProcessamentoSync:()=>{dispatch++}}});
 const repo=load('lib/repositories/healthConnect.ts'),auth=load('lib/health-connect/review-authority.ts'),canonical=load('lib/health-connect/canonical-write.ts'),port=load('lib/repositories/healthCanonicalWrite.ts');
 const baseline='a'.repeat(40),cap={protocol:auth.HC_REVIEW_PROTOCOL,baseline,enabled:true},canonicalCap={protocol:canonical.HC_CANONICAL_PROTOCOL,baseline,enabled:true};
 let head=null,lose=true,stale=false;const receipts=new Map(),requests=[];
 const rpc={rpc:async(name,args)=>{
  assert.equal(name,'vault_hc_canonical_write');const q=args.p_request;requests.push(q.operation);
  let a=receipts.get(q.operation);
  if(a)return {data:{...a,status:'retry',active:!stale&&head.revision===a.head.revision},error:null};
  assert.deepEqual(q.expected,head);head={id:q.id,revision:(head?.revision??0)+1,digest:q.row?auth.healthFactDigest(q.scope,q.row):q.expected.digest,live:q.kind!=='delete'};
  a={status:'applied',operation:q.operation,requestDigest:canonical.canonicalWriteDigest(q),active:true,head};receipts.set(q.operation,a);
  if(lose){lose=false;throw Error('lost ACK');}return {data:a,error:null};
 }};
 const lab={rpc,cap,baseline,canonical:canonicalCap},writer={rpc,cap:canonicalCap,active:async(s,binding)=>uid===s.user_id&&(!binding||granted.includes('peso'))?s:null};
 const stage=(before,after,kind,expected)=>db.transaction('rw',[db.persons,db.registros_saude,db.health_connect_imports,db.health_connect_connections,db.syncQueue],()=>port.stageCanonicalHealthWrite(db,canonicalCap,A,before,after,kind,null,expected));
 try{
  await db.open();await db.persons.put({id:A.person_id,user_id:A.user_id});
  const c=await repo.saveConnectConnection({person_id:A.person_id,types:['peso'],device_ids:{},auto_sync:false},true);
  const now=new Date(Date.now()-3600000).toISOString(),raw={id:'canonical-origin',type:'peso',origin:'com.sec.android.app.shealth',time:now,value:70,lastModified:now};
  const result=await repo.importConnectRecords(c,[raw],undefined,lab);assert.equal(result.added,1);assert.equal(dispatch,1);
  let item=(await db.syncQueue.toArray())[0],id=item.payload.id,row=await db.registros_saude.get(id);assert.equal(row.synced,false);assert.equal(item.payload.hc_canonical.request.kind,'create');assert.equal(item.payload.hc_canonical.request.expected,null);
  await assert.rejects(port.processCanonicalHealthQueue(db,item,A.user_id),/não certificado/);
  await assert.rejects(port.processCanonicalHealthQueue(db,item,A.user_id,writer),/lost ACK/);
  assert.deepEqual(await db.syncQueue.get(item.id),item);db.close();await db.open();
  stale=true;await assert.rejects(port.processCanonicalHealthQueue(db,item,A.user_id,writer),/ACK clínico/);assert.deepEqual(await db.syncQueue.get(item.id),item);stale=false;
  assert.equal(await port.processCanonicalHealthQueue(db,item,A.user_id,writer),true);assert.equal(await db.syncQueue.count(),0);assert.equal((await db.registros_saude.get(id)).synced,true);assert.equal(requests.length,3);assert.equal(new Set(requests).size,1);
  row=await db.registros_saude.get(id);const first=head;
  await stage(row,{...row,valor_numerico:71,valor_medicao:'71 kg'},'update',first);item=(await db.syncQueue.toArray())[0];assert.deepEqual(item.payload.hc_canonical.request.expected,first);
  await assert.rejects(stage(await db.registros_saude.get(id),{...row,valor_numerico:72},'update',first));
  uid=B.user_id;await assert.rejects(port.processCanonicalHealthQueue(db,item,A.user_id,writer),/Escopo/);uid=A.user_id;
  await port.processCanonicalHealthQueue(db,item,A.user_id,writer);assert.equal(head.revision,2);
  row=await db.registros_saude.get(id);await assert.rejects(stage(row,{...row,valor_numerico:72},'update',first),/Revisão clínica/);
  await stage(row,null,'delete',head);item=(await db.syncQueue.toArray())[0];await port.processCanonicalHealthQueue(db,item,A.user_id,writer);assert.equal(head.live,false);assert.equal(await db.registros_saude.get(id),undefined);
  await assert.rejects(stage(null,{...row,valor_numerico:99},'restore',head),/original/);
  await stage(null,row,'restore',head);item=(await db.syncQueue.toArray())[0];await port.processCanonicalHealthQueue(db,item,A.user_id,writer);assert.equal(head.revision,4);assert.equal(head.live,true);assert.equal(await db.syncQueue.count(),0);
  assert.equal(canonical.certifiedCanonicalHealthWriteRelease(),null);
 }finally{db.close();await db.delete();}
});

test('manual operational repositories honor CAS preimage and never fall back for tracked facts',async()=>{
 const db=new Dexie('guardian-hc-manual-'+crypto.randomUUID());db.version(1).stores({persons:'id,user_id',health_devices:'id,user_id',registros_saude:'id,user_id,person_id',health_connect_connections:'id,user_id,person_id',health_connect_imports:'id,user_id,person_id,record_id',syncQueue:'id,chave',medicamentos:'id',tratamentos:'id',cids:'id'});
 let dispatch=0;
 const load=loadWith({'@/lib/db':{db},'@/lib/supabase/local-auth':{getLocalFirstAuthUser:async()=>({data:{user:{id:A.user_id}},error:null})},'@/lib/supabase/client':{supabase:{}},'@/lib/sync/enfileirarOperacao':{enfileirarOperacao:async()=>{throw Error('legacy upsert reached');},solicitarProcessamentoSync:()=>{dispatch++}}});
 const repo=load('lib/repositories/registrosSaude.ts').registrosSaudeRepository,measure=load('lib/repositories/healthMeasurements.ts').saveHealthMeasurement,auth=load('lib/health-connect/review-authority.ts'),canonical=load('lib/health-connect/canonical-write.ts'),port=load('lib/repositories/healthCanonicalWrite.ts');
 const cap={protocol:canonical.HC_CANONICAL_PROTOCOL,baseline:'a'.repeat(40),enabled:true},heads=new Map();
 const rpc={rpc:async(name,args)=>{assert.equal(name,'vault_hc_canonical_write');const q=args.p_request,old=heads.get(q.id)??null;assert.deepEqual(q.expected,old);const head={id:q.id,revision:(old?.revision??0)+1,digest:q.row?auth.healthFactDigest(q.scope,q.row):q.expected.digest,live:q.kind!=='delete'};heads.set(q.id,head);return {data:{status:'applied',operation:q.operation,requestDigest:canonical.canonicalWriteDigest(q),active:true,head},error:null}}};
 const lab={rpc,cap,active:async s=>s};
 const process=async()=>{const items=await db.syncQueue.toArray();assert.equal(items.length,1);return port.processCanonicalHealthQueue(db,items[0],A.user_id,lab)};
 try{
  await db.open();await db.persons.put({id:A.person_id,user_id:A.user_id});
  const date='2026-01-01',id=await repo.create({person_id:A.person_id,categoria:'medida',tipo:'peso',nome:'Peso',data:date,horario:'10:00',valor_medicao:'70 kg',valor_numerico:70,unidade_medida:'kg',source:'manual'},cap);
  await process();const h=heads.get(id);
  await assert.rejects(repo.update(id,A.person_id,{observacoes:'not authorized'}),/exige CAS/);
  await repo.update(id,A.person_id,{observacoes:'reviewed'},{cap,expected:h});await process();assert.equal(heads.get(id).revision,2);
  await assert.rejects(repo.delete(id,A.person_id,{cap,expected:h}),/Revisão clínica/);
  await repo.delete(id,A.person_id,{cap,expected:heads.get(id)});await process();assert.equal(heads.get(id).live,false);
  const m=crypto.randomUUID();
  await measure(A.person_id,{id:m,type:'peso',value:75,date,time:'09:00',deviceId:null,source:'manual',notes:''},cap);await process();assert.equal(heads.get(m).revision,1);assert.equal(dispatch,4);
 }finally{db.close();await db.delete();}
});


test('distinct HC resolution stages one immutable coupled intent and exposes no fact before both ACKs',async()=>{
 const db=new Dexie('guardian-hc-distinct-'+crypto.randomUUID());db.version(1).stores({persons:'id,user_id',health_devices:'id,user_id',registros_saude:'id,user_id,person_id',health_connect_connections:'id,user_id,person_id',health_connect_imports:'id,user_id,person_id,record_id',syncQueue:'id,chave'});
 let pin=null,dispatch=0,lose=true,stale=false;const attempts=[],heads=new Map();
 const bridge={bindDeviceScope:async({scopeToken})=>{pin=scopeToken;return {bound:true}},verifyDeviceScope:async({scopeToken})=>{if(pin!==scopeToken)throw Error('scope');return {bound:true}},status:async()=>({availability:'available',granted:['peso'],scopeBindingVersion:1})};
 const load=loadWith({'@/lib/db':{db},'@/lib/supabase/local-auth':{getLocalFirstAuthUser:async()=>({data:{user:{id:A.user_id}},error:null})},'@/lib/health-connect/bridge':{healthConnectBridge:bridge},'@/lib/sync/enfileirarOperacao':{enfileirarOperacao:async()=>{throw Error('legacy reached');},solicitarProcessamentoSync:()=>{dispatch++}}});
 const repo=load('lib/repositories/healthConnect.ts'),auth=load('lib/health-connect/review-authority.ts'),canonical=load('lib/health-connect/canonical-write.ts'),port=load('lib/repositories/healthCanonicalWrite.ts'),normalize=load('lib/health-connect/normalize.ts').normalizeConnectRecord;
 const baseline='a'.repeat(40),cap={protocol:auth.HC_REVIEW_PROTOCOL,baseline,enabled:true},cc={protocol:canonical.HC_CANONICAL_PROTOCOL,baseline,enabled:true};let ack=null;
 const rpc={rpc:async(name,args)=>{
  if(name==='vault_hc_review_heads')return {data:args.p_ids.map(id=>heads.get(id)),error:null};
  if(name==='vault_hc_review_read')return {data:null,error:null};
  assert.equal(name,'vault_hc_canonical_distinct');attempts.push(structuredClone(args));
  const q=args.p_request,v=args.p_review;
  assert.equal(v.choice.kind,'distinct');assert.deepEqual(q.expected,null);
  if(!ack)ack={write:{status:'applied',operation:q.operation,requestDigest:canonical.canonicalWriteDigest(q),active:true,head:{id:q.id,revision:1,live:true,digest:auth.healthFactDigest(q.scope,q.row)}},review:{status:'applied',active:true,receipt:{version:1,operation:v.operation,expected:v.expected,caseKey:auth.healthReviewCaseKey(v.case),ordinal:1,case:v.case,choice:v.choice}}};
  if(lose){lose=false;throw Error('lost coupled ACK');}
  return {data:{write:{...ack.write,status:'retry'},review:{...ack.review,status:'retry',active:!stale}},error:null};
 }};
 const lab={rpc,cap,baseline,canonical:cc},writer={rpc,cap:cc,active:async s=>s};
 try{
  await db.open();await db.persons.put({id:A.person_id,user_id:A.user_id});
  const connection=await repo.saveConnectConnection({person_id:A.person_id,types:['peso'],device_ids:{},auto_sync:false},true);
  const now=new Date(Date.now()-3600000).toISOString(),raw={id:'distinct-origin',type:'peso',origin:'com.sec.android.app.shealth',time:now,value:71,lastModified:now},n=normalize(raw);
  const manual={...A,id:crypto.randomUUID(),tipo:n.tipo,data:n.data,horario:n.horario,valor_medicao:'70 kg',source:'manual'};
  await db.registros_saude.put(manual);heads.set(manual.id,auth.healthFactRef(A,manual,1));
  assert.equal((await repo.importConnectRecords(connection,[raw],undefined,lab)).ambiguous,1);
  const key=JSON.stringify([A.user_id,A.person_id,n.source_record_id]);
  const result=await repo.resolveConnectOverlap(A.person_id,connection.revision,key,'distinct',undefined,lab);
  assert.equal(result.staged,1);assert.equal(result.added,0);assert.equal(dispatch,1);assert.equal(await db.registros_saude.count(),1);
  const item=(await db.syncQueue.toArray())[0];assert.equal((await db.health_connect_imports.get(key)).canonical_pending,item.payload.hc_canonical.request.operation);
  assert.equal((await repo.importConnectRecords(connection,[raw],undefined,lab)).ambiguous,1);assert.equal(await db.syncQueue.count(),1);
  await assert.rejects(repo.resolveConnectOverlap(A.person_id,connection.revision,key,'distinct',undefined,lab),/aguardando/);
  await assert.rejects(port.processCanonicalHealthQueue(db,item,A.user_id,writer),/lost coupled ACK/);
  assert.equal(await db.registros_saude.count(),1);assert.deepEqual(await db.syncQueue.get(item.id),item);
  db.close();await db.open();stale=true;await assert.rejects(port.processCanonicalHealthQueue(db,item,A.user_id,writer),/obsoleto/);
  assert.equal(await db.registros_saude.count(),1);stale=false;
  await port.processCanonicalHealthQueue(db,item,A.user_id,writer);
  assert.equal(await db.registros_saude.count(),2);assert.equal(await db.syncQueue.count(),0);assert.equal((await db.health_connect_imports.get(key)).review.state,'confirmed_distinct');assert.equal((await db.registros_saude.get(item.payload.id)).synced,true);
  assert.deepEqual(attempts[0],attempts[1]);assert.deepEqual(attempts[1],attempts[2]);assert.deepEqual(await db.registros_saude.get(manual.id),manual);
 }finally{db.close();await db.delete();}
});


test('reverse consumers preserve imported facts, exact preimages, queue and pull authority',async()=>{
 const db=new Dexie('guardian-hc-reverse-'+crypto.randomUUID());db.version(1).stores({persons:'id,user_id',health_devices:'id,user_id',registros_saude:'id,user_id,person_id',health_connect_connections:'id,user_id,person_id',health_connect_imports:'id,user_id,person_id,record_id',syncQueue:'id,chave',medicamentos:'id',tratamentos:'id',cids:'id'});
 const load=loadWith({'@/lib/db':{db},'@/lib/supabase/local-auth':{getLocalFirstAuthUser:async()=>({data:{user:{id:A.user_id}},error:null})},'@/lib/supabase/client':{supabase:{}},'@/lib/sync/enfileirarOperacao':{enfileirarOperacao:async()=>{throw Error('legacy writer reached');},solicitarProcessamentoSync:()=>{}}});
 const repo=load('lib/repositories/registrosSaude.ts').registrosSaudeRepository,measure=load('lib/repositories/healthMeasurements.ts').saveHealthMeasurement,auth=load('lib/health-connect/review-authority.ts'),canonical=load('lib/health-connect/canonical-write.ts'),port=load('lib/repositories/healthCanonicalWrite.ts');
 const cap={protocol:canonical.HC_CANONICAL_PROTOCOL,baseline:'a'.repeat(40),enabled:true};
 const date='2026-01-01',id=crypto.randomUUID(),imported={...A,id,categoria:'medida',tipo:'peso',nome:'Peso',data:date,horario:'10:00',valor_medicao:'71 kg',valor_numerico:71,unidade_medida:'kg',source:'health_connect',source_record_id:'com.sec.android.app.shealth:peso:reverse',created_at:'2026-01-01T10:00:00Z',updated_at:'2026-01-01T10:00:00Z',synced:true};
 let remote=imported,head={...auth.healthFactRef(A,imported,1),live:true};
 const lab={cap,active:async s=>s,rpc:{rpc:async(name,args)=>{assert.equal(name,'vault_hc_canonical_snapshot');assert.equal(args.p_id,id);return {data:{head,row:remote},error:null}}}};
 const guard=row=>db.transaction('rw',[db.registros_saude,db.syncQueue,db.health_connect_imports],()=>port.canonicalHealthPullDecision(db,A.user_id,row));
 try{
  await db.open();await db.persons.put({id:A.person_id,user_id:A.user_id});await db.registros_saude.put(imported);
  await port.observeCanonicalHealthHead(db,lab,A,id);
  const manual={person_id:A.person_id,categoria:'medida',tipo:'peso',nome:'Peso',data:date,horario:'10:00',valor_medicao:'70 kg',valor_numerico:70,unidade_medida:'kg',source:'manual'};
  await assert.rejects(repo.create(manual,cap),/sobreposição/);
  await assert.rejects(measure(A.person_id,{id:crypto.randomUUID(),type:'peso',value:70,date,time:'10:00',deviceId:null,source:'manual',notes:''},cap),/sobreposição/);
  assert.equal(await db.registros_saude.count(),1);assert.equal(await db.syncQueue.count(),0);
  await assert.rejects(repo.update(id,A.person_id,{valor_numerico:99},{cap,expected:head}),/Samsung Health/);
  await assert.rejects(repo.delete(id,A.person_id),/CAS/);
  assert.equal(await guard(imported),'accept');
  assert.equal(await guard({...imported,valor_numerico:99}),'review');
  assert.equal(await guard({...imported,...A2}),'review');
  const mid=await repo.create({...manual,horario:'09:00'},cap);
  const queued=(await db.syncQueue.toArray())[0];
  assert.equal(await guard({...manual,...A,id:mid}),'pending');
  await assert.rejects(repo.update(mid,A.person_id,{horario:'10:00'},{cap,expected:head}),/sobreposição/);
  assert.deepEqual(await db.syncQueue.get(queued.id),queued);
  await db.syncQueue.delete(queued.id);await db.registros_saude.delete(mid);
  const originalHead=head;remote={...imported,observacoes:'remote approved edit'};head={...auth.healthFactRef(A,remote,2),live:true};
  await assert.rejects(port.observeCanonicalHealthHead(db,lab,A,id),/Reconcilie/);
  await port.observeCanonicalHealthHead(db,lab,A,id,true);
  assert.equal((await db.registros_saude.get(id)).observacoes,'remote approved edit');
  await assert.rejects(repo.delete(id,A.person_id,{cap,expected:originalHead}),/Revisão clínica/);
  const old=remote;head={...head,revision:3,live:false};remote=null;
  await port.observeCanonicalHealthHead(db,lab,A,id,true);
  assert.equal(await db.registros_saude.get(id),undefined);
  assert.equal(await guard(old),'review');
  assert.equal(await db.syncQueue.count(),0);
  assert.equal(canonical.certifiedCanonicalHealthWriteRelease(),null);
 }finally{db.close();await db.delete();}
});
