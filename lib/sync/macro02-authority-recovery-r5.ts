import {db} from '@/lib/db';
import {supabase} from '@/lib/supabase/client';
import {readMacro02EnrollmentR5} from './macro02-enrollment-r5';
import {runPullReadWithDeadline} from './pull-request-deadline';
import {finalizeMacro02Atomic} from './macro02-atomic';
import {recoveryOperationR7} from '@/lib/dose-premium/active-receipt-recovery-r7';
import {assertAtomicAck,type PendingItem} from '@/lib/dose-premium/atomic-envelope';
import {cutoverCanonical} from '@/lib/dose-premium/cutover-recovery';
import {createMacro02AuthChangeFilter} from '@/lib/dose-premium/cutover-auth-lifecycle';
import {parseMacro02DeviceR5} from '@/lib/dose-premium/cutover-device-authority-r5';
import {isMacro02AuthorityTable} from '@/lib/dose-premium/authority-session';
import {partitionIsolatedRegistrationR5} from '@/lib/dose-premium/cutover-isolated-dose-r5';
import {readMacro02AuthorityQueue} from './macro02-authority-queue';
import type {Enrollment} from '@/lib/dose-premium/cutover-enrollment-authority';
import type {SyncQueueItem} from '@/lib/types';

type Evidence='committed'|'absent'|'divergent'|'unavailable'|'unsupported';
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const ownedOrUnknown=(q:PendingItem,uid:string)=>isMacro02AuthorityTable(q.table)&&(!q.payload?.user_id||q.payload.user_id===uid);
const uuid=(x:unknown)=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);

/** A missing historical epoch is not a writer grant. The current ledger may
 * prove that this exact immutable operation already committed. An explicitly
 * different epoch is never rebound or queried as if it were current. */
function eligible(item:PendingItem,uid:string,e:Enrollment){
 if(e.state!=='premium'||e.account_id!==uid||!e.epoch||item.payload?.user_id!==uid)return null;
 try{
  const op=recoveryOperationR7(item,uid);
  if(op.epoch===e.epoch)return op;
  if(op.kind==='atomic'&&item.payload.macro02_epoch===undefined)return op;
 }catch{/* malformed or ordinary intent: no receipt lookup by guessed ID */}
 return null;
}
async function withReceipt<T>(item:PendingItem,uid:string,expected:Enrollment,accept:(status:Evidence,ack:unknown,guard:()=>void)=>Promise<T>):Promise<T>{
 const op=eligible(item,uid,expected);
 if(!op)return accept('unsupported',null,()=>{});
 let invalid=false;const changed=createMacro02AuthChangeFilter();
 const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{if(changed(event,session))invalid=true;});
 const guard=()=>{if(invalid)throw Error('M02_P0_RECEIPT_SESSION');};
 try{
  const session=await supabase.auth.getSession(),token=session.data.session?.access_token;
  if(session.error||session.data.session?.user.id!==uid||!token)return accept('unavailable',null,guard);
  const before=await readMacro02EnrollmentR5(uid);guard();
  if(cutoverCanonical(before)!==cutoverCanonical(expected))return accept('unavailable',null,guard);
  const {data,error}=await runPullReadWithDeadline(signal=>supabase.rpc('vault_macro02_read_active_receipts_r7',{p_epoch:expected.epoch,p_ids:[op.id]}).setHeader('Authorization','Bearer '+token).abortSignal(signal));
  guard();if(error)return accept('unavailable',null,guard);
  const after=await readMacro02EnrollmentR5(uid),current=await supabase.auth.getSession();guard();
  if(cutoverCanonical(after)!==cutoverCanonical(before)||current.error||current.data.session?.user.id!==uid||current.data.session?.access_token!==token)return accept('unavailable',null,guard);
  if(!record(data)||data.account_id!==uid||data.fence_id!==`m02-active-receipts-r7:${uid}:${expected.epoch}`||data.complete!==true||!Array.isArray(data.rows)||data.rows.length!==1)return accept('divergent',null,guard);
  const row=data.rows[0];
  if(!record(row)||row.operation_id!==op.id)return accept('divergent',null,guard);
  if(row.status==='absent_at_fence'&&!('request' in row)&&!('ack' in row))return accept('absent',null,guard);
  try{if(row.status!=='committed'||cutoverCanonical(row.request)!==cutoverCanonical(op.request))return accept('divergent',null,guard);op.ack(row.ack);}catch{return accept('divergent',null,guard);}
  guard();return await accept('committed',row.ack,guard);
 }finally{invalid=true;subscription.unsubscribe();}
}

/** Only a single immutable atomic intent with a missing historical binding
 * may be finalized by this recovery route. No send, no epoch adoption, no
 * new operation, no retry reset. The canonical local finalizer repeats
 * exclusive queue and exact postimage checks in its own transaction. */
export async function recoverCommittedAuthorityIntentR5(item:SyncQueueItem,uid:string,enrollment:Enrollment):Promise<boolean>{
 if(item.payload?.macro02_epoch!==undefined||item.payload?.macro02_compound!==undefined||item.payload?.macro02_metadata!==undefined)return false;
 const op=eligible(item,uid,enrollment);if(!op||op.kind!=='atomic'||op.epoch!==null)return false;
 try{
  const marker=parseMacro02DeviceR5(await db.table('macro02_device_enrollment').get(uid),uid);
  if(!marker||marker.epoch!==enrollment.epoch||marker.generation!==enrollment.generation)return false;
  const rows=(await db.syncQueue.toArray()).filter(q=>ownedOrUnknown(q,uid));
  if(rows.length!==1||rows[0].id!==item.id)return false;
  return await withReceipt(item,uid,enrollment,async(status,ack,guard)=>{
   if(status!=='committed')return false;
   return finalizeMacro02Atomic(item,assertAtomicAck(op.request,ack),guard,marker);
  });
 }catch{return false;}
}

/** Owner-only, category-only diagnostic. Never return identifiers, hashes,
 * clinical content, remote ledger bytes, raw error messages or tokens. */
export async function readAuthorityConflictDiagnosticR5(uid:string):Promise<string[]>{
 const all=await readMacro02AuthorityQueue(),local=all.filter(q=>ownedOrUnknown(q,uid));
 let e:Enrollment|null=null;try{e=await readMacro02EnrollmentR5(uid);}catch{}
 let marker='indisponível';
 try{const m=parseMacro02DeviceR5(await db.table('macro02_device_enrollment').get(uid),uid);
  marker=!m?'ausente':!e?'não comparado':m.epoch!==e.epoch?'período divergente':m.generation!==e.generation?'revisão divergente':'compatível';
 }catch{marker='inválido';}
 const summary=[`Conta: ${e?e.state==='premium'?'ativa':e.state==='legacy'?'anterior':'restrita':'não confirmada'}`,`Aparelho: ${marker}`,`Envios protegidos: ${local.length}`];
 // Independent sibling intents must not hide the recoverable legacy row.
 const isolated=e?.state==='premium'&&e.epoch?partitionIsolatedRegistrationR5(all,uid,e.epoch):null;
 const q=local.length===1?local[0]:isolated?local.find(row=>row.table==='medicamentos'&&row.payload?.id===isolated.medicationId&&row.payload?.person_id===isolated.personId):undefined;
 if(!q)return summary;
 const p=q.payload;
 if(!p||p.user_id!==uid)return [...summary,'Origem do envio: não comprovada'];
 const category=q.table==='doseLogs'?'registro de cuidado':q.table==='medicamentos'?'cadastro':q.table==='renovacoes'?'documento ou aquisição':'planejamento';
 const operation=q.operation==='add'?'inclusão':q.operation==='update'?'alteração':q.operation==='delete'?'remoção':'indefinida';
 const envelope=p.macro02_compound!==undefined?'composto':p.macro02_metadata!==undefined?'metadados':p.macro02_atomic!==undefined?'atômico':'anterior';
 let binding='não demonstrado',receipt:Evidence='unsupported';
 try{const op=recoveryOperationR7(q,uid);binding=op.epoch===null?p.macro02_epoch===undefined?'ausente':'inválido':!e?'não comparado':op.epoch===e.epoch?'compatível':'divergente';}catch{if(envelope!=='anterior')binding='inválido';}
 if(e&&eligible(q,uid,e))try{receipt=await withReceipt(q,uid,e,async status=>status);}catch{receipt='unavailable';}
 const labels:Record<Evidence,string>={committed:'exato confirmado',absent:'não localizado na consulta atual',divergent:'divergente',unavailable:'consulta indisponível',unsupported:'prova não disponível para esta origem'};
 return [...summary,`Tipo: ${category} · ${operation} · ${envelope}`,`Vínculo do envio: ${binding}`,`Recibo: ${labels[receipt]}`];
}
