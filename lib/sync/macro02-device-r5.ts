import {readAuthenticatedLegacyHistory} from './macro02-legacy-history';
import {db} from '@/lib/db';
import {readMacro02AuthorityQueue} from '@/lib/sync/macro02-authority-queue';
import {supabase} from '@/lib/supabase/client';
import {getLocalFirstAuthUser} from '@/lib/supabase/local-auth';
import {createMacro02DeviceAuthorityR5,parseMacro02DeviceR5,assertMacro02VerifiedMarkerSuccessor,type DeviceEnrollmentR5} from '@/lib/dose-premium/cutover-device-authority-r5';
import {readMacro02EnrollmentR5} from '@/lib/sync/macro02-enrollment-r5';
import {CUTOVER_TABLES,cutoverCanonical} from '@/lib/dose-premium/cutover-recovery';
import {captureMacro02LocalCutover} from '@/lib/dose-premium/cutover-local-snapshot';
import {exactMacro02LocalIdentity,normalizeMacro02LocalForComparison,normalizeMacro02RemoteForComparison} from '@/lib/dose-premium/cutover-storage-codec';
import {projectMacro02CutoverLab} from '@/lib/dose-premium/cutover-projection-lab';
import {createMacro02AuthChangeFilter} from '@/lib/dose-premium/cutover-auth-lifecycle';
import {Macro02PreflightError} from '@/lib/dose-premium/cutover-preflight-diagnostic';
import {isMacro02AuthorityTable} from '@/lib/dose-premium/authority-session';
import {getSyncQueueRetryState} from '@/lib/sync/queue-health';
import {partitionIsolatedRegistrationR5,independentClinicalScopeR5,incompletePullClinicalScopeR5,type IndependentDoseScopeR5} from '@/lib/dose-premium/cutover-isolated-dose-r5';
import {exactMacro02ValueIdentity} from '@/lib/dose-premium/cutover-storage-codec';
import type {Enrollment} from '@/lib/dose-premium/cutover-enrollment-authority';
import type {SyncQueueItem} from '@/lib/types';
const tableName='macro02_device_enrollment';
// Account-scoped negative evidence only, independent of the existing marker.
// A process restart does not clear a witnessed contradiction. Storage failure
// is not permission: deny offline authority when this store cannot be read.
const offlineDenialPrefix='vault:macro02:r5:offline-denied:';
const offlineDenial={
 read:(uid:string)=>{try{return window.localStorage.getItem(offlineDenialPrefix+uid)!==null;}catch{return true;}},
 write:(uid:string,denied:boolean)=>{
  try{const key=offlineDenialPrefix+uid;if(denied){window.localStorage.setItem(key,'1');if(window.localStorage.getItem(key)!=='1')throw Error('denial not persisted');}else if(window.localStorage.getItem(key)!==null)window.localStorage.removeItem(key);}
  catch{throw Error('M02_R5_DEVICE_REVIEW_REQUIRED');}
 },
};
const localAccount=async()=>{const a=await getLocalFirstAuthUser();return a.error?null:a.data.user?.id??null;};
const online=()=>typeof navigator!=='undefined'&&navigator.onLine;
const displayModeKeyPrefix='vault:macro02:r5:display-mode:';
let observedUIMode: { uid: string; person?:string; mode: 'premium' | 'legacy' } | null = null;
function readSessionDisplayMode(uid:string,person:string):'premium'|'legacy'|null{
 if(typeof window==='undefined')return null;
 try{
  if(offlineDenial.read(uid))return null;
  const v=window.sessionStorage.getItem(displayModeKeyPrefix+encodeURIComponent(uid)+':'+encodeURIComponent(person));
  return v==='premium'||v==='legacy'?v:null;
 }catch{return null;}
}
function clearSessionDisplayMode(uid:string){
 if(typeof window==='undefined')return;
 try{
  const prefix=displayModeKeyPrefix+encodeURIComponent(uid)+':';
  for(let i=window.sessionStorage.length-1;i>=0;i--){
   const k=window.sessionStorage.key(i);
   if(k&&k.startsWith(prefix))window.sessionStorage.removeItem(k);
  }
 }catch{/* ignore storage errors */}
}
export function getObservedMacro02UIMode(uid: string,person?:string) {
 if(!uid||!person)return null;
 if(observedUIMode?.uid === uid && observedUIMode.person===person) return observedUIMode.mode;
 return readSessionDisplayMode(uid,person);
}
export function bindMacro02Display(uid:string,person:string,mode:'premium'|'legacy'){
 if(observedUIMode?.uid===uid&&observedUIMode.mode===mode&&person){
  observedUIMode.person=person;
  if(typeof window!=='undefined'){
   try{
    if(!offlineDenial.read(uid)){
     window.sessionStorage.setItem(displayModeKeyPrefix+encodeURIComponent(uid)+':'+encodeURIComponent(person),mode);
    }
   }catch{/* ignore storage errors */}
  }
 }
}
export function rememberMacro02UIMode(uid: string, mode: 'premium' | 'legacy' | 'hold' | 'unavailable') {
 if(observedUIMode?.uid===uid&&(observedUIMode.mode===mode||mode==='unavailable'))return;
 if(mode==='hold')clearSessionDisplayMode(uid);
 observedUIMode = mode === 'premium' || mode === 'legacy' ? { uid, mode } : null;
}
async function readScopedRecord(uid:string,scope:IndependentDoseScopeR5,allowMissing=false):Promise<string|null>{
 const [row,person]=await Promise.all([db.medicamentos.get(scope.medicationId),db.persons.get(scope.personId)]);
 if(!person||person.id!==scope.personId||person.user_id!==uid)return null;
 if(allowMissing)return row?null:exactMacro02ValueIdentity({row:null,person:{id:person.id,user_id:person.user_id}});
 if(!row||row.id!==scope.medicationId||row.user_id!==uid||row.person_id!==scope.personId)return null;
 return exactMacro02ValueIdentity({row,person:{id:person.id,user_id:person.user_id}});
}
/** Shared scoped dispatch authority; incomplete pulls add a dependency fence. */
export async function canDispatchIsolatedDoseR5(item:SyncQueueItem,uid:string,e:Enrollment,incompletePull=false){
 if(e.state!=='premium'||e.account_id!==uid||!e.epoch||!online()||await localAccount()!==uid)return false;
 const ep=e.epoch;
 try{return await db.transaction('r',[db.syncQueue,db.medicamentos,db.persons,db.table(tableName)],async()=>{
  const m=parseMacro02DeviceR5(await db.table(tableName).get(uid),uid);if(!m||m.epoch!==ep||m.generation!==e.generation)return false;
  const rows=await readMacro02AuthorityQueue(),conflict=partitionIsolatedRegistrationR5(rows,uid,ep),live=item.id?await db.syncQueue.get(item.id):undefined;
  if(!conflict||!live||live.table!==item.table||live.operation!==item.operation||live.chave!==item.chave||live.updated_at!==item.updated_at||exactMacro02ValueIdentity(live.payload)!==exactMacro02ValueIdentity(item.payload))return false;
  const target=incompletePull?incompletePullClinicalScopeR5(live,await db.syncQueue.toArray(),uid,ep,conflict):independentClinicalScopeR5(live,uid,ep,conflict);
  return !!target&&!!await readScopedRecord(uid,conflict)&&!!await readScopedRecord(uid,target);
 });}catch{return false;}
}
let runtime:ReturnType<typeof createMacro02DeviceAuthorityR5>|undefined;
export function macro02DeviceAuthorityR5(){
 if(typeof window==='undefined')throw Error('M02_R5_BROWSER');if(runtime)return runtime;
 const host=createMacro02DeviceAuthorityR5({localAccount,online,readRemote:readMacro02EnrollmentR5,readDevice:uid=>db.table(tableName).get(uid),queue:readMacro02AuthorityQueue,readScopedRecord,offlineDenial});runtime=host;
 const invalidate=()=>host.invalidate(),changed=createMacro02AuthChangeFilter();supabase.auth.onAuthStateChange((event,session)=>{
  if(observedUIMode&&observedUIMode.uid!==session?.user.id)observedUIMode=null;
  if(changed(event,session)){observedUIMode=null;invalidate();}
 });
 for(const event of ['online','offline','pageshow','pagehide'])window.addEventListener(event,invalidate);
 window.addEventListener('vault:macro02-device',()=>{observedUIMode=null;invalidate();});
 window.addEventListener('storage',event=>{if(event.key===null||event.key.startsWith(offlineDenialPrefix)){observedUIMode=null;invalidate();}});
 document.addEventListener('visibilitychange',invalidate);return host;
}
/** Dispatch observes the same authenticated negative evidence as the UI.
 * It does not acquire local authority or bypass any queue/ACK checks. */
export async function readMacro02DispatchEnrollmentR5(uid:string){
 const host=macro02DeviceAuthorityR5();
 const wasDenied=offlineDenial.read(uid);
 try{
  const enrollment=await readMacro02EnrollmentR5(uid);
  await host.observeAuthenticatedEnrollment(uid,enrollment);
  return enrollment;
 }catch(error){
  host.observeEnrollmentFailure(uid,error);
  throw error;
 }finally{
  if(!wasDenied&&offlineDenial.read(uid)){
   observedUIMode=null;
   window.dispatchEvent(new Event('vault:macro02-local-denial'));
  }
 }
}
const digest=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
/** Explicit device verification; no automatic restore, deletion or replay. A
 * previously unseen device cannot use a Premium epoch until every local row
 * and dependency matches authenticated remote evidence. */
let verification:{uid:string;promise:Promise<DeviceEnrollmentR5>}|null=null;
export function verifyMacro02ActiveDeviceR5(uid:string,expected?:Selection['enrollment']):Promise<DeviceEnrollmentR5>{
 if(verification)return verification.uid===uid?verification.promise:Promise.reject(Error('M02_R5_DEVICE_SESSION_CHANGED'));
 const promise=Promise.resolve().then(()=>verifyFresh(uid,expected));verification={uid,promise};
 const clear=()=>{if(verification?.promise===promise)verification=null;};void promise.then(clear,clear);return promise;
}
async function verifyFresh(uid:string,expected?:Selection['enrollment']){
 if(!online()||!crypto.subtle)throw Error('M02_R5_DEVICE_ONLINE_REQUIRED');
 let invalid=false;const invalidate=()=>{invalid=true;};const guard=()=>{if(invalid)throw Error('M02_R5_DEVICE_SESSION_CHANGED');};
 const changed=createMacro02AuthChangeFilter();
 const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
  if(observedUIMode&&observedUIMode.uid!==session?.user.id)observedUIMode=null;
  if(changed(event,session))invalidate();
 });window.addEventListener('pagehide',invalidate);document.addEventListener('visibilitychange',invalidate);
 const tables=[...CUTOVER_TABLES,'syncQueue'].map(t=>db.table(t));
 const capture=()=>captureMacro02LocalCutover({transaction:run=>db.transaction('r',tables,run),readTable:t=>db.table(t).toArray(),assertSession:guard,validateLocal:exactMacro02LocalIdentity,requireAllQueueDependenciesClear:true},uid);
 try{
  const e=await readMacro02EnrollmentR5(uid);guard();if(e.state!=='premium'||!e.epoch)throw Error('M02_R5_DEVICE_ACCOUNT_NOT_ACTIVE');
  if(expected&&cutoverCanonical(e)!==cutoverCanonical(expected))throw Error('M02_R5_DEVICE_EPOCH_CHANGED');
  const readRemote=async()=>{const {data,error}=await supabase.rpc('vault_macro02_active_snapshot_r5',{p_epoch:e.epoch});guard();if(error||!data||data.format!=='macro02-active-snapshot-r5'||data.account_id!==uid||data.epoch!==e.epoch||data.fence_id!==`m02-active-r5:${uid}:${e.epoch}`)throw Error('M02_R5_DEVICE_REMOTE_EVIDENCE');return data;};
  const first=await readRemote(),local=await capture();guard();const identity=exactMacro02LocalIdentity(local);
  const history=await readAuthenticatedLegacyHistory(uid,local,guard);guard();
  const wire=normalizeMacro02RemoteForComparison({...first,format:'macro02-raw-pg-lab-v1',fence_id:`m02-cutover-lab:${uid}:${e.epoch}`});
  const inspection=projectMacro02CutoverLab(wire,normalizeMacro02LocalForComparison(local),e.epoch,history).inspection;
  if(!inspection.localMatchesFence)throw new Macro02PreflightError([...inspection.blockers.map(category=>({table:'GLOBAL',category,count:1})),...inspection.differences]);
  const second=await readRemote();if(cutoverCanonical(first)!==cutoverCanonical(second))throw Error('M02_R5_DEVICE_REMOTE_CHANGED');
  const proof:DeviceEnrollmentR5={format:'macro02-device-r5',account_id:uid,epoch:e.epoch,generation:e.generation,local_sha256:await digest(identity),remote_sha256:await digest(cutoverCanonical(second))};parseMacro02DeviceR5(proof,uid);
  const fresh=await readMacro02EnrollmentR5(uid);guard();if(cutoverCanonical(e)!==cutoverCanonical(fresh))throw Error('M02_R5_DEVICE_EPOCH_CHANGED');
  await db.transaction('rw',[...tables,db.table(tableName)],async()=>{guard();if(exactMacro02LocalIdentity(await capture())!==identity)throw Error('M02_R5_DEVICE_LOCAL_CHANGED');const old=parseMacro02DeviceR5(await db.table(tableName).get(uid),uid);assertMacro02VerifiedMarkerSuccessor(old,proof,uid);await db.table(tableName).put(proof);guard();});
  window.dispatchEvent(new Event('vault:macro02-device'));return proof;
 }finally{subscription.unsubscribe();window.removeEventListener('pagehide',invalidate);document.removeEventListener('visibilitychange',invalidate);}
}


// A past verification is only a reason to attempt the normal online check.
// It is never a grant. All UI consumers share the same attempt.
type Selection=Awaited<ReturnType<ReturnType<typeof macro02DeviceAuthorityR5>['resolve']>>;
// One wake per material queue snapshot and enrollment, not polling.
let lastRecoveryWake:{key:string;signature:string}|undefined;
let lastReceiptRecovery:{key:string;signature:string}|undefined;
let recovery:{key:string;promise:Promise<'pending'|'stop'|'verified'|'recovered'|'transient'|'new-device'>}|undefined;
const recoverVisible=()=>online()&&document.visibilityState!=='hidden';
export function recoverKnownDeviceR5(uid:string,selected:Selection){
 const e=selected.enrollment;
 if(selected.mode!=='hold'||!selected.online||!online()||e?.account_id!==uid||
    e.state!=='premium'||!e.epoch)
  return Promise.resolve('stop' as const);
 const blocked='queueBlocked' in selected&&selected.queueBlocked===true;
 const key=JSON.stringify([uid,e.epoch,e.generation,blocked]);
 if(recovery)return recovery.key===key?recovery.promise:Promise.resolve('stop' as const);
 const promise=(async():Promise<'pending'|'stop'|'verified'|'recovered'|'transient'|'new-device'>=>{
  if(!recoverVisible()||await localAccount()!==uid)return 'stop';
  const marker=parseMacro02DeviceR5(await db.table(tableName).get(uid),uid);
  if(blocked){
   // A known current device may request the canonical processor to inspect
   // a persistent queue conflict. It cannot authorize any new write.
   if(!marker||marker.epoch!==e.epoch||marker.generation!==e.generation)return 'stop';
  }else if(marker){
   if(marker.epoch!==e.epoch||marker.generation>=e.generation)return 'stop';
  }else{
   const {readMacro02PrivateStatus}=await import('./macro02-auto-preparation');
   const saved=await readMacro02PrivateStatus(uid,true);
   if(!saved)return 'new-device';
   if(!saved.completed||saved.account_id!==uid||saved.epoch!==e.epoch)return 'stop';
  }
  if(!recoverVisible()||await localAccount()!==uid)return 'stop';
  const pending=await db.syncQueue.filter(row=>!row.payload?.user_id||row.payload.user_id===uid).toArray();
  if(pending.length){
   const signature=JSON.stringify(pending.map(row=>[row.id,row.updated_at]).sort());
   // A transport retry budget must not prevent read-only reconciliation of
   // a previously committed immutable intent. Never rearm or send that row.
   if(blocked){
    const protectedRows=pending.filter(row=>isMacro02AuthorityTable(row.table));
    const item=protectedRows.length===1?protectedRows[0]:undefined;
    if(item&&item.payload?.user_id===uid&&getSyncQueueRetryState(item)!=='ready'&&
       (lastReceiptRecovery?.key!==key||lastReceiptRecovery.signature!==signature)){
     lastReceiptRecovery={key,signature};
     const {recoverCommittedAuthorityIntentR5}=await import('./macro02-authority-recovery-r5');
     if(recoverVisible()&&await localAccount()===uid&&await recoverCommittedAuthorityIntentR5(item,uid,e))return 'recovered';
    }
   }
   // A previous block is diagnostic, not a durable prohibition. Recheck once
   // on a new enrollment/material queue; the processor owns the fresh guard.
   const eligible=pending.some(row=>row.payload?.user_id===uid&&!row.failed&&row.eligibility_block!=='ambiguous');
   if(eligible&&(lastRecoveryWake?.key!==key||lastRecoveryWake.signature!==signature)){
    lastRecoveryWake={key,signature};
    if(recoverVisible()&&await localAccount()===uid)window.dispatchEvent(new Event('sync:process'));
   }
   return 'pending';
  }
  if(lastRecoveryWake?.key===key)lastRecoveryWake=undefined;
  if(lastReceiptRecovery?.key===key)lastReceiptRecovery=undefined;
  if(blocked)return 'pending'; // the hook must re-resolve, never write a marker here
  if(!recoverVisible()||await localAccount()!==uid)return 'stop';
  await verifyMacro02ActiveDeviceR5(uid,e);
  return 'verified';
 })().catch((error:unknown)=>error instanceof Error &&
   ['M02_R5_ENROLLMENT_UNAVAILABLE','M02_R5_DEVICE_LOCAL_CHANGED','M02_R5_DEVICE_REMOTE_CHANGED'].includes(error.message)
    ? 'transient' as const : 'stop' as const);
 recovery={key,promise};
 void promise.then(()=>{if(recovery?.promise===promise)recovery=undefined;});
 return promise;
}
