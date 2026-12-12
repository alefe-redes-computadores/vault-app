'use strict';
// Two isolated real VaultDB schemas + canonical repository and settings CAS merge.
// No real cloud account. CAS server/transport boundary is synthetic.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
require('fake-indexeddb/auto');const Dexie=require('dexie').default;
let activeUid;
const uid='30000000-0000-4000-8000-000000000001',pid='30000000-0000-4000-8000-000000000002',other='30000000-0000-4000-8000-000000000003',foreign='30000000-0000-4000-8000-000000000004';
activeUid=uid;
let instant=Date.parse('2026-12-06T10:00:00Z');const RealDate=Date;global.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[instant]));}static now(){return instant;}};
const step=()=>{instant+=1000;return new Date().toISOString();};
function device(name){
 const cache=new Map();class IsolatedDexie extends Dexie{constructor(dbName,...args){super(dbName+'-ce13-'+name,...args);}}
 function load(file){file=path.resolve(file);if(!/\.tsx?$/.test(file))return require(file);if(cache.has(file))return cache.get(file).exports;const m=new Module(file,module);cache.set(file,m);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m.require=id=>{
  if(id==='dexie')return IsolatedDexie;
  if(id==='@/lib/supabase/local-auth')return {requireLocalFirstUserId:async()=>activeUid};
  if(id==='@/lib/supabase/storage')return {deleteFile:async()=>{throw Error('unexpected remote storage');}};
  if(id.startsWith('@/')||id.startsWith('.')){const b=id.startsWith('@/')?path.resolve(id.slice(2)):path.resolve(path.dirname(file),id);const resolved=[b+'.ts',b+'.tsx',path.join(b,'index.ts'),b].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());if(!resolved)throw Error('Missing '+id+' from '+file);return load(resolved);}
  return require(id);};
  m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);return m.exports;
 }
 return {db:load('lib/db/index.ts').db,repo:load('lib/repositories/brainV5AlertLedger.ts').brainV5AlertLedgerRepository,settings:load('lib/repositories/settings.ts'),brain:load('lib/health-intelligence/brain-v5.ts'),inbox:load('lib/repositories/notificationInbox.ts'),native:load('lib/notification-inbox/native.ts'),domain:load('lib/notification-inbox/domain.ts'),nav:load('lib/notification-inbox/navigation.ts')};
}
const a=device('A'),b=device('B');
let remote;async function sync(d){
 const q=(await d.db.syncQueue.toArray()).filter(x=>x.table==='settings');
 for(const item of q){
  const local=await d.db.settings.where('user_id').equals(uid).toArray(),patch=d.settings.buildSettingsLedgerPatch(item.payload,local,remote?[remote]:[],remote);
  assert.equal(patch.settings_ledger_cas,remote?.updated_at??'insert');
  const {settings_ledger_cas,...fields}=patch;remote={...(remote??item.payload),...fields,id:remote?.id??item.payload.id,user_id:uid,updated_at:step(),synced:true};
  if(patch.notification_inbox)assert(d.domain.inboxReceiptContains(patch.notification_inbox,remote.notification_inbox,uid));
  const prior=await d.db.settings.get(remote.id);await d.db.settings.put(d.settings.mergeIncomingSettings(prior,remote,uid,false));await d.db.syncQueue.delete(item.id);
 }
}
async function pull(d){const local=await d.db.settings.get(remote.id);await d.db.settings.put(d.settings.mergeIncomingSettings(local,remote,uid,Boolean(await d.db.syncQueue.count())));}
const origin='qa-order',session='qa-session',med='qa-med';
const common={user_id:uid,person_id:pid,deleted_at:null};
const native=(id,minutes,extra,title='Lembrete QA',body='Conteúdo original QA')=>({id,title,body,schedule:{at:new Date(instant+minutes*60000)},extra:{userId:uid,personId:pid,...extra}});
const exam=(id,minutes,sid=session,order=origin)=>native(id,minutes,{type:'health_event',eventKind:'exame_m2',eventId:sid,targetRoute:'/saude/exames/pedidos?id='+order+'&sessao='+sid});
(async()=>{
 for(const d of [a,b]){
  await d.db.persons.bulkAdd([{id:pid,user_id:uid},{id:other,user_id:uid},{id:foreign,user_id:'foreign-account'}]);
  await d.db.exam_orders.add({...common,id:origin});await d.db.exam_sessions.add({...common,id:session,order_id:origin});
  await d.db.medicamentos.add({...common,id:med,nome:'QA'});
 }
 const {domain,inbox,native:bridge}=a;
 const plan=exam(11,120);let pending=[];
 await bridge.scheduleWithInbox([plan],async rows=>{pending=rows;});
 const original=(await inbox.readNotificationInbox(uid))[0];assert(original.accepted_at);assert.equal(domain.communicationState(original,instant),'agendada');assert.equal(domain.inboxRows([original],uid,pid,instant).length,0);assert.equal(domain.isInboxUnread(original),false);
 await bridge.scheduleWithInbox([plan],async rows=>assert.equal(rows[0].extra.vaultInboxId,pending[0].extra.vaultInboxId));
 assert.equal((await inbox.readNotificationInbox(uid)).length,1);
 assert.equal(await a.nav.resolveInboxDestination(original,uid,pid),'/saude/exames/pedidos?id='+origin+'&sessao='+session);
 assert.equal(await a.nav.resolveInboxDestination(original,uid,other),null);
 await a.db.exam_sessions.update(session,{person_id:other});assert.equal(await a.nav.resolveInboxDestination(original,uid,pid),null);await a.db.exam_sessions.update(session,{person_id:pid});
 instant+=121*60000;assert.equal(domain.communicationState(original,instant),'entrega_desconhecida');assert.equal(domain.inboxRows([original],uid,pid,instant).length,1);assert.equal(domain.isInboxUnread(original),false);
 await bridge.observeInboxNative(pending[0].extra);let first=(await inbox.readNotificationInbox(uid))[0];assert(first.delivered_at);assert(domain.isInboxUnread(first));
 await bridge.observeInboxNative(pending[0].extra);assert.deepEqual((await inbox.readNotificationInbox(uid))[0],first);
 await sync(a);await pull(b);assert(domain.isInboxUnread((await b.inbox.readNotificationInbox(uid))[0]));
 const brain={id:'qa-observation',kind:'observation',categoria:'rotina',titulo:'Observação QA',mensagem:'Fato A',urgencia:'media',confianca:'alta',amostra:1,entidadeTipo:'medicamento',entidadeId:med,evidencias:['Fato documentado'],fontesInternas:['Registros QA']};
 await a.repo.reconcile(uid,pid,[brain]);const brainBefore=await a.repo.getAll(uid);
 await a.inbox.markInboxCommunication(uid,pid,[first.id],'read');assert.equal((await a.inbox.readNotificationInbox(uid))[0].viewed_at,undefined,'bulk read is not a viewing fact');assert.deepEqual(await a.repo.getAll(uid),brainBefore);
 step();await b.inbox.markInboxCommunication(uid,pid,[first.id],'dismiss');await sync(b);await sync(a);await pull(b);
 const merged=(await b.inbox.readNotificationInbox(uid))[0];assert(merged.read_at&&merged.dismissed_at&&merged.delivered_at);assert(!domain.isInboxUnread(merged));
 assert.equal(merged.viewed_at,undefined);assert.equal(merged.title,original.title);assert.equal(merged.body,original.body);
 const scheduled=exam(12,60),replacement=exam(12,180);let oldRows,newRows;
 await bridge.scheduleWithInbox([scheduled],async rows=>{oldRows=rows;});await bridge.cancelInboxFacts(oldRows);
 await bridge.scheduleWithInbox([replacement],async rows=>{newRows=rows;});assert.notEqual(oldRows[0].extra.vaultInboxId,newRows[0].extra.vaultInboxId);
 const all=await inbox.readNotificationInbox(uid);assert.equal(domain.communicationState(all.find(x=>x.id===oldRows[0].extra.vaultInboxId),instant),'cancelada');assert(!domain.inboxRows(all,uid,pid,instant).some(x=>x.id===newRows[0].extra.vaultInboxId));
 const before=JSON.stringify(all);await assert.rejects(inbox.recordInboxCommunication({...original,title:'rewrite'}),/conflitante/);
 await assert.rejects(inbox.recordInboxCommunication({...original,id:await domain.inboxId(['forged']),person_id:foreign}),/fora da conta/);
 activeUid='foreign-account';await assert.rejects(inbox.markInboxCommunication(uid,pid,[first.id],'read'),/indisponível/);activeUid=uid;
 assert.equal(JSON.stringify(await inbox.readNotificationInbox(uid)),before);
 assert(!domain.inboxReceiptContains(all,all.slice(1),uid));
 a.db.close();await a.db.open();assert.equal(JSON.stringify(await inbox.readNotificationInbox(uid)),before);
 const fail=exam(13,90);await assert.rejects(bridge.scheduleWithInbox([fail],async()=>{throw Error('native schedule failed')}),/native schedule failed/);
 const failed=(await inbox.readNotificationInbox(uid)).find(x=>x.scheduled_for===fail.schedule.at.toISOString());
 assert(failed&&!failed.accepted_at&&!failed.delivered_at&&!failed.produced_at);assert(!domain.inboxRows([failed],uid,pid,instant).length);
 assert.equal(bridge.nativeInboxDestination({type:'health_event',eventKind:'exame_m2',eventId:'other',targetRoute:'/saude/exames/pedidos?id=qa-order&sessao=qa-session'}),null);
 assert.deepEqual(bridge.nativeInboxDestination({type:'health_event',eventKind:'retirada',eventIds:['r1','r2'],eventDate:'2026-12-14'}),{category:'retiradas',destination:{kind:'rotina',id:'retiradas',parentId:'2026-12-14'}});
 assert.deepEqual(bridge.nativeInboxDestination({type:'health_event',eventKind:'retirada',eventIds:['r1','r2'],eventDate:'2026-02-30'}),{category:'retiradas',destination:{kind:'rotina',id:'retiradas'}});
 assert.equal(await a.nav.resolveInboxDestination({...original,category:'retiradas',destination:{kind:'rotina',id:'retiradas',parentId:'2026-12-14'}},uid,pid),null);
 assert.deepEqual(bridge.nativeInboxDestination({type:'health_event',eventKind:'cirurgia',eventId:'qa-surgery'}),{category:'consultas',destination:{kind:'cirurgia',id:'qa-surgery'}});
 assert.deepEqual(bridge.nativeInboxDestination({type:'health_event',eventKind:'compra',eventId:'qa-purchase'}),{category:'renovacoes',destination:{kind:'renovacao',id:'qa-purchase'}});
 assert.deepEqual(bridge.nativeInboxDestination({type:'health_event',eventKind:'checkin',eventId:'qa-invitation',targetRoute:'/saude/lembretes?checkin=qa-consultation&dia=2'}),{category:'lembretes_saude',destination:{kind:'checkin',id:'qa-consultation',parentId:'2'}});
 assert.equal(bridge.nativeInboxDestination({type:'health_event',eventKind:'checkin',eventId:'qa-invitation',targetRoute:'https://foreign.invalid/saude/lembretes?checkin=qa-consultation&dia=2'}),null);
 const extra={type:'health_insight',vaultHealthInsight:true,insightId:'qa-observation',brainRevision:'qa-v1'};
 assert(await bridge.produceInternalBrainCommunication(uid,pid,extra,{title:'VAULT Brain',body:'Observação sintética'}));
 assert.equal(await bridge.produceInternalBrainCommunication(uid,pid,extra,{title:'VAULT Brain',body:'Observação sintética'}),false);
 const internal=(await inbox.readNotificationInbox(uid)).find(r=>r.source_key&&r.source_key===r.id);assert(internal.produced_at&&!internal.accepted_at&&!internal.delivered_at&&domain.isInboxUnread(internal));
 assert.equal(await a.nav.resolveInboxDestination(internal,uid,pid),'/inteligencia/alertas?insight=qa-observation');
 const duplicate={...internal,id:await domain.inboxId(['native','same-source']),created_at:step(),scheduled_for:step(),accepted_at:step()};
 await inbox.recordInboxCommunication(duplicate);
 assert(domain.hasCommunicatedBrainSource(duplicate));
 assert(!domain.hasCommunicatedBrainSource({...duplicate,cancelled_at:step()}));
 assert(domain.hasCommunicatedBrainSource({...duplicate,cancelled_at:step(),read_at:step()}));
 const beforeRead=domain.projectInboxRows(domain.inboxRows(await inbox.readNotificationInbox(uid),uid,pid,instant));
 assert.equal(beforeRead.filter(r=>r.source_key===internal.source_key).length,1);
 await inbox.markInboxCommunication(uid,pid,[internal.id],'read');
 const afterRead=await inbox.readNotificationInbox(uid);
 assert(afterRead.filter(r=>r.source_key===internal.source_key).every(r=>r.read_at));
 assert(!domain.isInboxUnread({...internal,cancelled_at:step()}));
 assert(await bridge.produceInternalBrainCommunication(uid,pid,{...extra,brainRevision:'qa-v2'},{title:'VAULT Brain',body:'Mudança material sintética'}));
 const nextRevision=domain.projectInboxRows(domain.inboxRows(await inbox.readNotificationInbox(uid),uid,pid,instant));
 assert(nextRevision.some(r=>r.category==='insights'&&r.source_key!==internal.source_key&&domain.isInboxUnread(r)));
 const confidential=native(77,2,{...extra,brainRevision:'qa-v3'},'Aviso contextual','Texto seguro no dispositivo');
 const secret={title:'Evento sintético relevante',body:'Detalhe sintético autenticado'};
 let transported;
 await bridge.scheduleWithInbox([confidential],async rows=>{transported=rows[0];},new Map([[77,secret]]));
 assert.equal(transported.title,confidential.title);assert.equal(transported.body,confidential.body);
 assert(!JSON.stringify(transported).includes(secret.body));
 const exact=(await inbox.readNotificationInbox(uid)).find(r=>r.id===transported.extra.vaultInboxId);
 assert.equal(exact.title,secret.title);assert.equal(exact.body,secret.body);
 assert(exact.accepted_at&&!exact.delivered_at);
 await bridge.observeInboxNative(transported.extra);
 assert((await inbox.readNotificationInbox(uid)).find(r=>r.id===exact.id).delivered_at);
 const eventCopy={title:'Compromisso autenticado QA',body:'Detalhe privado QA',userId:uid,personId:pid,fingerprint:'qa-occurrence'};
 const event=exam(78,2);event.extra.vaultReconcileFingerprint='qa-occurrence';
 let eventTransport;
 await bridge.scheduleWithInbox([event],async rows=>{eventTransport=rows[0]},new Map([[78,eventCopy]]));
 assert.equal(eventTransport.title,event.title);assert.equal(eventTransport.body,event.body);
 assert(!JSON.stringify(eventTransport).includes(eventCopy.body));
 const privateEvent=(await inbox.readNotificationInbox(uid)).find(r=>r.id===eventTransport.extra.vaultInboxId);
 assert.equal(privateEvent.body,eventCopy.body);assert.equal(privateEvent.userId,undefined);assert.equal(privateEvent.fingerprint,undefined);
 const collision=exam(79,3);collision.extra.vaultReconcileFingerprint='qa-other-occurrence';
 await bridge.scheduleWithInbox([collision],async rows=>{eventTransport=rows[0]},new Map([[79,eventCopy]]));
 assert.equal((await inbox.readNotificationInbox(uid)).find(r=>r.id===eventTransport.extra.vaultInboxId).body,collision.body);
 const foreignCopy=exam(80,4);foreignCopy.extra.vaultReconcileFingerprint='qa-occurrence';
 await bridge.scheduleWithInbox([foreignCopy],async rows=>{eventTransport=rows[0]},new Map([[80,{...eventCopy,personId:other}]]));
 assert.equal((await inbox.readNotificationInbox(uid)).find(r=>r.id===eventTransport.extra.vaultInboxId).body,foreignCopy.body);
 console.log('CN03-B actual native bridge: authenticated copy separate from OS; accepted distinct from delivered PASS');
 console.log('CN02 integrated: canonical Dexie/outbox/merge, independent reading, accepted vs observed delivery, future exclusion, cancellation/reschedule, scope, immutable originals, reopen, native failure PASS');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await a.db.delete();await b.db.delete();});
