'use strict';
// Exact historical source, current source, actual IndexedDB transactions (emulated),
// synthetic identity/authority. This is NOT a reconstruction of the owner's private form.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),ts=require('typescript');
require('fake-indexeddb/auto');
const {default:Dexie}=require('dexie');
const root=path.resolve(__dirname,'../..'),base='c3ce0b9f849d205d50a965d87d883b35fe8ee557';
const git=(...args)=>cp.execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
function loader(ref){
 const cache=new Map();
 function load(file){
  file=path.posix.normalize(file);
  if(cache.has(file))return cache.get(file).exports;
  const src=ref?git('show',ref+':'+file):fs.readFileSync(path.join(root,file),'utf8');
  const m={exports:{}};cache.set(file,m);
  new Function('module','exports','require',ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.posix.join(path.posix.dirname(file),n)+'.ts'):require(n));
  return m.exports;
 }
 return load;
}
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'),uid=id(1),pid=id(2),epoch=id(3),mid=id(4),at='2026-12-06T16:54:00.000Z';
const tables=['medicamentos','doseLogs','renovacoes','retiradas'];
async function attempt(ref,label,expected){
 const load=loader(ref),{runMacro02ResidualTransaction}=load('lib/dose-premium/cutover-residual-transaction.ts');
 const db=new Dexie('p0-causal-'+crypto.randomUUID());db.version(1).stores(Object.fromEntries([...tables,'syncQueue'].map(t=>[t,'id'])));
 const row={id:mid,user_id:uid,person_id:pid,nome:'Produto QA',dosagem:'Apresentação QA',formato:'capsula',cores:['#EC1325','#FACC15'],catalog_snapshot:{reference_id:'fixture'},estoque_quantidade:20,estoque_unidade_por_dose:1,estoque_unidade_medida:'cápsulas',macro02_stock_managed:false,estoque_ciclo_id:null,created_at:at,updated_at:at,synced:false,...(label===undefined?{}:{laboratorio_etiqueta:label})};
 let insertedOrdinary=false,counter=100,transformed=false;
 const host={transaction:fn=>db.transaction('rw',[...tables.map(t=>db.table(t)),db.syncQueue],fn),
 snapshot:async()=>({rows:Object.fromEntries(await Promise.all(tables.map(async t=>[t,await db.table(t).toArray()]))),queue:await db.syncQueue.toArray()}),
 assertDependenciesUnchanged:async()=>{},removeQueue:qid=>db.syncQueue.delete(qid),
 addQueue:async q=>{transformed=true;await db.syncQueue.add(q);},newId:()=>id(++counter),now:()=>at};
 const authority={writer:'premium',epoch,assertCurrent:async()=>{},assertFinalQueue:async()=>{}};
 try{
  const task=()=>runMacro02ResidualTransaction(host,authority,uid,async()=>{
   await db.medicamentos.add(row);
   const payload={...row};delete payload.synced;
   await db.syncQueue.add({id:id(99),chave:'medicamentos:'+mid,table:'medicamentos',operation:'add',payload,updated_at:at});
   insertedOrdinary=true;return mid;
  },'medication-create');
  if(expected==='reject'){
   await assert.rejects(task(),/M02_RESIDUAL_LOCAL_ONLY_MUTATION/);
   assert(insertedOrdinary);assert(!transformed);assert.equal(await db.medicamentos.count(),0);assert.equal(await db.syncQueue.count(),0);
   return {source:ref??'candidate',fixture:'declared label',firstRejection:'M02_RESIDUAL_LOCAL_ONLY_MUTATION',rollback:'row and ordinary outbox absent',remoteWriterInvoked:false};
  }
  assert.equal(await task(),mid);assert.equal(await db.medicamentos.count(),1);assert.equal(await db.syncQueue.count(),1);
  const local=await db.medicamentos.get(mid),q=(await db.syncQueue.toArray())[0];
  assert.equal(local.estoque_quantidade,20);assert.equal(local.laboratorio_etiqueta,label);
  assert.equal(q.payload.macro02_metadata.changes[0].kind,'medication-create');
  assert.equal(q.payload.macro02_metadata.changes[0].after.estoque_quantidade,20);
  assert(!Object.hasOwn(q.payload.macro02_metadata.changes[0].after,'laboratorio_etiqueta'));
  return {source:ref??'candidate',fixture:label===undefined?'no declared label':'declared label',result:'committed local row and one immutable outbox',stock:20,remoteWriterInvoked:false};
 }finally{db.close();await db.delete();}
}
(async()=>{
 const results=[await attempt(base,'Synthetic manufacturer','reject'),await attempt(base,undefined,'pass'),await attempt(null,'Synthetic manufacturer','pass'),await attempt(null,undefined,'pass')];
 const report={candidate:git('rev-parse','HEAD'),base,scope:'Actual historical/current transaction and IndexedDB rollback with synthetic authority; no evidence of original physical field values or live server ACK.',results};
 fs.mkdirSync('artifacts',{recursive:true});fs.writeFileSync('artifacts/p0-causal-differential.json',JSON.stringify(report,null,2));console.log('P0_CAUSAL_DIFFERENTIAL_PASS',JSON.stringify(report));
})().catch(e=>{console.error(e);process.exitCode=1});
