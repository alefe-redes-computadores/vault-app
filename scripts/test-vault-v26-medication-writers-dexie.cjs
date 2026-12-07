'use strict';
// Real VaultDB schema, repository and enqueue adapter; synthetic account and
// explicit fake Premium grant. Never imports real Supabase credentials.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),Module=require('node:module');
require('fake-indexeddb/auto');
if(typeof global.CustomEvent==='undefined')global.CustomEvent=class CustomEvent extends Event{constructor(t,o){super(t);this.detail=o?.detail;}};
global.window=new EventTarget();global.document=new EventTarget();
const root=path.resolve(__dirname,'..'),cache=new Map(),id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const uid=id(1),pid=id(2),mid=id(3),epoch=id(4),foreign=id(5),stamp='2026-11-26T12:00:00Z';
let checks=0,failAt=0,dispatched=0,account=uid;const receipts=new Map();
const auth={writer:'premium',epoch,assertCurrent:async()=>{if(++checks===failAt)throw Error('SYNTHETIC_SESSION_CHANGED');}};
function load(rel){const f=path.resolve(root,rel);if(cache.has(f))return cache.get(f).exports;const m=new Module(f,module);m.paths=Module._nodeModulePaths(path.dirname(f));cache.set(f,m);m.require=n=>{
 if(n==='@/lib/supabase/storage')return {deleteFile:async()=>{throw Error('UNEXPECTED_STORAGE');}};
 if(n==='@/lib/supabase/client')return {supabase:{auth:{getUser:async()=>({data:{user:{id:account}},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},rpc:(name,{p_intent:i})=>{assert.equal(name,'vault_macro02_commit_metadata_r5');return {abortSignal:async()=>{const ack={format:'macro02-metadata-ack-r5',account_id:uid,epoch,operation_id:i.operation_id,request:i,committed:true};receipts.set(i.operation_id,structuredClone(ack));return {data:ack,error:null,status:200};}};}}};
 if(n==='@/lib/dose-notifications')return {cancelDoseNotifications:async()=>{},scheduleDoseNotifications:async()=>{}};
 if(n==='@/lib/notifications')return {cancelMedicationRenewalNotification:async()=>{},scheduleMedicationRenewalNotification:async()=>{}};
 if(n==='@/lib/supabase/local-auth')return {getLocalFirstAuthUser:async()=>({data:{user:{id:account}},error:null})};
 if(n==='@/lib/sync/macro02-authority')return {prepareMacro02ClinicalWrite:async u=>{assert.equal(u,uid);return auth;}};
 if(n==='@/lib/sync/enfileirarOperacao'){const actual=load('lib/sync/enfileirarOperacao.ts');return {...actual,solicitarProcessamentoSync:()=>{assert.equal(require('dexie').default.currentTransaction,null);dispatched++;}};}
 if(n.startsWith('@/')||n.startsWith('.')){const p=n.startsWith('@/')?path.resolve(root,n.slice(2)):path.resolve(path.dirname(f),n);for(const t of [p,p+'.ts',path.join(p,'index.ts')])if(fs.existsSync(t)&&fs.statSync(t).isFile())return load(t);throw Error('IMPORT_NOT_FOUND:'+n);}
 return require(n);
};m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);return m.exports;}

(async()=>{
 const {uniqueCatalogDraftStrengthV26:strength}=load('lib/medications/catalog-review-projection.ts');
 const source={id:'product-qa',regulatoryIdentity:{referenceType:'product',productId:'product-qa'},sources:[{authority:'anvisa'}],activeIngredients:['Synthetic substance']};
 const reference=(...labels)=>({...source,presentations:labels.map(label=>({label,productId:'product-qa'}))});
 assert.equal(strength(reference('10 mg cápsula','10 mg cápsula caixa 30')),'10 mg');
 assert.equal(strength(reference('1.0 mg cápsula','10 mg cápsula')),null);
 assert.equal(strength(reference('10 mg/mL','10 mg')),null);
 assert.equal(strength(reference('10 mg + 20 mg')),null);
 assert.equal(strength({...reference('10 mg'),activeIngredients:['Synthetic A','Synthetic B']}),null);
 assert.equal(strength({...reference('10 mg'),regulatoryIdentity:{referenceType:'substance'}}),null);
 assert.equal(strength({...reference('10 mg'),presentations:[{label:'10 mg',productId:'foreign-product'}]}),null);
 console.log('V14 unique official strength and negative ambiguity contracts PASS');
 const {db}=load('lib/db/index.ts'),{medicamentosRepository:repo}=load('lib/repositories/medicamentos.ts'),transport=load('lib/sync/macro02-metadata-r5.ts'),units=load('lib/dose-premium/historical-unit.ts'),home=load('lib/dose-premium/home-review.ts');
 const assertQueue=async(kind,check)=>{
   const q=await db.syncQueue.toArray();assert.equal(q.length,1);const entry=q[0],intent=entry.payload.macro02_metadata;assert(intent);assert.equal(intent.changes.length,1);assert.equal(intent.changes[0].kind,kind);check(intent.changes[0]);
   const receipt=await transport.sendMacro02MetadataR5(entry,uid);assert.equal(await transport.finalizeMacro02MetadataR5(entry,receipt),true);assert.equal(await db.syncQueue.count(),0);assert.equal(await transport.finalizeMacro02MetadataR5(entry,receipt),false);
 };
 await db.open();
 try{
 await db.persons.add({id:pid,user_id:uid,name:'Synthetic',isDefault:true,synced:true});
 await db.persons.add({id:foreign,user_id:foreign,name:'Foreign synthetic',synced:true});
 const created=await repo.create({person_id:pid,id:mid,nome:'Synthetic product',dosagem:'10 mg',medico:'',tipo_uso:'sos',tipo_receita:'comum',status:'ativo',formato:'capsula',cores:['#FACC15'],laboratorio_etiqueta:'Synthetic label'});
 assert.equal(created,mid);
 await assertQueue('medication-create',c=>{assert.equal(c.after.contexto_clinico_m1.laboratorio_etiqueta_v26,'Synthetic label');assert.deepEqual(c.after.cores,['#FACC15']);});
 assert.equal((await repo.getById(mid,pid)).laboratorio_etiqueta,'Synthetic label');
 await db.medicamentos.update(mid,{estoque_quantidade:30,estoque_ciclo_id:id(7),macro02_stock_managed:true,estoque_unidade_medida:'capsula',estoque_unidade_por_dose:1,updated_at:stamp,synced:true});
 const before=await db.medicamentos.get(mid);
 await repo.update(mid,pid,{nome:'Synthetic edited',dosagem:'10 mg',laboratorio_etiqueta:'Synthetic corrected',cores:['#FACC15','#FF0000'],formato:'capsula',tipo_uso:'sos',estoque_quantidade:30,estoque_unidade_medida:'capsula',estoque_unidade_por_dose:1});
 await assertQueue('medication-metadata',c=>{assert.equal(c.after.contexto_clinico_m1.laboratorio_etiqueta_v26,'Synthetic corrected');assert.deepEqual(c.after.cores,['#FACC15','#FF0000']);assert.equal(c.after.estoque_quantidade,30);assert.equal(c.after.estoque_ciclo_id,id(7));assert.equal(c.before.estoque_quantidade,c.after.estoque_quantidade);});
 assert.equal((await db.medicamentos.get(mid)).laboratorio_etiqueta,before.laboratorio_etiqueta);
 assert.equal((await repo.getById(mid,pid)).laboratorio_etiqueta,'Synthetic corrected');
 const med=await repo.getById(mid,pid),presentation=home.administrationPresentation(med);
 await repo.saveHabitualDoseUnit(mid,pid,presentation,units.declareDoseUnit('capsule','declared'));
 await assertQueue('medication-metadata',c=>assert.equal(c.after.contexto_clinico_m1.dose_habitual_r02.unit.unidade_dose,'capsule'));
 await repo.savePreferredManufacturerV26(mid,pid,'Synthetic preferred');
 await assertQueue('medication-metadata',c=>{assert.equal(c.after.contexto_clinico_m1.fabricante_preferido_v26,'Synthetic preferred');assert.equal(c.after.contexto_clinico_m1.dose_habitual_r02.unit.unidade_dose,'capsule');});
 await repo.savePreferredManufacturerV26(mid,pid,'Outdated local',true);assert.equal(await db.syncQueue.count(),0);
 db.close();await db.open();const persisted=await repo.getById(mid,pid);
 assert.equal(persisted.contexto_clinico_m1.fabricante_preferido_v26,'Synthetic preferred');
 assert.equal(home.canonicalHomeDoseDefault(home.administrationReview(persisted,{user_id:uid,person_id:pid})).unidade_dose,'capsule');
 const stable=await db.medicamentos.get(mid);
 db.syncQueue.hook('creating',()=>{throw Error('SYNTHETIC_OUTBOX_FAILURE');});
 await assert.rejects(repo.update(mid,pid,{cores:['#FF0000'],laboratorio_etiqueta:'Rejected'}),/SYNTHETIC_OUTBOX_FAILURE/);
 assert.deepEqual(await db.medicamentos.get(mid),stable);assert.equal(await db.syncQueue.count(),0);
 await assert.rejects(repo.update(mid,foreign,{cores:['#FF0000']}));
 account=foreign;await assert.rejects(repo.savePreferredManufacturerV26(mid,pid,'Rejected foreign'));account=uid;
 assert.deepEqual(await db.medicamentos.get(mid),stable);assert.equal(await db.syncQueue.count(),0);
 console.log('V13 V16 V19 REAL REPOSITORY + REAL DEXIE SCHEMA + COMBINED EDIT + DURABLE PREFERENCE + ROLLBACK + SYNTHETIC ACK PASS');
 }finally{db.close();await db.delete();}
})().catch(e=>{console.error(e);process.exitCode=1;});
