'use strict';
// Real VaultDB schema, repository and enqueue adapter; synthetic account and
// explicit fake Premium grant. Never imports real Supabase credentials.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),Module=require('node:module');
require('fake-indexeddb/auto');
if(typeof global.CustomEvent==='undefined')global.CustomEvent=class CustomEvent extends Event{constructor(t,o){super(t);this.detail=o?.detail;}};
global.window=new EventTarget();global.document=new EventTarget();
const root=path.resolve(__dirname,'../..'),cache=new Map(),id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const uid=id(1),pid=id(2),mid=id(3),epoch=id(4),foreign=id(5),stamp='2026-11-26T12:00:00Z';
let checks=0,failAt=0,dispatched=0;
const auth={writer:'premium',epoch,assertCurrent:async()=>{if(++checks===failAt)throw Error('SYNTHETIC_SESSION_CHANGED');}};
function load(rel){const f=path.resolve(root,rel);if(cache.has(f))return cache.get(f).exports;const m=new Module(f,module);m.paths=Module._nodeModulePaths(path.dirname(f));cache.set(f,m);m.require=n=>{
 if(n==='@/lib/supabase/storage')return {deleteFile:async()=>{throw Error('UNEXPECTED_STORAGE');}};
 if(n==='@/lib/supabase/client')return {supabase:{rpc:async()=>{throw Error('UNEXPECTED_REMOTE_RPC');}}};
 if(n==='@/lib/supabase/local-auth')return {getLocalFirstAuthUser:async()=>({data:{user:{id:uid}},error:null})};
 if(n==='@/lib/sync/macro02-authority')return {prepareMacro02ClinicalWrite:async u=>{assert.equal(u,uid);return auth;}};
 if(n==='@/lib/sync/enfileirarOperacao'){const actual=load('lib/sync/enfileirarOperacao.ts');return {...actual,solicitarProcessamentoSync:()=>{assert.equal(require('dexie').default.currentTransaction,null);dispatched++;}};}
 if(n.startsWith('@/')||n.startsWith('.')){const p=n.startsWith('@/')?path.resolve(root,n.slice(2)):path.resolve(path.dirname(f),n);for(const t of [p,p+'.ts',path.join(p,'index.ts')])if(fs.existsSync(t)&&fs.statSync(t).isFile())return load(t);throw Error('IMPORT_NOT_FOUND:'+n);}
 return require(n);
};m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);return m.exports;}
(async()=>{
 const {db}=load('lib/db/index.ts');
 await db.open();try{
 const sites=[['locais','local_id'],['medicos','medico_id'],['farmacias','farmacia_id'],['hospitais','hospital_id']];
 await db.persons.bulkAdd([{id:pid,user_id:uid,name:'Synthetic',synced:true},{id:id(6),user_id:uid,name:'Synthetic two',synced:true},{id:foreign,user_id:foreign,name:'Foreign',synced:true}]);
 const base={id:mid,user_id:uid,person_id:pid,nome:'Synthetic',dosagem:'1 mg',estoque_quantidade:9,macro02_stock_managed:true,estoque_ciclo_id:id(7),created_at:stamp,updated_at:stamp,synced:true};
 const snapshot=async()=>JSON.stringify(await Promise.all(['locais','medicos','farmacias','hospitais','medicamentos','renovacoes','retiradas','syncQueue'].map(t=>db.table(t).toArray())));
 for(let n=0;n<sites.length;n++){
  const [table,field]=sites[n],site=id(20+n),repo=load('lib/repositories/'+table+'.ts')[table+'Repository'];
  await db.table(table).add({id:site,user_id:uid,nome:'Synthetic site',synced:true});
  await db.medicamentos.put({...base,[field]:site});
  await db.medicamentos.put({...base,id:id(40),user_id:foreign,person_id:foreign,[field]:site});
  const foreignBefore=await db.medicamentos.get(id(40));
  let before=await snapshot(),priorDispatch=dispatched;checks=0;failAt=2;
  await assert.rejects(repo.deleteSafe(site),/SYNTHETIC_SESSION_CHANGED/);assert.equal(await snapshot(),before);assert.equal(dispatched,priorDispatch);
  checks=0;failAt=0;
  await db.medicamentos.put({...base,id:id(41),person_id:id(6),[field]:site});
  before=await snapshot();await assert.rejects(repo.deleteSafe(site),/preservados/);assert.equal(await snapshot(),before);
  await db.medicamentos.delete(id(41));await db.renovacoes.put({id:id(42),user_id:uid,person_id:pid,medicamento_id:mid,[field]:site,quantidade:1,data_aquisicao:'2026-11-26',data:'2026-11-26',created_at:stamp,updated_at:stamp,synced:true});
  before=await snapshot();await assert.rejects(repo.deleteSafe(site),/preservados/);assert.equal(await snapshot(),before);
  await db.renovacoes.delete(id(42));
  await repo.deleteSafe(site);
  const q=await db.syncQueue.toArray(),m=q.find(x=>x.table==='medicamentos'),parent=q.find(x=>x.table===table);
  assert.equal(q.length,2);assert(m?.payload.macro02_metadata);assert.equal(m.payload.macro02_metadata.changes[0].before[field],site);assert.equal(m.payload.macro02_metadata.changes[0].after[field],null);assert.equal(parent.operation,'delete');assert.equal(parent.payload.user_id,uid);
  assert.equal(await db.table(table).get(site),undefined);assert.equal((await db.medicamentos.get(mid)).estoque_quantidade,9);assert.deepEqual(await db.medicamentos.get(id(40)),foreignBefore);assert.equal(dispatched,priorDispatch+1);
  await db.syncQueue.clear();await db.medicamentos.clear();
 }
 // A single pure prescription can also be detached by the canonical policy.
 const rxSite=id(80),rxId=id(81);await db.farmacias.add({id:rxSite,user_id:uid,nome:'Synthetic rx site'});await db.medicamentos.put(base);await db.renovacoes.add({id:rxId,user_id:uid,person_id:pid,medicamento_id:mid,farmacia_id:rxSite,data:'2026-11-26',created_at:stamp,updated_at:stamp,synced:true});
 await load('lib/repositories/farmacias.ts').farmaciasRepository.deleteSafe(rxSite);const q=(await db.syncQueue.toArray()).find(x=>x.table==='renovacoes');assert(q?.payload.macro02_metadata);assert.equal(q.payload.macro02_metadata.changes[0].before.farmacia_id,rxSite);assert.equal(q.payload.macro02_metadata.changes[0].after.farmacia_id,null);

 console.log('XXII_P0_SITE_RELATIONAL_CANONICAL_REAL_DEXIE_PASS');
 }finally{db.close();await db.delete();}
})().catch(e=>{console.error(e.name,e.message);process.exitCode=1;});
