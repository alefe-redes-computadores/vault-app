import {parseMacro02Enrollment,selectMacro02Enrollment,type Enrollment} from './cutover-enrollment-authority';
import {countMacro02ActivePending} from './cutover-active-queue-r5';
import {countMacro02Pending} from './authority-session';
import type {PendingItem} from './atomic-envelope';
import type {ClinicalWriteAuthority} from './dormant-release-authority';
import {partitionIsolatedRegistrationR5,validIndependentDoseScopeR5,assertIsolatedDoseDeltaR5,type IndependentDoseScopeR5,type IsolatedRegistrationR5} from './cutover-isolated-dose-r5';
import {exactMacro02ValueIdentity} from './cutover-storage-codec';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const hash=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
export type DeviceEnrollmentR5=Readonly<{format:'macro02-device-r5';account_id:string;epoch:string;generation:number;local_sha256:string;remote_sha256:string}>;
export type DeviceModeR5='legacy'|'premium'|'hold';
export function parseMacro02DeviceR5(raw:unknown,uid:string):DeviceEnrollmentR5|null{
 if(raw==null)return null;
 if(typeof raw!=='object'||Array.isArray(raw))throw Error('M02_R5_DEVICE_SCOPE');const r=raw as Record<string,unknown>;
 if(Object.keys(r).sort().join(',')!=='account_id,epoch,format,generation,local_sha256,remote_sha256'||r.format!=='macro02-device-r5'||r.account_id!==uid||!uuid(uid)||!uuid(r.epoch)||typeof r.generation!=='number'||!Number.isSafeInteger(r.generation)||r.generation<2||!hash(r.local_sha256)||!hash(r.remote_sha256))throw Error('M02_R5_DEVICE_SCOPE');
 return Object.freeze({...r}) as DeviceEnrollmentR5;
}
/** Local marker means the device compared its complete image against an
 * authenticated active snapshot. It is never a remote permission or ACK. */
export function selectMacro02DeviceR5(input:{uid:string;online:boolean;remote:unknown;device:unknown;queue:readonly PendingItem[]}){
 const {uid,online,queue}=input,device=parseMacro02DeviceR5(input.device,uid);let enrollment:Enrollment|null=null;
 if(online){if(input.remote==null)return {mode:'hold' as const,enrollment:null};enrollment=parseMacro02Enrollment(input.remote,uid);}
 else if(device)enrollment={format:'macro02-enrollment-r3',account_id:uid,state:'premium',epoch:device.epoch,minimum_protocol:3,generation:device.generation};
 if(!enrollment)return {mode:'hold' as const,enrollment:null};
 if(device&&(enrollment.state!=='premium'||enrollment.epoch!==device.epoch||enrollment.generation!==device.generation))return {mode:'hold' as const,enrollment};
 if(enrollment.state==='premium'&&!device)return {mode:'hold' as const,enrollment};
 const p=enrollment.state==='premium'&&enrollment.epoch?countMacro02ActivePending(queue,uid,enrollment.epoch):countMacro02Pending(queue,uid);
 const d=selectMacro02Enrollment(enrollment,uid,online,p);return {mode:d.kind==='allow'?d.writer:'hold' as DeviceModeR5,enrollment,...(d.kind==='hold'&&d.reason==='pending-conflict'?{queueBlocked:true}:{})};
}
export function createMacro02DeviceAuthorityR5(host:{localAccount:()=>Promise<string|null>;online:()=>boolean;readRemote:(uid:string)=>Promise<unknown>;readDevice:(uid:string)=>Promise<unknown>;queue:()=>Promise<readonly PendingItem[]>;readScopedRecord?:(uid:string,scope:IndependentDoseScopeR5,allowMissing?:boolean)=>Promise<string|null>;offlineDenial?:{read:(uid:string)=>boolean;write:(uid:string,denied:boolean)=>void}}){
 let generation=0,localGeneration=0,last:{uid:string;identity:string}|null=null;
 // Denial evidence is never an offline grant. Keep a positively observed
 // remote contradiction through visibility/session/network invalidation.
 const offlineDenied=new Set<string>();
 let running:{uid:string;promise:ReturnType<typeof resolveFresh>}|null=null;
 let localRunning:{uid:string;promise:ReturnType<typeof readLocalRoute>}|null=null;
 const invalidateRemote=()=>{generation++;last=null;running=null;};
 const invalidate=()=>{invalidateRemote();localGeneration++;localRunning=null;};
 const deny=(uid:string)=>{offlineDenied.add(uid);invalidate();host.offlineDenial?.write(uid,true);};
 function observeEnrollmentFailure(uid:string,error:unknown){
  const message=error instanceof Error?error.message:'';
  if(message.startsWith('M02_ENROLLMENT_')||message==='M02_R5_AUTH'||message==='M02_R5_ACCOUNT_CHANGED')deny(uid);
 }
 async function resolveFresh(uid:string){
  const started=generation;if(!uid||await host.localAccount()!==uid||started!==generation)throw Error('M02_R5_DEVICE_AUTH');
  const online=host.online();let remote:unknown=null;
  if(online)try{remote=await host.readRemote(uid);}catch(error){
   const message=error instanceof Error?error.message:'';
   if(started===generation){
    if(message.startsWith('M02_ENROLLMENT_')){deny(uid);throw error;}
    if(message==='M02_R5_AUTH'||message==='M02_R5_ACCOUNT_CHANGED'){observeEnrollmentFailure(uid,error);throw error;}
    // A transport failure is not an authenticated denial. It cannot revoke
    // the already verified local routing record or abort a local transaction.
    invalidateRemote();
   }
   throw Error('M02_R5_ENROLLMENT_UNAVAILABLE');
  }
  // A positively observed authenticated contradiction must survive even
  // if a later IndexedDB queue read fails or the network drops. A denial is
  // not a grant and is scoped to the authenticated account.
  let device:unknown;
  let observed:Enrollment|null=null;
  if(online&&remote!=null){
   try{observed=parseMacro02Enrollment(remote,uid);}
   catch(error){if(started===generation)deny(uid);throw error;}
   if(observed.state==='hold'||observed.state==='frozen'){
    deny(uid);return {mode:'hold' as const,enrollment:observed,generation,online};
   }
  }
  try{device=await host.readDevice(uid);}
  catch(error){if(observed)deny(uid);else if(started===generation)invalidate();throw error;}
  const marker=parseMacro02DeviceR5(device,uid);
  if(observed&&marker&&(observed.state!=='premium'||observed.epoch!==marker.epoch||observed.generation!==marker.generation)){
   deny(uid);return {mode:'hold' as const,enrollment:observed,generation,online};
  }
  let queue:readonly PendingItem[];
  try{queue=await host.queue();}
  catch(error){if(started===generation)invalidate();throw error;}
  if(await host.localAccount()!==uid||started!==generation||online!==host.online())throw Error('M02_R5_DEVICE_CHANGED');
  let result=selectMacro02DeviceR5({uid,online,remote,device,queue});
  if(online&&result.enrollment){
   const e=result.enrollment;
   if(e.state!=='premium'||!marker){
    offlineDenied.add(uid);
   }else{
    // Clear only after the fresh authenticated matching enrollment and
    // current session/queue observation; no completed grant is cached.
    try{host.offlineDenial?.write(uid,false);}catch(error){invalidate();throw error;}
    offlineDenied.delete(uid);
   }
  }
  if(!online&&(offlineDenied.has(uid)||host.offlineDenial?.read(uid)))result={mode:'hold',enrollment:result.enrollment};
  // Global HOLD remains true; scoped availability is separate.
  let isolated:(IsolatedRegistrationR5&{recordIdentity:string;markerIdentity:string})|undefined;
  if(online&&marker&&result.mode==='hold'&&'queueBlocked' in result&&result.queueBlocked&&result.enrollment?.state==='premium'&&result.enrollment.epoch&&host.readScopedRecord){
   const candidate=partitionIsolatedRegistrationR5(queue,uid,result.enrollment.epoch);
   if(candidate){const recordIdentity=await host.readScopedRecord(uid,candidate);if(recordIdentity)isolated={...candidate,recordIdentity,markerIdentity:exactMacro02ValueIdentity(marker)};}
  }
  if(isolated&&(await host.localAccount()!==uid||started!==generation||online!==host.online()))throw Error('M02_R5_DEVICE_CHANGED');
  const identity=JSON.stringify({mode:result.mode,enrollment:result.enrollment,online,device,...(isolated?{isolated}:{})});
  if(!last||last.uid!==uid||last.identity!==identity){generation++;last={uid,identity};}
  return {...result,generation,online,...(isolated?{isolated}:{})};
 }
 function resolve(uid:string){
  if(running?.uid===uid)return running.promise;
  const promise=resolveFresh(uid);running={uid,promise};
  const clear=()=>{if(running?.promise===promise)running=null;};void promise.then(clear,clear);return promise;
 }
 async function prepareWrite(uid:string,scope?:IndependentDoseScopeR5):Promise<ClinicalWriteAuthority>{
  const selected=await resolve(uid);
  if(selected.mode==='hold'){
   const conflict='isolated' in selected?selected.isolated:undefined,ep=selected.enrollment?.epoch;
   if(!scope||!conflict||!ep||!selected.online||!host.readScopedRecord||!validIndependentDoseScopeR5(scope,conflict))throw Error('M02_R5_DEVICE_REVIEW_REQUIRED');
   const readRecord=host.readScopedRecord;
   const target={...scope};let before:readonly PendingItem[]|undefined;
   const guard=()=>{if(generation!==selected.generation||!host.online())throw Error('M02_R5_DEVICE_CHANGED');};
   const check=async()=>{
    guard();const marker=parseMacro02DeviceR5(await host.readDevice(uid),uid);
    const q=await host.queue(),current=partitionIsolatedRegistrationR5(q,uid,ep);
    if(!marker||exactMacro02ValueIdentity(marker)!==conflict.markerIdentity||!current||current.identity!==conflict.identity||await readRecord(uid,conflict)!==conflict.recordIdentity||!await readRecord(uid,target,!before&&target.kind==='create'))throw Error('M02_R5_ISOLATED_SCOPE_CHANGED');
    guard();if(!before)before=q;else assertIsolatedDoseDeltaR5(before,q,uid,ep,conflict,target);
   };
   return Object.freeze({writer:'premium' as const,epoch:ep,isolated:true as const,assertCurrent:async()=>{guard();if(!before)await check();guard();},assertFinalQueue:check});
  }
  if(!selected.enrollment)throw Error('M02_R5_DEVICE_REVIEW_REQUIRED');
  const ep=selected.enrollment.epoch;let first=true;
  const guard=()=>{if(generation!==selected.generation||host.online()!==selected.online||!selected.online&&(offlineDenied.has(uid)||host.offlineDenial?.read(uid)))throw Error('M02_R5_DEVICE_CHANGED');};
  const assertFinalQueue=async()=>{guard();const q=await host.queue();const p=selected.mode==='premium'&&ep?countMacro02ActivePending(q,uid,ep):countMacro02Pending(q,uid);guard();if(p.unclassified||selected.mode==='premium'&&p.legacy||selected.mode==='legacy'&&p.premium)throw Error('M02_R5_DEVICE_QUEUE_CONFLICT');};
  const assertCurrent=async()=>{guard();if(first){first=false;await assertFinalQueue();}guard();};
  return Object.freeze({writer:selected.mode,epoch:ep??undefined,assertCurrent,assertFinalQueue});
 }
 /** Negative observations from authenticated transport use the same fence.
  * A matching observation here does not clear a denial or grant a writer. */
 async function observeAuthenticatedEnrollment(uid:string,raw:unknown){
  const e=parseMacro02Enrollment(raw,uid);
  if(e.state==='hold'||e.state==='frozen'){deny(uid);return;}
  let marker:DeviceEnrollmentR5|null;
  try{marker=parseMacro02DeviceR5(await host.readDevice(uid),uid);}
  catch(error){deny(uid);throw error;}
  if(marker&&(e.state!=='premium'||e.epoch!==marker.epoch||e.generation!==marker.generation))deny(uid);
 }
 /** Local intent is not remote permission. The same verified marker that
  * routes offline Premium writes may route an independent local intention
  * while connectivity is present. Never fall back to legacy from an error.
  * The actual dispatch still obtains fresh authenticated enrollment and ACK.
  * No completed local grant is cached; marker and queue are read again in
  * the writer's actual IndexedDB transaction. */
 async function readLocalRoute(uid:string){
  const started=localGeneration,connected=host.online();
  const changed=()=>started!==localGeneration||host.online()!==connected;
  const denied=()=>offlineDenied.has(uid)||!!host.offlineDenial?.read(uid);
  if(!uid||await host.localAccount()!==uid||changed())throw Error('M02_R5_DEVICE_AUTH');
  const marker=parseMacro02DeviceR5(await host.readDevice(uid),uid);
  if(!marker||denied())return null;
  const queue=await host.queue();
  if(await host.localAccount()!==uid||changed()||denied())throw Error('M02_R5_DEVICE_CHANGED');
  const pending=countMacro02ActivePending(queue,uid,marker.epoch);
  return pending.legacy||pending.unclassified?null:{marker,started,connected};
 }
 // Share only overlapping reads, never a completed grant or permission cache.
 function localRoute(uid:string){
  if(localRunning?.uid===uid)return localRunning.promise;
  const promise=readLocalRoute(uid);localRunning={uid,promise};
  const clear=()=>{if(localRunning?.promise===promise)localRunning=null;};
  void promise.then(clear,clear);return promise;
 }
 async function resolveLocalPresentation(uid:string):Promise<boolean>{return !!await localRoute(uid);}
 async function prepareLocalWrite(uid:string,scope?:IndependentDoseScopeR5):Promise<ClinicalWriteAuthority>{
  if(scope&&(!host.readScopedRecord||!uuid(scope.personId)||!uuid(scope.medicationId)))return prepareWrite(uid,scope);
  const route=await localRoute(uid);
  // An unknown or conflicted device still needs the strict recovery path.
  if(!route)return prepareWrite(uid,scope);
  const {marker,started,connected}=route;
  const changed=()=>started!==localGeneration||host.online()!==connected;
  const denied=()=>offlineDenied.has(uid)||!!host.offlineDenial?.read(uid);
  const epoch=marker.epoch,identity=exactMacro02ValueIdentity(marker);
  if(scope&&!await host.readScopedRecord!(uid,scope,scope.kind==='create'))throw Error('M02_R5_ISOLATED_SCOPE_CHANGED');
  if(await host.localAccount()!==uid||changed()||denied())throw Error('M02_R5_DEVICE_CHANGED');
  let first=true;
  const guard=()=>{if(changed()||denied())throw Error('M02_R5_DEVICE_CHANGED');};
  const assertFinalQueue=async()=>{
   guard();
   const [live,rows]=await Promise.all([host.readDevice(uid),host.queue()]);
   guard();
   if(exactMacro02ValueIdentity(parseMacro02DeviceR5(live,uid))!==identity)throw Error('M02_R5_DEVICE_CHANGED');
   const p=countMacro02ActivePending(rows,uid,epoch);
   if(p.legacy||p.unclassified)throw Error('M02_R5_DEVICE_QUEUE_CONFLICT');
  };
  return Object.freeze({writer:'premium' as const,epoch,localIntent:true as const,
   assertCurrent:async()=>{guard();if(first){await assertFinalQueue();first=false;}guard();},assertFinalQueue});
 }
 return {resolve,prepareWrite,prepareLocalWrite,resolveLocalPresentation,observeAuthenticatedEnrollment,observeEnrollmentFailure,invalidate};
}

// A new generation can only replace a same-epoch marker after the caller
// has independently completed the entire current authenticated comparison.
// Do not accept an epoch change or a lower generation by this route.
export function assertMacro02VerifiedMarkerSuccessor(old:DeviceEnrollmentR5|null,next:DeviceEnrollmentR5,uid:string){
 const verified=parseMacro02DeviceR5(next,uid);
 if(!verified)throw Error('M02_R5_DEVICE_SCOPE');
 const previous=parseMacro02DeviceR5(old,uid);
 if(previous&&(previous.epoch!==verified.epoch||previous.generation>verified.generation))throw Error('M02_R5_DEVICE_NO_DOWNGRADE');
}
