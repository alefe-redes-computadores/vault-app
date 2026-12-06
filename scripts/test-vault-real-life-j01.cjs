'use strict';
// Real M1/M2 local repositories + Dexie and existing outbox + M1 transport adapter.
// Synthetic account, exam names and remote CAS port only.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
require('fake-indexeddb/auto');const Dexie=require('dexie').default;
const db=new Dexie('vault-j01-journey');
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'),uid=id(1),pid=id(2),foreign=id(3),origin=id(4),review=id(5);
db.version(1).stores(Object.fromEntries(['persons','consultas','medicos','locais','exam_orders','exam_order_items','exam_sessions','exam_session_items','clinical_assets','clinical_asset_links','consultation_exam_order_links','syncQueue'].map(t=>[t,'id,user_id,person_id,[user_id+person_id],order_id,session_id,exam_order_item_id,asset_id,chave'])));
const remote=new Map();function rows(table){if(!remote.has(table))remote.set(table,new Map());return remote.get(table);}
const supabase={from(table){
 function read(filters){return [...rows(table).values()].filter(x=>filters.every(([k,v])=>x[k]===v));}
 function query(mode,payload){const filters=[];const q={eq(k,v){filters.push([k,v]);return q;},async maybeSingle(){return {data:structuredClone(read(filters)[0]||null),error:null};},select(){return q;},then(resolve,reject){return Promise.resolve().then(()=>{const found=read(filters);if(mode==='update')for(const x of found)rows(table).set(x.id,structuredClone(payload));return {data:found.map(x=>({id:x.id})),error:null};}).then(resolve,reject);}};return q;}
 return {select(){return query('read');},update(payload){return query('update',payload);},async insert(payload){if(rows(table).has(payload.id))return {error:{code:'23505',message:'duplicate synthetic'}};rows(table).set(payload.id,structuredClone(payload));return {error:null};}};
}};
let failQueue=false;const cache=new Map();
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const m=new Module(file,module);cache.set(file,m);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m.require=name=>{
 if(name==='@/lib/db')return {db};
 if(name==='@/lib/supabase/local-auth')return {getLocalFirstAuthUser:async()=>({data:{user:{id:uid}},error:null})};
 if(name==='@/lib/supabase/client')return {supabase};
 if(name==='@/lib/sync/enfileirarOperacao'){const real=load('lib/sync/enfileirarOperacao.ts');return {...real,enfileirarOperacao:async(...args)=>{if(failQueue)throw Error('synthetic outbox failure');return real.enfileirarOperacao(...args);}};}
 if(name.startsWith('@/')||name.startsWith('.')){const base=name.startsWith('@/')?path.resolve(name.slice(2)):path.resolve(path.dirname(file),name);const resolved=[base+'.ts',base+'.tsx',path.join(base,'index.ts'),base].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());if(!resolved)throw Error('Unknown dependency '+name);return load(resolved);}
 return require(name);};m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);return m.exports;}
(async()=>{
 const m1=load('lib/clinical-exams-m1/repository.ts'),m2=load('lib/clinical-exams-m2/repository.ts'),d=load('lib/clinical-exams-m2/domain.ts'),sync=load('lib/clinical-exams-m1/sync.ts');
 await db.persons.bulkAdd([{id:pid,user_id:uid},{id:foreign,user_id:id(99)}]);
 await db.consultas.bulkAdd([{id:origin,user_id:uid,person_id:pid},{id:review,user_id:uid,person_id:pid}]);
 const order=await m1.createExamOrderM1({personId:pid,kind:'medical_request',title:'Pedido QA',items:Array.from({length:20},(_,i)=>'Exame sintético '+(i+1)),requestedOn:'2026-11-20',consultationId:origin});
 const items=await db.exam_order_items.toArray(),itemIds=items.map(x=>x.id);
 assert.equal(items.length,20);
 const opts={personId:pid,orderId:order,itemIds,scheduledAt:'2026-12-07T10:30:00Z',timeZone:'America/Sao_Paulo',laboratoryName:'Laboratório QA',prepSource:'documento',prepMinutes:720,prepInstructions:'Orientação QA transcrita',prepConfirmedByUser:true,prepReminderOptIn:true,appointmentReminderOptIn:true,resultReminderOptIn:true,expectedResultAt:'2026-12-10T12:00:00Z',labProtocolCode:'QA-123'};
 await assert.rejects(m2.scheduleExamSessionM2({...opts,prepSource:''}),/fonte/);
 const sid=await m2.scheduleExamSessionM2(opts);assert.equal(await db.exam_sessions.count(),1);assert.equal(await db.exam_session_items.count(),20);
 const project=async()=>d.projectExamWorkspaceM2(await db.exam_orders.toArray(),await db.exam_order_items.toArray(),await db.exam_sessions.toArray(),await db.exam_session_items.toArray(),uid,pid);
 const asOf=Date.parse('2026-12-06T12:00:00Z');
 let plan=d.planExamRemindersM2(await project(),asOf);assert.equal(plan.length,2);assert.equal(plan.find(x=>x.kind==='prep').at,Date.parse('2026-12-06T22:30:00Z'));
 await assert.rejects(m2.scheduleExamSessionM2(opts),/pendente|ativa/);
 const row=()=>db.exam_sessions.get(sid);
 const asset=id(20);await db.clinical_assets.add({id:asset,user_id:uid,person_id:pid,deleted_at:null});await db.clinical_asset_links.add({id:id(21),user_id:uid,person_id:pid,asset_id:asset,entity_type:'exam_session',entity_id:sid,role:'protocol',deleted_at:null});
 const add={kind:'add',id:id(22),label:'Documento QA',sourceAssetId:asset};
 await assert.rejects(m2.updateExamPreparationM2(foreign,sid,(await row()).updated_at,add),/conta/);
 await assert.rejects(m2.updateExamPreparationM2(pid,sid,(await row()).updated_at,{...add,sourceAssetId:id(77)}),/Documento/);
 let before=await row();const oldQueue=await db.syncQueue.toArray();failQueue=true;
 await assert.rejects(m2.updateExamPreparationM2(pid,sid,before.updated_at,add),/outbox/);assert.deepEqual(await row(),before);assert.deepEqual(await db.syncQueue.toArray(),oldQueue);failQueue=false;
 await m2.updateExamPreparationM2(pid,sid,before.updated_at,add);
 await assert.rejects(m2.updateExamPreparationM2(pid,sid,before.updated_at,{kind:'toggle',id:add.id,checked:true}),/alterada/);
 await m2.updateExamPreparationM2(pid,sid,(await row()).updated_at,{kind:'toggle',id:add.id,checked:true});
 assert(d.readExamPreparationNoteM2((await row()).note).items[0].checkedAt);
 assert.equal(d.readExamPreparationNoteM2((await row()).note).reportedAt,null,'checklist is not clinical confirmation');
 // Execute actual M1 sync adapter on existing outbox snapshots. Remote is a simulated CAS port.
 const types=['exam_orders','exam_order_items','exam_sessions','exam_session_items','consultation_exam_order_links'];
 for(const table of types)for(const q of (await db.syncQueue.toArray()).filter(q=>q.table===table)){await sync.syncClinicalExamM1(q,uid);await sync.syncClinicalExamM1(q,uid);}
 assert.equal(rows('exam_sessions').size,1);assert.equal(rows('exam_sessions').get(sid).note,(await row()).note);
 assert.equal(rows('consultation_exam_order_links').size,1);
 await db.syncQueue.clear(); // exact acknowledged batch in fixture; native processor not asserted.
 await assert.rejects(m2.rescheduleExamSessionM2(pid,sid,{...opts,scheduledAt:'2026-12-08T10:30:00Z',prepSource:''}),/fonte/);
 const nextId=await m2.rescheduleExamSessionM2(pid,sid,{...opts,scheduledAt:'2026-12-08T10:30:00Z'});
 assert.equal((await row()).status,'cancelled');assert(d.readExamPreparationNoteM2((await row()).note).items[0].checkedAt);
 assert.equal(d.readExamPreparationNoteM2((await db.exam_sessions.get(nextId)).note).items.length,0);
 plan=d.planExamRemindersM2(await project(),asOf);assert.equal(plan.length,2);assert(plan.every(x=>x.sessionId===nextId));
 assert.equal(plan.find(x=>x.kind==='prep').at,Date.parse('2026-12-07T22:30:00Z'));
 await m2.recordExamSessionProgressM2(pid,nextId,itemIds.map(itemId=>({itemId,action:'collected'})));
 assert.equal((await db.exam_sessions.get(nextId)).status,'completed');
 assert.equal((await db.exam_order_items.toArray()).filter(i=>i.status==='collected').length,20);
 assert.equal(d.planExamRemindersM2(await project(),asOf).filter(x=>x.kind==='result').length,1);
 for(const itemId of itemIds)await m2.recordExamResultM2(pid,itemId,'Resultado factual sintético','2026-12-09T12:00:00Z');
 assert.equal(d.planExamRemindersM2(await project(),asOf).length,0);
 const returnId=await m2.linkExamReviewConsultationM2(pid,order,review);assert.equal(await m2.linkExamReviewConsultationM2(pid,order,review),returnId);
 assert.equal(await db.consultation_exam_order_links.count(),2);
 // Independent, structurally different journey: no fasting, non-Brazilian zone,
 // partial collection, concurrent sessions, evidence removed and cancelled.
 const otherOrder=await m1.createExamOrderM1({personId:pid,kind:'medical_request',title:'Procedimentos QA B',items:['Procedimento A','Procedimento B','Procedimento C'],requestedOn:'2027-02-01'});
 const otherItems=(await db.exam_order_items.toArray()).filter(x=>x.order_id===otherOrder).map(x=>x.id);
 const base={personId:pid,orderId:otherOrder,timeZone:'Europe/Lisbon',appointmentReminderOptIn:true,scheduledAt:'2027-02-10T09:45:00Z'};
 const a=await m2.scheduleExamSessionM2({...base,itemIds:otherItems.slice(0,2)});
 const b=await m2.scheduleExamSessionM2({...base,itemIds:otherItems.slice(2),prepSource:'profissional',prepInstructions:'Orientação de preparo QA sem jejum',prepMinutes:90,prepConfirmedByUser:true,prepReminderOptIn:true});
 const at=Date.parse('2027-02-09T00:00:00Z');
 let otherPlan=d.planExamRemindersM2(await project(),at);assert.equal(otherPlan.length,3);
 assert.equal(otherPlan.filter(x=>x.sessionId===a&&x.kind==='prep').length,0);
 assert.equal(otherPlan.find(x=>x.sessionId===b&&x.kind==='prep').at,Date.parse('2027-02-10T08:15:00Z'));
 await m2.recordExamSessionProgressM2(pid,a,[{itemId:otherItems[0],action:'collected'}]);
 assert.equal((await db.exam_sessions.get(a)).status,'scheduled');
 await m2.cancelExamSessionM2(pid,b);otherPlan=d.planExamRemindersM2(await project(),at);
 assert.equal(otherPlan.length,1);assert.equal(otherPlan[0].sessionId,a);
 assert.equal((await db.exam_order_items.get(otherItems[0])).status,'collected');
 assert.equal((await db.exam_order_items.get(otherItems[2])).status,'pending');
 assert.equal(d.planExamRemindersM2(await project(),Date.parse('2027-02-11T00:00:00Z')).length,0);
 assert.equal((await db.exam_sessions.get(a)).status,'scheduled','passage of time is not a clinical transition');
 const original=await db.exam_sessions.get(a);
 assert.equal(d.projectExamPreparationM2(original,at).startsAt,null);
 const docId=id(31),docLink=id(32);await db.clinical_assets.add({id:docId,user_id:uid,person_id:pid,storage_bucket:'clinical-private',deleted_at:null});await db.clinical_asset_links.add({id:docLink,user_id:uid,person_id:pid,asset_id:docId,entity_type:'exam_session',entity_id:a,role:'protocol',deleted_at:null});
 const docPrep={kind:'document-preparation',sourceAssetId:docId,instructions:'Orientação de documento QA sem duração',minutes:null,reminder:false,confirmed:true};
 await assert.rejects(m2.updateExamPreparationM2(pid,a,original.updated_at,{...docPrep,reminder:true}),/duração/);
 await assert.rejects(m2.updateExamPreparationM2(pid,a,original.updated_at,{...docPrep,sourceAssetId:asset}),/vinculado/);
 await m2.updateExamPreparationM2(pid,a,original.updated_at,docPrep);const docUpdated=await db.exam_sessions.get(a);assert.equal(docUpdated.prep_confirmed_by_user,true);assert.equal(docUpdated.prep_minutes,null);assert.equal(d.readExamPreparationNoteM2(docUpdated.note).instructionSourceAssetId,docId);assert.equal(d.projectExamPreparationM2(docUpdated,at).startsAt,null);await assert.rejects(m2.updateExamPreparationM2(pid,a,docUpdated.updated_at,docPrep),/Já existe/);
 const policy=load('lib/clinical-exams-m3/policy.ts');const authLink={id:id(33),user_id:uid,person_id:pid,asset_id:docId,entity_type:'exam_order_item',entity_id:otherItems[1],role:'protocol',note:policy.EXAM_AUTHORIZATION_NOTE_M3,deleted_at:null};await db.clinical_asset_links.add(authLink);
 const auth=async()=>policy.authorizedExamItemIdsM3(await db.clinical_assets.toArray(),await db.clinical_asset_links.toArray(),otherItems,uid,pid);assert.deepEqual([...await auth()],[otherItems[1]]);await db.clinical_asset_links.update(authLink.id,{deleted_at:new Date(at).toISOString()});assert.equal((await auth()).size,0);console.log('J01 document preparation and per-item authorization evidence PASS');
 const changed={...original,prep_minutes:45,prep_instructions:'Outra instrução QA',prep_confirmed_by_user:true};
 assert.equal(d.projectExamPreparationM2(changed,at).startsAt,Date.parse('2027-02-10T09:00:00Z'));
 const serverPrecisionSession={...changed,scheduled_at:'2027-02-10T09:45:00.123456+00:00'};
 assert.equal(d.projectExamPreparationM2(serverPrecisionSession,at).startsAt,Date.parse('2027-02-10T09:00:00.123Z'));
 assert.equal(d.projectExamPreparationM2({...changed,prep_instructions:null},at).startsAt,null);
 assert.equal(d.projectExamPreparationM2(changed,Date.parse('2027-02-11T00:00:00Z')).state,'unconfirmed');
 const reminder={kind:'reminder',enabled:true};
 await assert.rejects(m2.updateExamPreparationM2(pid,a,docUpdated.updated_at,reminder),/início previsto/);
 const futureSession={...docUpdated,scheduled_at:new Date(Date.now()+86400000).toISOString(),prep_minutes:45};
 await db.exam_sessions.put(futureSession);
 await m2.updateExamPreparationM2(pid,a,futureSession.updated_at,reminder);
 const enabled=await db.exam_sessions.get(a);
 assert.equal(enabled.prep_reminder_opt_in,true);
 assert.equal(enabled.note,futureSession.note);
 assert(d.planExamRemindersM2(await project(),Date.now()).some(x=>x.kind==='prep'&&x.sessionId===a));
 await assert.rejects(m2.updateExamPreparationM2(pid,a,futureSession.updated_at,{...reminder,enabled:false}),/alterada/);
 await m2.updateExamPreparationM2(pid,a,enabled.updated_at,{...reminder,enabled:false});
 assert.equal((await db.exam_sessions.get(a)).prep_reminder_opt_in,false);
 assert(!d.planExamRemindersM2(await project(),Date.now()).some(x=>x.kind==='prep'&&x.sessionId===a));
 await db.exam_sessions.put(docUpdated);
 const canonical=load('lib/health-intelligence/canonical-exam-context.ts');
 const v5=load('lib/health-intelligence/brain-v5.ts');
 const evidence=load('lib/health-intelligence/brain-evidence-context.ts');
 const brainContext={userId:uid,personId:pid,medicamentos:[],doseLogs:[],renovacoes:[],tratamentos:[],registrosSaude:[],consultas:[],exames:[],cirurgias:[],cids:[],documentos:[],retiradas:[],canonicalExams:{rows:await project(),consultationLinks:await db.consultation_exam_order_links.toArray()}};
 const signals=canonical.buildCanonicalExamInsights(brainContext,new Date(at));
 assert.equal(signals.filter(x=>x.entidadeId===a).length,1,'one session not one alert per item');
 assert(!signals.some(x=>x.entidadeId===b),'cancelled session is not current');
 const signal=signals.find(x=>x.entidadeId===a);
 const first=v5.reconcileBrainV5(pid,[signal],[],new Date(at).toISOString())[0];
 const after=canonical.buildCanonicalExamInsights(brainContext,new Date('2027-02-11T00:00:00Z')).find(x=>x.entidadeId===a);
 const updated=v5.reconcileBrainV5(pid,[after],[first],'2027-02-11T00:00:00Z')[0];
 assert.equal(updated.key,first.key);assert.equal(updated.episode,1);assert.equal(updated.episode_material_changes.length,1);
 assert.match(after.mensagem,/sem confirmação/);
 assert(canonical.canonicalExamBoundaries(brainContext,at).includes(Date.parse('2027-02-10T09:45:00Z')));
 const projected=evidence.projectBrainEvidenceContext(first,{userId:uid,personId:pid},brainContext,new Date(at).toISOString());
 assert(projected.relations.some(x=>x.kind==='exam_session'&&x.id===a&&x.href.includes('sessao='+a)));
 assert.equal(projected.unresolvedReferences,0);
 assert.equal(canonical.buildCanonicalExamInsights({...brainContext,personId:foreign},new Date(at)).length,0);
 assert.equal(canonical.buildCanonicalExamInsights({...brainContext,canonicalExams:{rows:[],consultationLinks:[]}},new Date(at)).length,0);
 const closed=v5.reconcileBrainV5(pid,[],[updated],'2027-02-11T01:00:00Z')[0];assert.equal(closed.closure_reason,'not_reported');
 console.log('J01 canonical Brain projection: stable identity, temporal reevaluation, exact routes, evidence removal and scope PASS');
 console.log('GENERALIZATION J01: independent modalities, no preparation, 90/45 minutes, concurrent commitments, partial completion, cancellation, passage of time and evidence removal PASS');
 console.log('J01 real M1/M2 + Dexie + outbox + synthetic M1 transport: 20 items, one session, preparation, checklist, rollback, scope, rebook, collection, results, review PASS');
})().finally(()=>db.delete()).catch(e=>{console.error(e);process.exitCode=1;});
