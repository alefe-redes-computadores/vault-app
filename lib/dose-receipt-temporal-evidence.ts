import { classifyDoseRealization, doseConfirmationInstant } from './dose-slot-authority';
import { sameClinicalInstant, verifyDoseSnapshotAck, type DoseSnapshot } from './dose-premium/compatibility';
import { verifyRemoteDoseReceipt, type RemoteDoseReceipt } from './dose-premium/ingress-guard';

type Scope = {user_id:string;person_id:string};
/** Read-only projection of a canonical ledger receipt. Never produces a receipt,
 * substitutes the clinical instant, or changes the local synchronization flag. */
export function projectDoseReceiptTemporalEvidence(scope:Scope,row:Record<string,unknown>,proof:RemoteDoseReceipt|undefined){
 const empty={remoteCommittedAt:null,factRecordedAt:null} as {remoteCommittedAt:string|null;factRecordedAt:string|null};
 if(!scope.user_id||!scope.person_id||row.user_id!==scope.user_id||row.person_id!==scope.person_id||proof?.person_id!==scope.person_id||proof?.ack?.deleted!==false)return empty;
 const remoteCommittedAt=doseConfirmationInstant(proof.committed_at);
 const revision=doseConfirmationInstant(row.updated_at),created=doseConfirmationInstant(row.created_at);
 const after=proof.ack.dose;
 if(!remoteCommittedAt||!revision||!created||!after||!sameClinicalInstant(revision,after.updated_at)||!sameClinicalInstant(created,after.created_at)||!verifyRemoteDoseReceipt(scope.user_id,undefined,row,proof))return empty;
 const result={...empty,remoteCommittedAt};
 const actual=classifyDoseRealization(row);
 if((actual.state!=='taken'&&actual.state!=='ignored')||!actual.confirmedAt||Date.parse(actual.confirmedAt)>Date.parse(revision))return result;
 const previous=proof.previous;
 if(previous!==null){
   if(!previous||!verifyDoseSnapshotAck(previous,previous))return result;
   const identity=['id','user_id','person_id','medicamento_id','data','horario'] as const;
   if(!identity.every(key=>previous[key]===after[key])||!sameClinicalInstant(previous.created_at,created))return result;
   const beforeRevision=doseConfirmationInstant(previous.updated_at);
   if(!beforeRevision||Date.parse(beforeRevision)>=Date.parse(revision))return result;
   const before=classifyDoseRealization(previous);
   if(before.state==='unknown'||before.state==='conflict'||(before.state===actual.state&&sameClinicalInstant(before.confirmedAt,actual.confirmedAt)))return result;
 }else if(!sameClinicalInstant(created,revision))return result;
 // The canonical writer saves request.asOf as the postimage revision. Only
 // a verified factual transition certifies that device-reported record time.
 return {...result,factRecordedAt:revision};
}
