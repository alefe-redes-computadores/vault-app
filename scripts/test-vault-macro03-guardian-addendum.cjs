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
 const db=new Dexie('guardian-hc-'+crypto.randomUUID());db.version(1).stores({persons:'id,user_id',health_devices:'id',registros_saude:'id,user_id,person_id',health_connect_connections:'id,user_id,person_id',health_connect_imports:'id,user_id,person_id,record_id',syncQueue:'id'});
 let uid=A.user_id,pin=null,granted=['peso','passos'];const bridge={bindDeviceScope:async({scopeToken})=>{if(pin&&pin!==scopeToken)throw Error('outro titular');pin=scopeToken;return {bound:true}},verifyDeviceScope:async({scopeToken})=>{if(pin!==scopeToken)throw Error('sem vínculo');return {bound:true}},status:async()=>({availability:'available',granted,scopeBindingVersion:1})};
 const load=loadWith({'@/lib/db':{db},'@/lib/supabase/local-auth':{getLocalFirstAuthUser:async()=>({data:{user:{id:uid}},error:null})},'@/lib/health-connect/bridge':{healthConnectBridge:bridge},'@/lib/sync/enfileirarOperacao':{enfileirarOperacao:async(table,operation,row)=>{await db.syncQueue.add({id:crypto.randomUUID(),table,operation,payload:row});},solicitarProcessamentoSync:()=>{}}});
 const repo=load('lib/repositories/healthConnect.ts'),normalize=load('lib/health-connect/normalize.ts').normalizeConnectRecord;
 try{await db.open();for(const s of [A,A2,B])await db.persons.add({id:s.person_id,user_id:s.user_id});
 const config=s=>({person_id:s.person_id,types:['peso','passos'],device_ids:{},auto_sync:false});
 const c=await repo.saveConnectConnection(config(A),true);await assert.rejects(repo.saveConnectConnection(config(A2),true));uid=B.user_id;await assert.rejects(repo.saveConnectConnection(config(B),true));await assert.rejects(repo.importConnectRecords(c,[]));uid=A.user_id;
 const now=new Date(Date.now()-3600000).toISOString(),raw={id:'external-one',type:'peso',origin:'com.sec.android.app.shealth',time:now,value:70,lastModified:now};const n=normalize(raw);
 const manual={...A,id:crypto.randomUUID(),tipo:n.tipo,data:n.data,horario:n.horario,valor_medicao:n.valor_medicao,source:'manual'};await db.registros_saude.put(manual);
 let result=await repo.importConnectRecords(c,[raw]);assert.equal(result.ambiguous,1);assert.equal(result.duplicate,0);assert.equal(await db.registros_saude.count(),1);assert.equal(await db.syncQueue.count(),0);
 let pending=(await db.health_connect_imports.toArray())[0];assert.equal(pending.review.state,'pending');assert.equal(pending.record_id,undefined);assert.deepEqual(pending.review.candidate_ids,[manual.id]);
 granted=[];await assert.rejects(repo.resolveConnectOverlap(A.person_id,c.revision,pending.id,'distinct'));granted=['peso','passos'];
 result=await repo.resolveConnectOverlap(A.person_id,c.revision,pending.id,'distinct');assert.equal(result.added,1);assert.equal(await db.registros_saude.count(),2);assert.equal(await db.syncQueue.count(),1);
 result=await repo.importConnectRecords(c,[raw]);assert.equal(result.duplicate,1);assert.equal(await db.registros_saude.count(),2);
 await assert.rejects(repo.importConnectRecords(c,[raw,{...raw,value:71}]),/divergentes/);
 result=await repo.importConnectRecords(c,[{...raw,value:71}]);assert.equal(result.invalid,1);assert.equal(result.updated,0);
 const entry=await db.health_connect_imports.get(pending.id);await db.registros_saude.delete(entry.record_id);result=await repo.importConnectRecords(c,[raw]);assert.equal(result.deleted,1);assert.equal(await db.registros_saude.count(),1);
 const step={...raw,id:'daily-steps',type:'passos',value:1000,dailyTotal:true};const sn=normalize(step);const sm={...A,id:crypto.randomUUID(),tipo:'passos',data:sn.data,horario:'00:01',source:'manual',valor_medicao:'800 passos'};await db.registros_saude.put(sm);
 result=await repo.importConnectRecords(c,[step]);assert.equal(result.ambiguous,1);pending=(await db.health_connect_imports.toArray()).find(x=>x.review?.state==='pending');assert.ok(pending);await assert.rejects(repo.resolveConnectOverlap(A.person_id,c.revision,pending.id,'distinct'),/diárias/);
 result=await repo.resolveConnectOverlap(A.person_id,c.revision,pending.id,'keep',sm.id);assert.equal(result.kept,1);assert.equal(result.duplicate,0);assert.equal(await db.registros_saude.count(),2);
 result=await repo.importConnectRecords(c,[step]);assert.equal(result.kept,1);assert.equal(result.duplicate,0);
 await repo.disconnectHealthConnect();await assert.rejects(repo.saveConnectConnection(config(A2),true));const reconnect=await repo.saveConnectConnection(config(A),true);assert.notEqual(reconnect.revision,c.revision);await assert.rejects(repo.importConnectRecords(c,[raw]));assert.equal((await repo.importConnectRecords(reconnect,[raw])).deleted,1);
 }finally{db.close();await db.delete();}
});
test('native bridge has no backed-up scope, requires binding on reads and checks permission after read',()=>{const s=fs.readFileSync(path.join(root,'native/health-connect/VaultHealthConnectPlugin.kt'),'utf8');assert.match(s,/context\.noBackupFilesDir/);assert.match(s,/android\.util\.AtomicFile/);assert.match(s,/fun read\(call: PluginCall\) = work\(call\) \{\s*requireDeviceScope\(call\)/);assert.match(s,/fun readNutritionPage\(call: PluginCall\) = work\(call\) \{\s*requireDeviceScope\(call\)/);assert.match(s,/allowed\.all \{ HealthPermission\.getReadPermission/);assert.doesNotMatch(s,/insertRecords\(|updateRecords\(|deleteRecords\(/);});
