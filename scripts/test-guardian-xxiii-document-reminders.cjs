'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8');
function load(p,ports={}){
 const box={exports:{}};
 new Function('module','exports','require',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(box,box.exports,id=>{if(!Object.hasOwn(ports,id))throw Error(id);return ports[id]});return box.exports;
}
const journal=load('lib/health-reminders/document-expiry-cleanup-h.ts');
const {rememberDocumentCleanupH:remember,readDocumentCleanupsH:list,retryDocumentCleanupsH:retry,ownsDocumentExpiryH:owns}=journal;
const data=new Map(),store={get length(){return data.size},key:i=>[...data.keys()][i]??null,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
const a={userId:'u',personId:'p',documentId:'d'},b={userId:'v',personId:'q',documentId:'d'},c={userId:'u',personId:'p',documentId:'restored'};
const extra={type:'document_expiry',docId:'d'};
assert(owns(extra,'d',a));assert(owns({...extra,userId:'u',personId:'p'},'d',a));assert(!owns({...extra,userId:'v'},'d',a));assert(!owns({...extra,personId:'q'},'d',a));assert(!owns({...extra,type:'health_event'},'d',a));assert(!owns(extra,'other',a));
assert(remember(a,store));assert(remember(b,store));assert(remember(c,store));assert.deepEqual(list('u',store),[a,c]);
let fail=true,calls=[],active=true;
const ports={current:()=>active,read:async id=>id==='restored'?{user_id:'u',person_id:'p'}:undefined,ownsPerson:async p=>p==='p',cancel:async scope=>{calls.push(scope);if(fail)throw Error('synthetic')}};
(async()=>{
 await assert.rejects(retry('u',ports,store),/CLEANUP_INCOMPLETE/);assert.deepEqual(calls,[a]);assert.deepEqual(list('u',store),[a]);assert.deepEqual(list('v',store),[b]);
 fail=false;active=false;await retry('u',ports,store);assert.deepEqual(list('u',store),[a]);
 active=true;await retry('u',ports,store);assert.deepEqual(list('u',store),[]);assert.deepEqual(list('v',store),[b]);
 remember(a,store);await assert.rejects(retry('u',{...ports,read:async()=>({user_id:'v',person_id:'q'})},store),/CLEANUP_INCOMPLETE/);assert.deepEqual(list('u',store),[a]);
 let pending=[{id:1,extra:{type:'document_expiry',docId:'d',userId:'u',personId:'p'}},{id:2,extra:{type:'health_event',docId:'d'}},{id:3,extra:{type:'document_expiry',docId:'d',userId:'v'}}],facts=[];
 const native={getPending:async()=>({notifications:pending}),cancel:async({notifications})=>{const ids=new Set(notifications.map(x=>x.id));pending=pending.filter(x=>!ids.has(x.id))},schedule:async({notifications})=>{pending.push(...notifications)}};
 const reconcile=load('lib/notification-reconciliation.ts',{'@capacitor/local-notifications':{LocalNotifications:native},'@/lib/notification-inbox/native':{cancelInboxFacts:async rows=>facts.push(...rows.map(x=>x.id)),scheduleWithInbox:async(rows,send)=>send(rows)}});
 const notifications=load('lib/notifications.ts',{'@/lib/health-reminders/document-expiry-cleanup-h':journal,'@/lib/notification-reconciliation':reconcile,'@/lib/notification-preferences':{isVaultNotificationCategoryEnabled:()=>true},'@/lib/health-intelligence/medication-alert-policy':{},'@/lib/native-runtime':{isVaultNative:()=>true,isVaultAndroid:()=>true},'@capacitor/local-notifications':{LocalNotifications:native},'@/lib/types':{CATEGORIES:{}}});
 await notifications.cancelDocumentExpiryNotification('d',a);assert.deepEqual(pending.map(x=>x.id),[2,3]);assert.deepEqual(facts,[1]);
 await assert.rejects(reconcile.reconcileVaultNotificationSet([{id:2,extra}],x=>owns(x.extra,'d',a),undefined,{rejectForeignIdCollision:true}),/ID_CONFLICT/);assert.deepEqual(pending.map(x=>x.id),[2,3]);
 global.window={localStorage:{getItem:()=>'true'}};
 await notifications.scheduleDocumentExpiryNotification('d','synthetic','2099-12-31','synthetic',30,a);assert.equal(pending.length,3);
 const scheduled=pending.find(x=>x.extra?.userId==='u');assert(scheduled);assert.equal(scheduled.extra.personId,'p');
 await notifications.scheduleDocumentExpiryNotification('d','synthetic','2099-12-31','synthetic',30,a);assert.equal(pending.length,3);
 delete global.window;
 const repo=read('lib/repositories/documents.ts');assert(repo.includes('rememberDocumentCleanupH(reminderScope)'));assert(repo.includes('forgetDocumentCleanupH(reminderScope)'));assert(!read('app/documentos/novo/page.tsx').includes('scheduleDocumentExpiryNotification'));assert(!read('app/saude/documentos/editar/page.tsx').includes('cancelDocumentExpiryNotification'));
 console.log('H document reminder cleanup PASS: source identity, scoped durable retry, restoration, native collision and idempotent scheduling (synthetic ports)');
})().catch(e=>{console.error(e);process.exitCode=1});
