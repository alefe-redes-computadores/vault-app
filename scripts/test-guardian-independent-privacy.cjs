'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),{test}=require('node:test');
require('fake-indexeddb/auto');const Dexie=require('dexie').default;
const root=path.resolve(__dirname,'..');
const A={user_id:'10000000-0000-4000-8000-000000000001',person_id:'10000000-0000-4000-8000-000000000002'};
const A2={user_id:A.user_id,person_id:'10000000-0000-4000-8000-000000000003'};
const B={user_id:'10000000-0000-4000-8000-000000000004',person_id:'10000000-0000-4000-8000-000000000005'};
function loadWith(stubs){const cache=new Map();function load(name){const file=path.resolve(root,name);if(cache.has(file))return cache.get(file);const mod={exports:{}};cache.set(file,mod.exports);const text=fs.readFileSync(file,'utf8');const js=ts.transpileModule(text,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 new Function('require','module','exports',js)(name=>{if(Object.hasOwn(stubs,name))return stubs[name];if(name.startsWith('@/'))return load(name.slice(2)+'.ts');if(name.startsWith('.'))return load(path.resolve(path.dirname(file),name)+'.ts');return require(name);},mod,mod.exports);cache.set(file,mod.exports);return mod.exports;}return load;}

test('disconnect invalidates an in-flight import and a restored cache is no native binding', {timeout: 12000}, async () => {
  const db=new Dexie('guardian-independent-'+crypto.randomUUID());
  db.version(1).stores({persons:'id,user_id',health_devices:'id',registros_saude:'id,user_id,person_id',health_connect_connections:'id,user_id,person_id',health_connect_imports:'id,user_id,person_id,record_id',syncQueue:'id,chave'});
  let pin=null, pause=false;
  let started, release;
  const entered=new Promise(ok=>{started=ok});
  const suspended=new Promise(ok=>{release=ok});
  const bridge={
    bindDeviceScope:async({scopeToken})=>{pin=scopeToken; return {bound:true};},
    verifyDeviceScope:async({scopeToken})=>{if(pin!==scopeToken)throw Error('no device binding'); return {bound:true};},
    status:async()=>{if(pause){started();await suspended;}return {availability:'available',granted:['peso'],scopeBindingVersion:1};},
  };
  const load=loadWith({
    '@/lib/db':{db},
    '@/lib/supabase/local-auth':{getLocalFirstAuthUser:async()=>({data:{user:{id:A.user_id}},error:null})},
    '@/lib/health-connect/bridge':{healthConnectBridge:bridge},
    '@/lib/sync/enfileirarOperacao':{
      enfileirarOperacao:async()=>{throw Error('unexpected enqueue');},
      solicitarProcessamentoSync:()=>{},
    },
  });
  const repo=load('lib/repositories/healthConnect.ts');
  try {
    await db.open();
    await db.persons.add({id:A.person_id,user_id:A.user_id});
    const connection=await repo.saveConnectConnection({person_id:A.person_id,types:['peso'],device_ids:{},auto_sync:false},true);
    const time=new Date(Date.now()-3600000).toISOString();
    const input=[{id:'synthetic-health-record',type:'peso',origin:'com.sec.android.app.shealth',time,value:70,lastModified:time}];
    pause=true;
    const pending=assert.rejects(repo.importConnectRecords(connection,input),/vínculo mudou/);
    await Promise.race([entered,pending]);
    await db.health_connect_connections.get(connection.id).then(row=>assert.equal(row.revision,connection.revision));
    await repo.disconnectHealthConnect();
    pause=false;release();
    await pending;
    assert.equal(await db.health_connect_connections.count(),0);
    assert.equal(await db.health_connect_imports.count(),0);
    assert.equal(await db.registros_saude.count(),0);
    assert.equal(await db.syncQueue.count(),0);

    await db.health_connect_connections.put(connection);
    pin=null;
    await assert.rejects(repo.importConnectRecords(connection,input),/no device binding/);
    assert.equal(await db.health_connect_imports.count(),0);
    assert.equal(await db.registros_saude.count(),0);
    assert.equal(await db.syncQueue.count(),0);
  } finally {release();await db.delete();}
});
