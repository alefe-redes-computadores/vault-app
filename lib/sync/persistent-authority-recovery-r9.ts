import {db} from '@/lib/db';
import {supabase} from '@/lib/supabase/client';
import {readMacro02EnrollmentR5} from './macro02-enrollment-r5';
import {readMacro02AuthorityQueue} from './macro02-authority-queue';
import {runPullReadWithDeadline} from './pull-request-deadline';
import {createMacro02AuthChangeFilter} from '@/lib/dose-premium/cutover-auth-lifecycle';
import {cutoverCanonical} from '@/lib/dose-premium/cutover-recovery';
import {authorityRowDiagnosticR9,authorityMarkerDiagnosticR9,persistentReceiptCandidateR9,verifyPersistentReceiptR9} from '@/lib/dose-premium/persistent-authority-recovery-r9';
import {assertAtomicAck,intentFromQueue} from '@/lib/dose-premium/atomic-envelope';
import {finalizeMacro02Atomic} from './macro02-atomic';
import {finalizeCompoundR6} from './macro02-compound-r6';
import {finalizeMacro02MetadataR5} from './macro02-metadata-r5';
import type {Enrollment} from '@/lib/dose-premium/cutover-enrollment-authority';
import type {SyncQueueItem} from '@/lib/types';

type ReceiptStatus='not-eligible'|'unavailable'|'absent'|'unproven'|'committed'|'finalized'|'local-conflict';
/** Fresh token-pinned authenticated read; no server write, no rebind and
 * no cached grant. Keep invalidation live through the exact local CAS. */
async function examine(uid:string,item:SyncQueueItem,expected:Enrollment,finalize:boolean):Promise<ReceiptStatus>{
 const candidate=persistentReceiptCandidateR9(item,uid,expected);
 if(!candidate)return 'not-eligible';
 let invalid=false;
 const changed=createMacro02AuthChangeFilter();
 const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{if(changed(event,session))invalid=true;});
 const invalidate=()=>{invalid=true;};
 const guard=()=>{if(invalid)throw Error('M02_R9_SESSION_CHANGED');};
 if(typeof window!=='undefined')window.addEventListener('pagehide',invalidate);
 try{
  const before=await supabase.auth.getSession();guard();
  const token=before.data.session?.access_token;
  if(before.error||before.data.session?.user.id!==uid||!token)return 'unavailable';
  const fresh=await readMacro02EnrollmentR5(uid);guard();
  if(cutoverCanonical(fresh)!==cutoverCanonical(expected)||!fresh.epoch)return 'unavailable';
  const {data,error}=await runPullReadWithDeadline(signal=>supabase.rpc('vault_macro02_read_active_receipts_r7',{p_epoch:fresh.epoch,p_ids:[candidate.id]}).setHeader('Authorization','Bearer '+token).abortSignal(signal));guard();
  if(error)return 'unavailable';
  const after=await readMacro02EnrollmentR5(uid);guard();
  const current=await supabase.auth.getSession();guard();
  if(current.error||current.data.session?.user.id!==uid||current.data.session.access_token!==token||cutoverCanonical(after)!==cutoverCanonical(fresh))return 'unavailable';
  const proof=verifyPersistentReceiptR9(item,uid,fresh,data);
  if(proof.kind!=='committed'||!finalize)return proof.kind;
  try{
   guard();
   const done=proof.envelope==='atomic'
    ?await finalizeMacro02Atomic(item,assertAtomicAck(intentFromQueue(item)!,proof.ack),guard)
    :proof.envelope==='compound'?await finalizeCompoundR6(item,proof.ack,guard):await finalizeMacro02MetadataR5(item,proof.ack,guard);
   guard();return done?'finalized':'local-conflict';
  }catch{return 'local-conflict';}
 }catch{return 'unavailable';}finally{invalid=true;subscription.unsubscribe();if(typeof window!=='undefined')window.removeEventListener('pagehide',invalidate);}
}
export async function recoverBlockedReceiptR9(item:SyncQueueItem,uid:string,e:Enrollment):Promise<boolean>{
 return await examine(uid,item,e,true)==='finalized';
}
/** Inspect only the protected queue, including failed rows. No payload,
 * account ID, epoch, medication, timestamp or error string leaves this module. */
export async function inspectPersistentAuthorityR9(uid:string){
 const rows=await readMacro02AuthorityQueue();
 const relevant=rows.filter(row=>!row.payload?.user_id||row.payload.user_id===uid);
 const e=await readMacro02EnrollmentR5(uid).catch(()=>null);
 const marker=authorityMarkerDiagnosticR9(await db.table('macro02_device_enrollment').get(uid),uid,e);
 const counts=new Map<string,{table:string;operation:string;envelope:string;owner:string;scope:string;epoch:string;receipt:ReceiptStatus;count:number}>();
 let examined=0;
 for(const item of relevant){
  const d=authorityRowDiagnosticR9(item,uid,e);
  const receipt:ReceiptStatus=e&&examined<8?(persistentReceiptCandidateR9(item,uid,e)?(examined++,await examine(uid,item,e,false)):'not-eligible'):'unavailable';
  const key=JSON.stringify({...d,receipt});
  const found=counts.get(key);
  if(found)found.count++;else counts.set(key,{...d,receipt,count:1});
 }
 return {enrollment:e?.state??'unavailable',marker,rows:[...counts.values()]};
}
