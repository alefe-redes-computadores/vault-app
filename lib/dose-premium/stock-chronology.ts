import {assertAtomicAck,parseStockAtomicIntent,medicationPending,type PendingItem,type StockAtomicIntent} from './atomic-envelope';
import {cycleIdentity} from './stock-cycle';
import {comparableDebit,type StockContext,type Conversion,type AutomaticNoMovementReason} from './stock-evidence';
import {readDoseUnit,type DoseUnitFields} from './historical-unit';

/** A cycle is not a timestamp. Only the count intention/receipt can establish
 * a count instant. The current revision is at most an upper bound on when
 * the already existing cycle started. */
export type CountChronology={user_id:string;person_id:string;medicationId:string;basis:string;at:string;physical:boolean};
export type StockChronologyDecision='debit'|'covered'|'unresolved';
const ms=(value:unknown)=>typeof value==='string'?Date.parse(value):NaN;
const scopeMatches=(proof:CountChronology,stock:StockContext)=>proof.user_id===stock.user_id&&proof.person_id===stock.person_id&&proof.medicationId===stock.medicationId&&proof.basis===stock.basis;
export function countChronology(intent:StockAtomicIntent,stock:StockContext):CountChronology|null {
 const a=parseStockAtomicIntent(intent),s=a.stockAfter;
 if(!cycleIdentity(stock.basis)||s.basis!==stock.basis||a.stockBefore.basis===s.basis||s.user_id!==stock.user_id||s.person_id!==stock.person_id||s.medicationId!==stock.medicationId||s.unit!==stock.unit||a.mode==='adjustment'||!a.stockRevisionAfter)return null;
 return {user_id:s.user_id,person_id:s.person_id,medicationId:s.medicationId,basis:s.basis,at:a.stockRevisionAfter,physical:a.mode==='count'||a.countedCurrentStock!==null};
}
/** New cycles use their own UUID as the corresponding stock operation UUID.
 * Old cycles are never relabelled; absent receipts do not prove chronology. */
export function countOperationIdentity(before:string,after:string,random:()=>string):string {
 return cycleIdentity(after)&&after!==before?after:random();
}
export function countChronologyFromReceipt(raw:unknown,stock:StockContext,epoch:string):CountChronology|null {
 try{
  if(!raw||typeof raw!=='object'||!cycleIdentity(stock.basis))return null;
  const response=raw as {account_id?:unknown;fence_id?:unknown;complete?:unknown;rows?:unknown[]};
  if(response.account_id!==stock.user_id||response.fence_id!==`m02-active-receipts-r7:${stock.user_id}:${epoch}`||response.complete!==true||!Array.isArray(response.rows)||response.rows.length!==1)return null;
  const r=response.rows[0] as {operation_id?:unknown;status?:unknown;request?:unknown;ack?:unknown}|null;
  if(!r||r.operation_id!==stock.basis||r.status!=='committed')return null;
  const request=parseStockAtomicIntent(r.request);
  if(request.operationId!==stock.basis)return null;
  assertAtomicAck(request,r.ack);
  return countChronology(request,stock);
 }catch{return null;}
}
export function decideStockChronology(stock:StockContext,revision:string|null|undefined,actualAt:string|undefined,asOf:string,proof:CountChronology|null):StockChronologyDecision {
 const actual=ms(actualAt),now=ms(asOf),rev=ms(revision);
 if(!cycleIdentity(stock.basis)||!Number.isFinite(actual)||!Number.isFinite(now)||actual>now)return 'unresolved';
 if(proof&&scopeMatches(proof,stock)){
  const count=ms(proof.at);
  if(Number.isFinite(count)&&count<=now&&(!Number.isFinite(rev)||count<=rev)){
   // A minute-only timestamp cannot demonstrate precedence inside that minute.
   if(actual>count)return 'debit';
   if(proof.physical&&Math.floor(actual/60000)<Math.floor(count/60000))return 'covered';
   return 'unresolved';
  }
 }
 return Number.isFinite(rev)&&rev<=now&&actual>rev?'debit':'unresolved';
}

export function countChronologyFromPending(rows:readonly PendingItem[],stock:StockContext,epoch:string):CountChronology|null {
 const candidates=medicationPending(rows,stock).filter((a):a is StockAtomicIntent=>a.version===2&&a.stockAfter.basis===stock.basis&&a.stockBefore.basis!==stock.basis);
 if(candidates.length!==1)return null;
 const a=candidates[0];
 if(!rows.some(row=>row.payload.macro02_epoch===epoch&&(row.payload.macro02_atomic as {operationId?:string}|undefined)?.operationId===a.operationId))return null;
 return countChronology(a,stock);
}

/** The canonical writer uses this decision, not a client/UI stock switch.
 * All reasons already belong to the deployed evidence wire contract. */
export function automaticAdministrationStock(input:{stock:StockContext;revision?:string|null;actualAt?:string;asOf:string;proof:CountChronology|null;quantity?:number|null;unit:Partial<DoseUnitFields>;conversion?:Conversion;strict?:boolean}):{adjustStock:boolean;historicalReview:false;requireRegisteredStock:boolean;automaticNoMovement?:AutomaticNoMovementReason}{
 const {stock,quantity,unit}=input;
 const order=decideStockChronology(stock,input.revision,input.actualAt,input.asOf,input.proof);
 if(order==='covered')return {adjustStock:false,historicalReview:false,requireRegisteredStock:false,automaticNoMovement:'historical_review'};
 const amount=comparableDebit(quantity,unit,stock,input.conversion);
 const reason:AutomaticNoMovementReason|null=!(typeof quantity==='number'&&Number.isFinite(quantity)&&quantity>0)?'unknown_quantity':
  readDoseUnit(unit).state!=='known'?'unknown_unit':order!=='debit'?'unavailable_basis':
  stock.balance===null||!Number.isFinite(stock.balance)?'unknown_balance':amount===null?'incompatible_unit':
  stock.balance<amount?'unknown_balance':null;
 if(reason){if(input.strict)throw Error('A movimentação desta tomada não está comprovada. Revise individualmente; nenhum débito foi criado.');return {adjustStock:false,historicalReview:false,requireRegisteredStock:false,automaticNoMovement:reason};}
 return {adjustStock:true,historicalReview:false,requireRegisteredStock:true};
}
