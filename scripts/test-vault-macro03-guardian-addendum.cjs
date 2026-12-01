'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),{test}=require('node:test');
require('fake-indexeddb/auto');const Dexie=require('dexie').default;
const root=path.resolve(__dirname,'..');
const A={user_id:'10000000-0000-4000-8000-000000000001',person_id:'10000000-0000-4000-8000-000000000002'};
const A2={user_id:A.user_id,person_id:'10000000-0000-4000-8000-000000000003'};
const B={user_id:'10000000-0000-4000-8000-000000000004',person_id:'10000000-0000-4000-8000-000000000005'};
function loadWith(stubs){const cache=new Map();function load(name){const file=path.resolve(root,name);if(cache.has(file))return cache.get(file);const mod={exports:{}};cache.set(file,mod.exports);const text=fs.readFileSync(file,'utf8');const js=ts.transpileModule(text,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 new Function('require','module','exports',js)(name=>{if(Object.hasOwn(stubs,name))return stubs[name];if(name.startsWith('@/'))return load(name.slice(2)+'.ts');if(name.startsWith('.'))return load(path.resolve(path.dirname(file),name)+'.ts');return require(name);},mod,mod.exports);cache.set(file,mod.exports);return mod.exports;}return load;}
test('explicit native-port binding: no automatic bind, scope tokens stable and isolated',async()=>{const {connectScopeToken,confirmConnectDevice,verifyConnectDevice}=loadWith({})('lib/health-connect/device-scope.ts');let pin=null,binds=0;const bridge={bindDeviceScope:async({scopeToken,confirmed})=>{assert.equal(confirmed,true);if(pin&&pin!==scopeToken)throw Error('outro titular');pin=scopeToken;binds++;return {bound:true};},verifyDeviceScope:async({scopeToken})=>{if(!pin||pin!==scopeToken)throw Error('sem vínculo');return {bound:true};}};
 await assert.rejects(verifyConnectDevice(bridge,A.user_id,A.person_id));assert.equal(binds,0);await assert.rejects(confirmConnectDevice(bridge,A.user_id,A.person_id,false));assert.equal(binds,0);
 const token=await confirmConnectDevice(bridge,A.user_id,A.person_id,true);assert.match(token,/^[a-f0-9]{64}$/);assert.equal(token,await connectScopeToken(A.user_id,A.person_id));assert.equal(await verifyConnectDevice(bridge,A.user_id,A.person_id),token);
 for(const x of [A2,B]){await assert.rejects(verifyConnectDevice(bridge,x.user_id,x.person_id));await assert.rejects(confirmConnectDevice(bridge,x.user_id,x.person_id,true));}
 assert.equal(pin,token);assert.equal(binds,1);
 const restored={verifyDeviceScope:async()=>{throw Error('sem vínculo');}};await assert.rejects(verifyConnectDevice(restored,A.user_id,A.person_id));
});
test('real Dexie ledger with synthetic native port: pending overlaps, explicit resolution, exact replay, deleted fact and isolation',async()=>{
 const db=new Dexie('guardian-hc-'+crypto.randomUUID());db.version(1).stores({persons:'id,user_id',health_devices:'id',registros_saude:'id,user_id,person_id',health_connect_connections:'id,user_id,person_id',health_connect_imports:'id,user_id,person_id,record_id',syncQueue:'id,chave'});
 let uid=A.user_id,pin=null,granted=['peso','passos'];const bridge={bindDeviceScope:async({scopeToken})=>{if(pin&&pin!==scopeToken)throw Error('outro titular');pin=scopeToken;return {bound:true}},verifyDeviceScope:async({scopeToken})=>{if(pin!==scopeToken)throw Error('sem vínculo');return {bound:true}},status:async()=>({availability:'available',granted,scopeBindingVersion:1})};
 const load=loadWith({'@/lib/db':{db},'@/lib/supabase/local-auth':{getLocalFirstAuthUser:async()=>({data:{user:{id:uid}},error:null})},'@/lib/health-connect/bridge':{healthConnectBridge:bridge},'@/lib/sync/enfileirarOperacao':{enfileirarOperacao:async(table,operation,row)=>{await db.syncQueue.add({id:crypto.randomUUID(),table,operation,payload:row});},solicitarProcessamentoSync:()=>{}}});
 const repo=load('lib/repositories/healthConnect.ts'),normalize=load('lib/health-connect/normalize.ts').normalizeConnectRecord;
 try{await db.open();for(const s of [A,A2,B])await db.persons.add({id:s.person_id,user_id:s.user_id});
 const config=s=>({person_id:s.person_id,types:['peso','passos'],device_ids:{},auto_sync:false});
 const c=await repo.saveConnectConnection(config(A),true);await assert.rejects(repo.saveConnectConnection(config(A2),true));uid=B.user_id;await assert.rejects(repo.saveConnectConnection(config(B),true));await assert.rejects(repo.importConnectRecords(c,[]));uid=A.user_id;
 const now=new Date(Date.now()-3600000).toISOString(),raw={id:'external-one',type:'peso',origin:'com.sec.android.app.shealth',time:now,value:70,lastModified:now,unusedProviderField:{token:"synthetic-should-not-persist"}};const n=normalize(raw);
 const manual={...A,id:crypto.randomUUID(),tipo:n.tipo,data:n.data,horario:n.horario,valor_medicao:n.valor_medicao,source:'manual'};await db.registros_saude.put(manual);
 let result=await repo.importConnectRecords(c,[raw]);assert.equal(result.ambiguous,1);assert.equal(result.duplicate,0);assert.equal(await db.registros_saude.count(),1);assert.equal(await db.syncQueue.count(),0);
 let pending=(await db.health_connect_imports.toArray())[0];assert.equal(pending.review.state,'pending');assert.equal(Object.hasOwn(pending.review.record,'unusedProviderField'),false);assert.equal(pending.record_id,undefined);assert.deepEqual(pending.review.candidate_ids,[manual.id]);

 await db.health_connect_imports.put({...pending,review:{...pending.review,record:{...pending.review.record,legacyProviderSecret:true}}});
 await assert.rejects(repo.minimizeStoredConnectReviews(B.person_id));
 await repo.minimizeStoredConnectReviews(A.person_id);
 assert.equal(Object.hasOwn((await db.health_connect_imports.get(pending.id)).review.record,'legacyProviderSecret'),false);
 granted=[];await assert.rejects(repo.resolveConnectOverlap(A.person_id,c.revision,pending.id,'distinct'));granted=['peso','passos'];
 result=await repo.resolveConnectOverlap(A.person_id,c.revision,pending.id,'distinct');assert.equal(result.added,1);assert.equal(await db.registros_saude.count(),2);assert.equal(await db.syncQueue.count(),1);
 result=await repo.importConnectRecords(c,[raw]);assert.equal(result.duplicate,1);assert.equal(await db.registros_saude.count(),2);
 await assert.rejects(repo.importConnectRecords(c,[raw,{...raw,value:71}]),/divergentes/);
 result=await repo.importConnectRecords(c,[{...raw,value:71}]);assert.equal(result.invalid,1);assert.equal(result.updated,0);
 const firstEntry=await db.health_connect_imports.get(pending.id);await db.health_connect_imports.delete(pending.id); // simulate a second device with remote canonical fact but without local ledger
 result=await repo.importConnectRecords(c,[{...raw,value:72,lastModified:new Date().toISOString()}]);assert.equal(result.ambiguous,1);assert.equal(result.updated,0);assert.equal((await db.health_connect_imports.get(pending.id)).review.state,'source_conflict');assert.equal((await db.registros_saude.get(firstEntry.record_id)).valor_numerico,70);
 await db.health_connect_imports.put(firstEntry);const entry=await db.health_connect_imports.get(pending.id);await db.registros_saude.delete(entry.record_id);result=await repo.importConnectRecords(c,[raw]);assert.equal(result.deleted,1);assert.equal(await db.registros_saude.count(),1);
 const step={...raw,id:'daily-steps',type:'passos',value:1000,dailyTotal:true};const sn=normalize(step);const sm={...A,id:crypto.randomUUID(),tipo:'passos',data:sn.data,horario:'00:01',source:'manual',valor_medicao:'800 passos'};await db.registros_saude.put(sm);
 result=await repo.importConnectRecords(c,[step]);assert.equal(result.ambiguous,1);pending=(await db.health_connect_imports.toArray()).find(x=>x.review?.state==='pending');assert.ok(pending);await assert.rejects(repo.resolveConnectOverlap(A.person_id,c.revision,pending.id,'distinct'),/diárias/);
 result=await repo.resolveConnectOverlap(A.person_id,c.revision,pending.id,'keep',sm.id);assert.equal(result.kept,1);assert.equal(result.duplicate,0);assert.equal(await db.registros_saude.count(),2);
 result=await repo.importConnectRecords(c,[step]);assert.equal(result.kept,1);assert.equal(result.duplicate,0);
 await db.registros_saude.update(sm.id,{valor_medicao:'900 passos',updated_at:'2000-01-01T00:00:00Z'});
 result=await repo.importConnectRecords(c,[step]);assert.equal(result.ambiguous,1);assert.equal(result.kept,0);
 pending=(await db.health_connect_imports.toArray()).find(x=>x.review?.state==='pending');assert.ok(pending);
 await db.registros_saude.update(sm.id,{valor_medicao:'950 passos',updated_at:'1999-01-01T00:00:00Z'});
 await assert.rejects(repo.resolveConnectOverlap(A.person_id,c.revision,pending.id,'keep',sm.id),/revisão mudou/i);
 result=await repo.importConnectRecords(c,[step]);assert.equal(result.ambiguous,1);
 pending=(await db.health_connect_imports.toArray()).find(x=>x.review?.state==='pending');
 await repo.resolveConnectOverlap(A.person_id,c.revision,pending.id,'keep',sm.id);
 const aliasRaw={...raw,id:'legacy-alias'},aliasKey=JSON.stringify([A.user_id,A.person_id,normalize(aliasRaw).source_record_id]);await db.health_connect_imports.put({...A,id:aliasKey,record_id:manual.id});result=await repo.importConnectRecords(c,[aliasRaw]);assert.equal(result.ambiguous,1);const alias=await db.health_connect_imports.get(aliasKey);assert.equal(alias.legacy_record_id,manual.id);assert.equal(alias.record_id,undefined);assert.equal(alias.review.state,'pending');assert.ok(alias.review.candidate_ids.includes(manual.id));
 await repo.disconnectHealthConnect();await assert.rejects(repo.saveConnectConnection(config(A2),true));const reconnect=await repo.saveConnectConnection(config(A),true);assert.notEqual(reconnect.revision,c.revision);await assert.rejects(repo.importConnectRecords(c,[raw]));assert.equal((await repo.importConnectRecords(reconnect,[raw])).deleted,1);
 }finally{db.close();await db.delete();}
});
test('merged-device nutrition projections do not double count ambiguous reverse arrival',()=>{
 const load=loadWith({});const {makeExternalMealEvidence,externalMealComposition,externalMealMetadata}=load('lib/vital/nutrition-f2/external-meal.ts');const {prepareExternalMealEnvelope}=load('lib/vital/nutrition-f2/persistence.ts');const {nutritionDayF2}=load('lib/vital/nutrition-f2/meal-history.ts');const {mealFactRef}=load('lib/vital/nutrition-f2/overlap-pairs.ts');
 const day='2026-11-23',at=day+'T16:00:00.000Z',id=()=>crypto.randomUUID();
 const raw={scope:A,type:'nutrition',origin:'com.sec.android.app.shealth',recordId:'external-reverse',start:day+'T15:00:00.000Z',end:day+'T15:30:00.000Z',lastModified:at,mealName:'Almoço',mealType:'lunch',nutrients:{protein_g:{state:'known',amount:20,unit:'g'}}};
 const external=(overlap,pairs)=>{const e=makeExternalMealEvidence(raw,'binding',at,-180,overlap,pairs),mealId=id(),payload=prepareExternalMealEnvelope(A,mealId,id(),id(),externalMealComposition(e),at);return {...A,id:mealId,...externalMealMetadata(e),items:payload.items,nutrition_f2:payload.nutrition_f2,revision:1,created_at:at,updated_at:at,deleted_at:null,synced:true};};
 const m={...A,id:id(),day,time:'12:30',kind:'lunch',custom_label:null,plan_version_id:null,notes:null,items:[{id:id(),food_id:null,name:'Arroz',quantity:100,unit:'g',nutrients:{protein_g:10},nutrient_source:'declared'}],nutrition_f2:null,revision:1,created_at:day+'T17:00:00.000Z',updated_at:day+'T17:00:00.000Z',deleted_at:null,synced:true};
 const e=external(false),pre=structuredClone([m,e]),result=nutritionDayF2(A,day,[m,e],[]);assert.equal(result.coverage.protein_g.amount,null);assert.equal(result.recordedItems,2);assert.equal(result.coverage.protein_g.complete,false);assert.deepEqual(result.overlapReviewIds,[e.id,m.id].sort());assert.deepEqual([m,e],pre);
 assert.deepEqual(nutritionDayF2(A,day,[e,m],[]).coverage,result.coverage);
 assert.equal(nutritionDayF2(A,day,[m,{...e,...A2}],[]).coverage.protein_g.amount,10);
 assert.equal(nutritionDayF2(A,day,[m,{...e,deleted_at:at}],[]).coverage.protein_g.amount,10);
 const reviewed=external(true);const prior={...m,updated_at:day+'T14:00:00.000Z',created_at:day+'T14:00:00.000Z'};
 assert.equal(nutritionDayF2(A,day,[prior,reviewed],[]).coverage.protein_g.amount,null); // old clock is not pair evidence
 const exact=external(true,[mealFactRef(A,m)]);assert.equal(nutritionDayF2(A,day,[m,exact],[]).coverage.protein_g.amount,30);
 assert.equal(nutritionDayF2(A,day,[{...m,updated_at:day+'T12:00:00Z'},exact],[]).coverage.protein_g.amount,30);
 assert.equal(nutritionDayF2(A,day,[{...m,items:[{...m.items[0],nutrients:{protein_g:11}}]},exact],[]).coverage.protein_g.amount,null);
 assert.equal(nutritionDayF2(A,day,[{...m,revision:2},exact],[]).coverage.protein_g.amount,null);
 const third={...m,id:crypto.randomUUID()},partial=nutritionDayF2(A,day,[m,third,exact],[]);
 assert.equal(partial.coverage.protein_g.amount,10);assert.equal(partial.coverage.protein_g.complete,false);assert.deepEqual(partial.overlapReviewIds,[third.id,exact.id].sort());
 assert.equal(nutritionDayF2(A,day,[m,reviewed],[]).coverage.protein_g.amount,null);
});
test('reverse manual overlap recognizes bounded, daily and unknown walk cases without merging identities',()=>{
 const {manualExternalOverlapIds,unresolvedWalkDays}=loadWith({})('lib/health-connect/import-overlap.ts');
 const d='2026-11-23',manual={...A,id:'m',source:'manual',tipo:'caminhada',data:d,horario:'12:00'},imported={...A,id:'x',source:'health_connect',tipo:'caminhada',data:d,horario:'09:00',inicio_em:d+'T08:00:00Z',fim_em:d+'T09:00:00Z'};
 assert.deepEqual(manualExternalOverlapIds(A,manual,[imported]),['x']);assert.deepEqual([...unresolvedWalkDays([manual,imported],A.person_id,A.user_id)],[d]);
 assert.deepEqual(manualExternalOverlapIds(A,{...manual,inicio_em:d+'T11:00:00Z',fim_em:d+'T12:00:00Z'},[imported]),[]);
 assert.deepEqual(manualExternalOverlapIds(A,manual,[{...imported,...A2}]),[]);
 assert.deepEqual(manualExternalOverlapIds(A,{...manual,tipo:'passos'},[{...imported,tipo:'passos'}]),['x']);
});
test('native bridge has no backed-up scope, requires binding on reads and checks permission after read',()=>{const s=fs.readFileSync(path.join(root,'native/health-connect/VaultHealthConnectPlugin.kt'),'utf8');assert.match(s,/context\.noBackupFilesDir/);assert.match(s,/android\.util\.AtomicFile/);assert.match(s,/fun read\(call: PluginCall\) = work\(call\) \{\s*requireDeviceScope\(call\)/);assert.match(s,/fun readNutritionPage\(call: PluginCall\) = work\(call\) \{\s*requireDeviceScope\(call\)/);assert.match(s,/allowed\.all \{ HealthPermission\.getReadPermission/);assert.doesNotMatch(s,/insertRecords\(|updateRecords\(|deleteRecords\(/);});

test('durable HC intent in existing Dexie ledger: uncertain ACK, restart, exact heads, no clinical writes',async()=>{
 const db=new Dexie('guardian-hc-intent-'+crypto.randomUUID());db.version(1).stores({persons:'id,user_id',registros_saude:'id,user_id,person_id',health_connect_connections:'id,user_id,person_id',health_connect_imports:'id,user_id,person_id,record_id'});
 const load=loadWith({}),a=load('lib/health-connect/review-authority.ts'),s=load('lib/health-connect/review-session.ts'),repo=load('lib/repositories/healthConnectReview.ts');
 const cap={protocol:a.HC_REVIEW_PROTOCOL,baseline:'a'.repeat(40),enabled:true},binding={scope:A,revision:crypto.randomUUID()};
 const active=async()=>binding,base={...A,tipo:'caminhada',categoria:'atividade',data:'2026-11-24',horario:'12:30',valor_numerico:30};
 const rows=[{...base,id:crypto.randomUUID(),source:'manual'},{...base,id:crypto.randomUUID(),source:'health_connect',source_record_id:'test:walk'}];
 const facts=rows.map(r=>a.healthFactRef(A,r,1)),q=a.validateHealthReviewRequest({version:1,operation:crypto.randomUUID(),expected:null,case:{scope:A,facts,source:null},choice:{kind:'keep_fact',id:rows[0].id}});
 const i={request:q,bindingRevision:binding.revision,ack:null},key=s.healthReviewIntentId(q),receipt={version:1,operation:q.operation,expected:null,caseKey:a.healthReviewCaseKey(q.case),ordinal:1,case:q.case,choice:q.choice};
 let calls=0,server=null,lose=true;
 const rpc={rpc:async(name,args)=>{
  if(name==='vault_hc_review_heads')return {data:facts,error:null};
  if(name==='vault_hc_review_read')return {data:{status:'read',active:true,receipt},error:null};
  assert.equal(name,'vault_hc_review_apply');assert.deepEqual(args.p_request,q);calls++;
  if(server===null)server=q.operation;
  assert.equal(server,q.operation);
  if(lose){lose=false;throw Error('ACK perdido');}
  return {data:{status:'retry',active:true,receipt},error:null};
 }};
 try{await db.open();await db.persons.put({id:A.person_id,user_id:A.user_id});await db.health_connect_connections.put({id:A.user_id,...A,revision:binding.revision});await db.registros_saude.bulkAdd(rows);
 const port=repo.createHealthConnectReviewIntentPort(db);
 assert.deepEqual(await s.readHealthFactHeads(rpc,cap,cap.baseline,async()=>A,A,rows),facts.slice().sort((x,y)=>x.id.localeCompare(y.id)));
 await assert.rejects(s.readHealthFactHeads({rpc:async()=>({data:[facts[0],facts[0]],error:null})},cap,cap.baseline,async()=>A,A,rows));
 await assert.rejects(s.runHealthReviewIntent(port,rpc,null,cap.baseline,active,i));assert.equal(await db.health_connect_imports.count(),0);
 await assert.rejects(s.runHealthReviewIntent(port,rpc,cap,cap.baseline,active,i),/ACK perdido/);
 assert.equal((await db.health_connect_imports.get(key)).authority_intent.ack,null);
 await assert.rejects(port.stage({...i,request:{...q,operation:crypto.randomUUID()}}),/anterior/);
 db.close();await db.open();const resumed=repo.createHealthConnectReviewIntentPort(db);
 const result=await s.runHealthReviewIntent(resumed,rpc,cap,cap.baseline,active,i);assert.equal(result.status,'read');assert.equal(calls,2);
 assert.equal((await db.health_connect_imports.get(key)).authority_intent.ack.status,'retry');
 assert.deepEqual((await db.registros_saude.toArray()).sort((a,b)=>a.id.localeCompare(b.id)),rows.slice().sort((a,b)=>a.id.localeCompare(b.id)));
 await db.registros_saude.update(rows[0].id,{valor_numerico:31});await assert.rejects(s.runHealthReviewIntent(resumed,rpc,cap,cap.baseline,active,i),/mudou/);assert.equal(calls,2);
 await db.registros_saude.put(rows[0]);await db.health_connect_connections.update(A.user_id,{revision:crypto.randomUUID()});
 await assert.rejects(s.runHealthReviewIntent(resumed,rpc,cap,cap.baseline,active,i),/mudou/);assert.equal(calls,2);
 assert.equal(await db.registros_saude.count(),2);
 }finally{db.close();await db.delete();}
});
