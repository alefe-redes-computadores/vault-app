'use strict';
// Two isolated real VaultDB schemas + canonical repository and settings CAS merge.
// No real cloud account. CAS server/transport boundary is synthetic.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
require('fake-indexeddb/auto');const Dexie=require('dexie').default;
const uid='30000000-0000-4000-8000-000000000001',pid='30000000-0000-4000-8000-000000000002',other='30000000-0000-4000-8000-000000000003',foreign='30000000-0000-4000-8000-000000000004';
let instant=Date.parse('2026-12-06T10:00:00Z');const RealDate=Date;global.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[instant]));}static now(){return instant;}};
const step=()=>{instant+=1000;return new Date().toISOString();};
function device(name){
 const cache=new Map();class IsolatedDexie extends Dexie{constructor(dbName,...args){super(dbName+'-ce13-'+name,...args);}}
 function load(file){file=path.resolve(file);if(!/\.tsx?$/.test(file))return require(file);if(cache.has(file))return cache.get(file).exports;const m=new Module(file,module);cache.set(file,m);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m.require=id=>{
  if(id==='dexie')return IsolatedDexie;
  if(id==='@/lib/supabase/storage')return {deleteFile:async()=>{throw Error('unexpected remote storage');}};
  if(id.startsWith('@/')||id.startsWith('.')){const b=id.startsWith('@/')?path.resolve(id.slice(2)):path.resolve(path.dirname(file),id);const resolved=[b+'.ts',b+'.tsx',path.join(b,'index.ts'),b].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());if(!resolved)throw Error('Missing '+id+' from '+file);return load(resolved);}
  return require(id);};
  m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);return m.exports;
 }
 return {db:load('lib/db/index.ts').db,repo:load('lib/repositories/brainV5AlertLedger.ts').brainV5AlertLedgerRepository,settings:load('lib/repositories/settings.ts'),brain:load('lib/health-intelligence/brain-v5.ts')};
}
const a=device('A'),b=device('B');
const base={id:'qa-signal',kind:'observation',categoria:'rotina',titulo:'Observação QA',mensagem:'Fato A',urgencia:'media',confianca:'alta',amostra:1,entidadeTipo:'medicamento',entidadeId:'qa-med',evidencias:['Fato documentado'],fontesInternas:['Registros QA']};
let remote;const pick=rows=>rows.find(x=>x.person_id===pid&&x.insight_id===base.id);
async function sync(d){const q=(await d.db.syncQueue.toArray()).filter(x=>x.table==='settings');for(const item of q){const local=await d.db.settings.where('user_id').equals(uid).toArray(),patch=d.settings.buildSettingsLedgerPatch(item.payload,local,remote?[remote]:[],remote);assert.equal(patch.settings_ledger_cas,remote?.updated_at??'insert');const {settings_ledger_cas,...fields}=patch;remote={...(remote??item.payload),...fields,id:remote?.id??item.payload.id,user_id:uid,updated_at:step(),synced:true};const prior=await d.db.settings.get(remote.id);await d.db.settings.put(d.settings.mergeIncomingSettings(prior,remote,uid,false));await d.db.syncQueue.delete(item.id);}}
async function pull(d){const local=await d.db.settings.get(remote.id);await d.db.settings.put(d.settings.mergeIncomingSettings(local,remote,uid,Boolean(await d.db.syncQueue.count())));}
(async()=>{
 for(const d of [a,b])await d.db.persons.bulkAdd([{id:pid,user_id:uid},{id:other,user_id:uid},{id:foreign,user_id:'foreign-account'}]);
 await a.repo.reconcile(uid,pid,[base]);const first=pick(await a.repo.getAll(uid));assert.equal(first.episode,1);assert.equal(await a.db.syncQueue.count(),1);
 await a.repo.reconcile(uid,pid,[base]);assert.equal(await a.db.syncQueue.count(),1);
 await sync(a);await pull(b);assert.equal(pick(await b.repo.getAll(uid)).material_fingerprint,first.material_fingerprint);
 step();await a.repo.reconcile(uid,pid,[{...base,mensagem:'Fato B'}]);step();await b.repo.reconcile(uid,pid,[{...base,mensagem:'Fato C'}]);await sync(b);await sync(a);await pull(b);
 const merged=pick(await b.repo.getAll(uid));assert.deepEqual(merged.episode_material_changes.map(x=>x.snapshot.mensagem),['Fato B','Fato C']);assert.equal(merged.snapshot.mensagem,'Fato C');
 step();await a.repo.reconcile(uid,pid,[]);await sync(a);await pull(b);assert.equal(pick(await b.repo.getAll(uid)).state,'resolved');
 step();await b.repo.reconcile(uid,pid,[base]);await sync(b);await pull(a);const next=pick(await a.repo.getAll(uid));assert.equal(next.episode,2);assert.equal(next.previous_episodes[0].material_changes.length,2);
 const before=JSON.stringify(await a.repo.getAll(uid));a.db.close();await a.db.open();assert.equal(JSON.stringify(await a.repo.getAll(uid)),before);
 await a.repo.reconcile(uid,other,[{...base,id:'other-signal'}]);assert.equal(pick(await a.repo.getAll(uid)).episode,2);assert((await a.repo.getAll(uid)).some(x=>x.person_id===other));assert.deepEqual(await a.repo.getAll('foreign-account'),[]);
 // Retention pressure: all active and confirmed-dose historical evidence survive; ordinary closed budget remains bounded.
 const pressure=Array.from({length:1250},(_,i)=>({...base,id:'pressure-'+i,entidadeId:'m-'+i}));const active=a.brain.reconcileBrainV5(pid,pressure,[],step());assert.equal(active.length,1250);const protectedDose=a.brain.reconcileBrainV5(pid,[{...base,id:'quantidade-confirmada-qa'}],[],step());const closed=a.brain.reconcileBrainV5(pid,[],[...active,...protectedDose],step());assert.equal(closed.filter(x=>!x.insight_id.startsWith('quantidade-confirmada-')).length,1200);assert(closed.some(x=>x.insight_id==='quantidade-confirmada-qa'));
 console.log('CE13 two real VaultDB devices, repository outbox, concurrent material revisions, CAS merge, recurrence, reopen, person scope and retention pressure PASS (synthetic CAS server)');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await a.db.delete();await b.db.delete();});
