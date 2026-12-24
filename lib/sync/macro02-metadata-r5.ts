import {runSyncWriteWithDeadline} from '@/lib/sync/pull-request-deadline';
import {db} from '@/lib/db';
import {supabase} from '@/lib/supabase/client';
import type {SyncQueueItem} from '@/lib/types';
import {metadataIntentFromQueue,assertMacro02MetadataAck,finalizeMacro02MetadataReceipt,type MetadataAckR5} from '@/lib/dose-premium/cutover-metadata-transport-r5';
import {RESIDUAL_TABLES,projectResidualMetadataRow} from '@/lib/dose-premium/cutover-metadata-batch';
import {LEGACY_RECOVERY_ARCHIVE,LEGACY_DATE_FIELDS} from '@/lib/dose-premium/legacy-medication-recovery-r5';
import {exactMacro02ValueIdentity} from '@/lib/dose-premium/cutover-storage-codec';

async function withSession<T>(uid:string,run:(guard:()=>void,account:()=>Promise<string|null>)=>Promise<T>):Promise<T>{
 let invalid=false;const {data:{subscription}}=supabase.auth.onAuthStateChange(e=>{if(e!=='INITIAL_SESSION')invalid=true;});
 const guard=()=>{if(invalid)throw Error('M02_METADATA_SESSION_CHANGED');};
 const account=async()=>{guard();const {data,error}=await supabase.auth.getUser();guard();return error?null:data.user?.id??null;};
 try{if(await account()!==uid)throw Error('M02_METADATA_AUTH');return await run(guard,account);}finally{invalid=true;subscription.unsubscribe();}
}
/** New endpoint only. No ordinary row upsert or legacy fallback. */
export async function sendMacro02MetadataR5(item:SyncQueueItem,uid:string):Promise<MetadataAckR5>{
 if(item.payload.macro02_compound!==undefined)throw Error("M02_COMPOUND_TRANSPORT_REQUIRED");
 const intent=metadataIntentFromQueue(item);if(!intent||intent.account_id!==uid)throw Error('M02_METADATA_SCOPE');
 return withSession(uid,async(guard,account)=>{
  const {data,error}=await (async()=>{try{return await runSyncWriteWithDeadline(signal=>supabase.rpc('vault_macro02_commit_metadata_r5',{p_intent:intent}).abortSignal(signal));}catch{throw Error('M02_METADATA_REMOTE_UNAVAILABLE');}})();guard();
  if(error){
   // Preserve a safe server classification, not raw details or clinical payloads.
   const code=String(error.message??'');
   if(/^M02_R5_[A-Z_]+$/.test(code))throw Error(code);
   throw Error('M02_METADATA_REMOTE_UNAVAILABLE');
  }
  const current=await account().catch(()=>null);if(current!==uid)throw Error('M02_METADATA_ACCOUNT_CHANGED');guard();
  try{return assertMacro02MetadataAck(intent,data);}catch{throw Error('M02_METADATA_TRANSPORT_ACK');}
 });
}
export async function finalizeMacro02MetadataR5(item:SyncQueueItem,ack:unknown,assertRecoverySession:()=>void=()=>{}):Promise<boolean>{
 if(item.payload.macro02_compound!==undefined)throw Error("M02_COMPOUND_FINALIZE_REQUIRED");
 const intent=metadataIntentFromQueue(item);if(!intent)throw Error('M02_METADATA_INTENT');
 const recoveryId=item.payload.legacy_recovery_id;
 if(recoveryId!==undefined&&typeof recoveryId!=='string')throw Error('M02_LEGACY_ARCHIVE_SCOPE');
 const archive=typeof recoveryId==='string'?db.table(LEGACY_RECOVERY_ARCHIVE):null;
 // Keep exact original local bytes until the new receipt is consumed.
 let confirmedDates:Record<string,unknown>|undefined;
 return withSession(intent.account_id,(guard,account)=>finalizeMacro02MetadataReceipt({
  assertSession:()=>{assertRecoverySession();guard();},authenticatedAccount:account,
  transaction:run=>db.transaction('rw',[db.syncQueue,...RESIDUAL_TABLES.map(t=>db.table(t)),...(archive?[archive]:[])],run),
  queue:id=>db.syncQueue.get(id),row:async(t,id)=>{
   const row=await db.table(t).get(id);
   if(!archive||typeof recoveryId!=='string')return row;
   const saved=await archive.get(recoveryId);
   if(saved?.date_choice!=='cloud')return row;
   const c=intent.changes[0],expected=c.after;
   if(!row||t!=='medicamentos'||intent.changes.length!==1||c.kind!=='medication-metadata'||!expected||!c.before||expected.id!==id||saved.state!=='staged'||saved.account_id!==intent.account_id||saved.person_id!==row.person_id||saved.operation_id!==intent.operation_id||!saved.document_evidence||!saved.date_evidence||exactMacro02ValueIdentity(saved.replacement)!==exactMacro02ValueIdentity(intent)||saved.original_identity!==exactMacro02ValueIdentity(saved.original)||exactMacro02ValueIdentity(saved.local_postimage)!==exactMacro02ValueIdentity(row))throw Error('M02_METADATA_TRANSPORT_LOCAL_POSTIMAGE_CHANGED');
   const projected=projectResidualMetadataRow('medicamentos',row);
   const same=(a:unknown,b:unknown)=>exactMacro02ValueIdentity(a)===exactMacro02ValueIdentity(b);
   if(Object.keys(expected).some(k=>!(LEGACY_DATE_FIELDS as readonly string[]).includes(k)&&!same(projected[k],expected[k]))||LEGACY_DATE_FIELDS.some(k=>!same(expected[k],c.before![k])||!same(expected[k],saved.observed_remote[k])||!same(projected[k],saved.original.payload[k])))throw Error('M02_LEGACY_ARCHIVE_SCOPE');
   confirmedDates=Object.fromEntries(LEGACY_DATE_FIELDS.map(k=>[k,expected[k]]));
   return {...row,...confirmedDates};
  },
  markSynced:async(t,id)=>{if(await db.table(t).update(id,{...confirmedDates,synced:true})!==1)throw Error('M02_METADATA_LOCAL_MARK');},
  removeQueue:async id=>{
   if(archive&&typeof recoveryId==='string'){
    const saved=await archive.get(recoveryId);
    if(!saved||saved.account_id!==intent.account_id||saved.person_id!==item.payload.person_id||saved.operation_id!==intent.operation_id||saved.state!=='staged'||exactMacro02ValueIdentity(saved.replacement)!==exactMacro02ValueIdentity(intent)||saved.original_identity!==exactMacro02ValueIdentity(saved.original))throw Error('M02_LEGACY_ARCHIVE_SCOPE');
    const receipt=assertMacro02MetadataAck(intent,ack);
    if(await archive.update(recoveryId,{state:'confirmed',receipt,confirmed_at:new Date().toISOString()})!==1)throw Error('M02_LEGACY_ARCHIVE_RECEIPT');
   }
   await db.syncQueue.delete(id);
  },
 },item,ack));
}
