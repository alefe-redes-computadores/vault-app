import {db} from "@/lib/db";
import type {SyncQueueItem} from "@/lib/types";
import type {PendingItem} from "@/lib/dose-premium/atomic-envelope";
import type {Enrollment} from "@/lib/dose-premium/cutover-enrollment-authority";
import {isMacro02AuthorityTable} from "@/lib/dose-premium/authority-session";
import {classifyMacro02QueueEligibilityR5} from "@/lib/dose-premium/cutover-active-queue-r5";

type Block=NonNullable<SyncQueueItem["eligibility_block"]>;
const sameIntent=(current:SyncQueueItem,item:SyncQueueItem)=>
 current.id===item.id&&current.table===item.table&&current.chave===item.chave&&
 current.updated_at===item.updated_at&&current.operation===item.operation&&
 JSON.stringify(current.payload)===JSON.stringify(item.payload)&&
 JSON.stringify(current.document_dispatch)===JSON.stringify(item.document_dispatch)&&
 JSON.stringify(current.document_before)===JSON.stringify(item.document_before);
/** Local-only evidence: no change to canonical intent, retry count, revision or ACK. */
export async function markQueueEligibilityR5(item:SyncQueueItem,reason:Block|null):Promise<boolean>{
 if(!item.id)return false;
 return db.transaction("rw",db.syncQueue,async()=>{
  const current=await db.syncQueue.get(item.id!);
  if(!current||!sameIntent(current,item))return false;
  if((current.eligibility_block??null)!==reason)await db.syncQueue.update(item.id!,{eligibility_block:reason});
  return true;
 });
}
/** An error from a superseded send cannot consume the newer row's retry
 * budget. Read, compare and write in the same local transaction. */
export async function recordQueueFailureR5(item:SyncQueueItem,patch:Pick<Partial<SyncQueueItem>,"retry_count"|"failed"|"next_retry_at"|"error"|"eligibility_block">):Promise<boolean>{
 if(!item.id)return false;
 return db.transaction("rw",db.syncQueue,async()=>{
  const current=await db.syncQueue.get(item.id!);
  if(!current||!sameIntent(current,item)||current.retry_count!==item.retry_count||
    current.failed!==item.failed||current.next_retry_at!==item.next_retry_at)return false;
  await db.syncQueue.update(item.id!,{retry_count:patch.retry_count,failed:patch.failed,next_retry_at:patch.next_retry_at,error:patch.error,eligibility_block:patch.eligibility_block});
  return true;
 });
}
type DispatchOutcome={kind:"blocked";reason:Block}|{kind:"superseded"}|{kind:"attempted";finalized:boolean};
/** Same gate on the actual queue processor and the hermetic one-item path.
 * The dispatch port is the existing transport + exact finalizer, never a
 * fallback writer. A diagnostic success is not an ACK. */
export async function runQueueDispatchR5(item:SyncQueueItem,uid:string,host:{
 readEnrollment:()=>Promise<Enrollment>;
 readAuthorityRows:()=>Promise<readonly PendingItem[]>;
 pendingPredecessor:()=>Promise<boolean>;
 dispatch:()=>Promise<boolean>;
 recoverCommitted?:(enrollment:Enrollment)=>Promise<boolean>;
 recoverBlocked?:(enrollment:Enrollment)=>Promise<boolean>;
 allowIsolatedDose?:(enrollment:Enrollment)=>Promise<boolean>;
 /** Incomplete read is never ordinary/global authorization or recovery. */
 requireIsolated?:boolean;
}):Promise<DispatchOutcome>{
 const blocked=async(reason:Block):Promise<DispatchOutcome>=>await markQueueEligibilityR5(item,reason)?{kind:"blocked",reason}:{kind:"superseded"};
 if(host.requireIsolated&&!isMacro02AuthorityTable(item.table))return blocked('authority');
 if(isMacro02AuthorityTable(item.table)){
  if(!item.payload?.user_id)return blocked("ambiguous");
  if(item.payload.user_id!==uid)return {kind:"superseded"};
  let enrollment:Enrollment|null=null;
  try{enrollment=await host.readEnrollment();}catch(error){
   const message=error instanceof Error?error.message:"";
   if(message==="M02_R5_AUTH"||message==="M02_R5_ACCOUNT_CHANGED")return blocked("authority");
   if(message.startsWith("M02_ENROLLMENT_"))return blocked("ambiguous");
  }
  const reason=classifyMacro02QueueEligibilityR5(enrollment,item,await host.readAuthorityRows(),uid);
  if(host.requireIsolated){
   if(!enrollment||(reason!==null&&reason!=='authority')||!host.allowIsolatedDose||!await host.allowIsolatedDose(enrollment))return blocked(reason??'authority');
  }else if(reason&&!(reason==='authority'&&enrollment&&host.allowIsolatedDose&&await host.allowIsolatedDose(enrollment))){
   if(reason==='authority'&&enrollment&&host.recoverCommitted&&await host.recoverCommitted(enrollment))return {kind:'attempted',finalized:true};
   if(reason==='authority'&&enrollment&&host.recoverBlocked&&await host.recoverBlocked(enrollment))return {kind:'attempted',finalized:true};
   return blocked(reason);
  }
 }
 if(await host.pendingPredecessor())return blocked("dependency");
 if(!await markQueueEligibilityR5(item,null))return {kind:"superseded"};
 return {kind:"attempted",finalized:await host.dispatch()};
}
