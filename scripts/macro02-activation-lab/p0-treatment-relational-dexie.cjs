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
 const {db}=load('lib/db/index.ts'),{tratamentosRepository}=load('lib/repositories/tratamentos.ts');
 await db.open();try{
 await db.persons.add({id:pid,user_id:uid,name:'Synthetic',isDefault:true,synced:true});
 await db.medicamentos.add({id:mid,user_id:uid,person_id:pid,nome:'Synthetic',dosagem:'1 mg',tipo_uso:'continuo',estoque_quantidade:9,estoque_unidade_medida:'comprimido',estoque_unidade_por_dose:1,macro02_stock_managed:true,estoque_ciclo_id:id(7),created_at:stamp,updated_at:stamp,synced:true,tratamento_ids:[]});
 const tid=id(8);
 const snapshot=async()=>JSON.stringify([await db.tratamentos.toArray(),await db.medicamentos.toArray(),await db.syncQueue.toArray()]);
 let before=await snapshot();checks=0;failAt=2;
 await assert.rejects(tratamentosRepository.createWithResult({id:tid,person_id:pid,nome:'Synthetic treatment',status:'ativo',medicamento_ids:[mid]}),/SYNTHETIC_SESSION_CHANGED/);
 assert.equal(await snapshot(),before);assert.equal(dispatched,0);
 checks=0;failAt=0;
 await tratamentosRepository.createWithResult({id:tid,person_id:pid,nome:'Synthetic treatment',status:'ativo',medicamento_ids:[mid]});
 let q=await db.syncQueue.toArray();assert.equal(q.length,2);
 let m=q.find(x=>x.table==='medicamentos');assert(m?.payload.macro02_metadata);assert.equal(m.payload.macro02_metadata.epoch,epoch);
 assert.deepEqual(m.payload.macro02_metadata.changes[0].before.tratamento_ids,[]);
 assert.deepEqual(m.payload.macro02_metadata.changes[0].after.tratamento_ids,[tid]);
 assert.equal((await db.medicamentos.get(mid)).estoque_quantidade,9);assert.equal(dispatched,1);
 // Synthetic fixture setup only; no production acknowledgment.
 await db.syncQueue.clear();await db.medicamentos.update(mid,{synced:true});await db.tratamentos.update(tid,{synced:true});
 await tratamentosRepository.update(tid,pid,{medicamento_ids:[]});
 q=await db.syncQueue.toArray();m=q.find(x=>x.table==='medicamentos');assert(m?.payload.macro02_metadata);
 assert.deepEqual(m.payload.macro02_metadata.changes[0].before.tratamento_ids,[tid]);assert.deepEqual(m.payload.macro02_metadata.changes[0].after.tratamento_ids,[]);
 assert.equal((await db.medicamentos.get(mid)).estoque_quantidade,9);assert.equal(dispatched,2);
 console.log('XXII_P0_TREATMENT_RELATIONAL_CANONICAL_REAL_DEXIE_PASS');
 }finally{db.close();await db.delete();}
})().catch(e=>{console.error(e.name,e.message);process.exitCode=1;});
