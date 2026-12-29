import {recoveryOperationR7} from './active-receipt-recovery-r7';
import {cutoverCanonical} from './cutover-recovery';
import {parseMacro02Enrollment,type Enrollment} from './cutover-enrollment-authority';
import {parseMacro02DeviceR5} from './cutover-device-authority-r5';
import {isMacro02AuthorityTable} from './authority-session';
import type {PendingItem} from './atomic-envelope';

const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
function envelope(row:PendingItem){
 const p=row.payload;
 if(!record(p))return 'invalid' as const;
 const kinds=[p.macro02_atomic!==undefined?'atomic':null,p.macro02_metadata!==undefined?'metadata':null,p.macro02_compound!==undefined?'compound':null].filter(Boolean);
 return kinds.length>1?'invalid':kinds.length===0?'legacy':kinds[0] as 'atomic'|'metadata'|'compound';
}
export function authorityRowDiagnosticR9(row:PendingItem,uid:string,enrollment:Enrollment|null){
 const kind=envelope(row),owner=!record(row.payload)||typeof row.payload.user_id!=='string'||!row.payload.user_id?'unknown':row.payload.user_id===uid?'same':'other';
 const table=isMacro02AuthorityTable(row.table)?row.table:'unknown';
 const operation=['add','update','delete'].includes(row.operation)?row.operation:'unknown';
 let epoch='not-applicable',scope='unknown';
 if(owner==='same'&&kind!=='legacy'&&kind!=='invalid'){
  try{
   const op=recoveryOperationR7(row,uid);scope='valid';
   epoch=op.epoch===null?(row.payload.macro02_epoch===undefined?'missing':'invalid'):!enrollment?.epoch?'unknown':op.epoch===enrollment.epoch?'same':'different';
  }catch{scope='invalid';epoch='invalid';}
 }
 return {table,operation,envelope:kind,owner,scope,epoch};
}
export function authorityMarkerDiagnosticR9(raw:unknown,uid:string,e:Enrollment|null){
 try{const m=parseMacro02DeviceR5(raw,uid);return !m?'missing':!e?'unknown':e.state!=='premium'?'state-mismatch':m.epoch!==e.epoch?'epoch-mismatch':m.generation!==e.generation?'generation-mismatch':'matching';}catch{return 'invalid';}
}
/** Existing R7 active ledger only. An unbound atomic intention may be
 * recognized by a current, exact canonical receipt, without assigning it an
 * epoch or resending it. Explicit different/invalid epoch is never adopted.
 * Absence is evidence for specific review, not authority to write. */
export function persistentReceiptCandidateR9(row:PendingItem,uid:string,e:Enrollment){
 try{
  const current=parseMacro02Enrollment(e,uid),d=authorityRowDiagnosticR9(row,uid,current);
  if(current.state!=='premium'||!current.epoch||d.owner!=='same'||d.scope!=='valid'||d.table==='unknown')return null;
  if(d.epoch!=='same'&&!(d.envelope==='atomic'&&d.epoch==='missing'))return null;
  const op=recoveryOperationR7(row,uid);
  return uuid(op.id)?op:null;
 }catch{return null;}
}
export function verifyPersistentReceiptR9(row:PendingItem,uid:string,e:Enrollment,raw:unknown){
 const op=persistentReceiptCandidateR9(row,uid,e);
 if(!op||!record(raw)||raw.account_id!==uid||raw.fence_id!==`m02-active-receipts-r7:${uid}:${e.epoch}`||raw.complete!==true||!Array.isArray(raw.rows)||raw.rows.length!==1)return {kind:'unproven' as const};
 const receipt=raw.rows[0];
 if(!record(receipt)||receipt.operation_id!==op.id)return {kind:'unproven' as const};
 if(receipt.status==='absent_at_fence'&&!('request' in receipt)&&!('ack' in receipt))return {kind:'absent' as const};
 if(receipt.status!=='committed')return {kind:'unproven' as const};
 try{if(cutoverCanonical(receipt.request)!==cutoverCanonical(op.request))return {kind:'unproven' as const};op.ack(receipt.ack);return {kind:'committed' as const,envelope:op.kind,ack:receipt.ack};}catch{return {kind:'unproven' as const};}
}
