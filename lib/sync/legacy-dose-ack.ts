import type {SyncQueueItem,DoseLog} from '@/lib/types';
import {exactMacro02ValueIdentity} from '@/lib/dose-premium/cutover-storage-codec';
import {assertDosePremiumAck} from '@/lib/dose-premium/wire-fields';
import type {DoseSnapshot} from '@/lib/dose-premium/compatibility';
type Host={
 transaction<T>(fn:()=>Promise<T>):Promise<T>;
 readQueue(id:string):Promise<SyncQueueItem|undefined>;
 readDose(id:string):Promise<DoseLog|undefined>;
 hasOtherQueue(key:string,id:string):Promise<boolean>;
 markSynced(id:string):Promise<number>;
 deleteQueue(id:string):Promise<void>;
};
const same=(a:unknown,b:unknown)=>exactMacro02ValueIdentity(a)===exactMacro02ValueIdentity(b);
/** Finalize only the exact ordinary writer's read-back. No SELECT-based
 * repair of an orphan marker, no replay, no stock write and no new receipt.
 * The local marker and queue removal are one durable Dexie transaction. */
export async function finalizeLegacyDoseAck(host:Host,item:SyncQueueItem,expected:DoseSnapshot,rows:readonly DoseSnapshot[]|null){
 if(item.table!=='doseLogs'||!item.id||!['add','update'].includes(item.operation)||item.payload.macro02_atomic!==undefined||item.payload.macro02_metadata!==undefined||item.payload.macro02_compound!==undefined||item.chave!==`doseLogs:${expected.id}`||item.payload.id!==expected.id||item.payload.user_id!==expected.user_id||item.payload.person_id!==expected.person_id||item.payload.medicamento_id!==expected.medicamento_id)throw Error('M02_LEGACY_DOSE_ACK_SCOPE');
 assertDosePremiumAck(expected,rows);
 const queueId=item.id,doseId=expected.id;
 return host.transaction(async()=>{
  const queued=await host.readQueue(queueId),current=await host.readDose(doseId);
  if(!queued||!current||!same(queued,item)||await host.hasOtherQueue(item.chave,queueId))return false;
  const payload={...current} as Record<string,unknown>;delete payload.synced;
  // Only the precise queued postimage may be acknowledged. A newer local
  // clinical edit, even with the same wall-clock timestamp, keeps the queue.
  if(!same(payload,item.payload))return false;
  assertDosePremiumAck({...current,id:doseId,user_id:expected.user_id,person_id:expected.person_id,tomado_em:current.tomado_em||null,ignorado_em:current.ignorado_em||null,motivo:current.motivo||null},rows);
  if(await host.markSynced(doseId)!==1)throw Error('M02_LEGACY_DOSE_ACK_LOCAL');
  await host.deleteQueue(queueId);
  return true;
 });
}
