import { classifyDoseRealization, doseConfirmationInstant } from './dose-slot-authority';
import { sameClinicalInstant, verifyDoseSnapshotAck, type DoseSnapshot } from './dose-premium/compatibility';
import { verifyRemoteDoseReceipt, type RemoteDoseReceipt } from './dose-premium/ingress-guard';
import { medicationPending, type PendingItem } from './dose-premium/atomic-envelope';

type Scope = {user_id:string;person_id:string};
const identity=['id','user_id','person_id','medicamento_id','data','horario'] as const;
function exactDoseRevision(a:DoseSnapshot,b:DoseSnapshot):boolean {
 return Boolean(doseConfirmationInstant(a.created_at)&&doseConfirmationInstant(a.updated_at)&&
  sameClinicalInstant(a.created_at,b.created_at)&&sameClinicalInstant(a.updated_at,b.updated_at)&&
  verifyDoseSnapshotAck(a,b));
}
/** Only a canonical factual transition establishes the device-reported recording time.
 * A metadata-only revision is not a new clinical occurrence. */
function factTransitionRecordedAt(previous:DoseSnapshot|null,after:DoseSnapshot):string|null {
 const revision=doseConfirmationInstant(after.updated_at),created=doseConfirmationInstant(after.created_at);
 if(!revision||!created||Date.parse(created)>Date.parse(revision))return null;
 const actual=classifyDoseRealization(after);
 if((actual.state!=='taken'&&actual.state!=='ignored')||!actual.confirmedAt||Date.parse(actual.confirmedAt)>Date.parse(revision))return null;
 if(previous===null)return sameClinicalInstant(created,revision)?revision:null;
 if(!previous||!verifyDoseSnapshotAck(previous,previous)||!identity.every(key=>previous[key]===after[key])||!sameClinicalInstant(previous.created_at,created))return null;
 const beforeRevision=doseConfirmationInstant(previous.updated_at);
 if(!beforeRevision||Date.parse(beforeRevision)>=Date.parse(revision))return null;
 const before=classifyDoseRealization(previous);
 if(before.state==='unknown'||before.state==='conflict'||(before.state===actual.state&&sameClinicalInstant(before.confirmedAt,actual.confirmedAt)))return null;
 return revision;
}
/** Read-only projection of a canonical ledger receipt. Never produces a receipt,
 * substitutes the clinical instant, or changes the local synchronization flag. */
export function projectDoseReceiptTemporalEvidence(scope:Scope,row:Record<string,unknown>,proof:RemoteDoseReceipt|undefined){
 const empty={remoteCommittedAt:null,factRecordedAt:null} as {remoteCommittedAt:string|null;factRecordedAt:string|null};
 if(!scope.user_id||!scope.person_id||row.user_id!==scope.user_id||row.person_id!==scope.person_id||proof?.person_id!==scope.person_id||proof?.ack?.deleted!==false)return empty;
 const remoteCommittedAt=doseConfirmationInstant(proof.committed_at);
 const after=proof.ack.dose;
 if(!remoteCommittedAt||!after||!exactDoseRevision(after,row as DoseSnapshot)||!verifyRemoteDoseReceipt(scope.user_id,undefined,row,proof))return empty;
 return {remoteCommittedAt,factRecordedAt:factTransitionRecordedAt(proof.previous,after)};
}
/** The existing transactional outbox proves a local factual transition, not a
 * remote commit. The current row and complete pending medication chain must
 * match. No fallback for legacy, malformed or compound envelopes. */
export function projectPendingDoseRecordingTime(scope:Scope,row:Record<string,unknown>,queue:readonly PendingItem[]):string|null {
 if(!scope.user_id||!scope.person_id||row.user_id!==scope.user_id||row.person_id!==scope.person_id||row.synced!==false||typeof row.id!=='string'||!row.id||typeof row.medicamento_id!=='string'||!row.medicamento_id)return null;
 try{
  const relevant=queue.filter(item=>item.payload.user_id===scope.user_id&&item.payload.person_id===scope.person_id&&
   (item.table==='medicamentos'?item.payload.id:item.payload.medicamento_id)===row.medicamento_id);
  // A different pending writer or unsupported envelope cannot certify the current row.
  if(relevant.some(item=>item.table==='doseLogs'&&item.payload.id===row.id&&
    (item.payload.macro02_atomic===undefined||item.payload.macro02_compound!==undefined||item.payload.macro02_metadata!==undefined)))return null;
  const chain=medicationPending(relevant,{...scope,medicationId:row.medicamento_id});
  if(new Set(chain.map(intent=>intent.operationId)).size!==chain.length)return null;
  const sameDose=chain.filter(intent=>intent.version===1&&(intent.after??intent.previous)?.id===row.id);
  const latest=sameDose.at(-1);
  if(!latest||latest.version!==1||!latest.after||!exactDoseRevision(latest.after,row as DoseSnapshot))return null;
  // Inspect only the latest factual transition. If it was a metadata update,
  // walk the still-present, exact causal dose preimages without guessing.
  let expected=latest.after;
  for(let i=sameDose.length-1;i>=0;i--){
   const intent=sameDose[i];
   if(intent.version!==1||!intent.after||!exactDoseRevision(intent.after,expected))return null;
   const time=factTransitionRecordedAt(intent.previous,intent.after);
   if(time)return time;
   const previous=intent.previous;
   if(!previous||!exactDoseRevision(previous,previous)||!identity.every(key=>previous[key]===intent.after![key]))return null;
   const a=classifyDoseRealization(previous),b=classifyDoseRealization(intent.after);
   if(a.state!==b.state||!sameClinicalInstant(a.confirmedAt,b.confirmedAt))return null;
   expected=previous;
  }
 }catch{/* Invalid or incomplete chain remains unproven. */}
 return null;
}
