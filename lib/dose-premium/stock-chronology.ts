import {assertAtomicAck,parseStockAtomicIntent,medicationPending,medicationQueueMatches,sameStock,type PendingItem,type StockAtomicIntent} from './atomic-envelope';
import {cycleIdentity} from './stock-cycle';
import {comparableDebit,type StockContext,type Conversion,type AutomaticNoMovementReason} from './stock-evidence';
import {readDoseUnit,type DoseUnitFields} from './historical-unit';
import {validInstant} from './center-view';

/** A cycle is not a timestamp. Only the count intention/receipt can establish
 * a count instant. The current revision is at most an upper bound on when
 * the already existing cycle started. */
export type CountChronology={user_id:string;person_id:string;medicationId:string;basis:string;at:string;physical:boolean};
export type StockChronologyDecision='debit'|'covered'|'unresolved';
// Date.parse truncates PostgreSQL's microseconds. Preserve the ordering of
// a receipt and an actual administration inside the same millisecond.
const ms=(value:unknown)=>validInstant(value)?Date.parse(value):NaN;
const micros=(value:unknown)=>{if(!validInstant(value))return NaN;const m=ms(value);const tail=(/\.(\d{1,6})(?:Z|[+-]\d{2}:\d{2})$/.exec(value)?.[1]??'').padEnd(6,'0').slice(3);return m*1000+Number(tail);};
export function compareStockInstants(a:unknown,b:unknown):number|null {
 const x=micros(a),y=micros(b);return Number.isSafeInteger(x)&&Number.isSafeInteger(y)?Math.sign(x-y):null;
}
/**
 * A validated, still-pending dose-only chain proves the same stock cycle
 * existed at its first preimage revision. Subsequent dose writes advance the
 * revision without creating a count. Reuse that earlier upper bound only
 * while the complete scoped chain, epoch and exact live tail still match.
 * This is NOT a count instant, physical coverage, receipt or cached grant.
 * Any stock operation, legacy/foreign epoch, gap, malformed chain, absent
 * revision or backwards clock leaves the original bound unchanged.
 */
export function doseChainRevisionBound(rows:readonly PendingItem[],stock:StockContext,revision:string|null|undefined,epoch:string):string|null|undefined{
 if(!cycleIdentity(stock.basis)||!validInstant(revision)||!epoch)return revision;
 const scoped=rows.filter(row=>medicationQueueMatches(row,stock));
 if(!scoped.length||scoped.some(row=>row.payload.macro02_atomic===undefined||row.payload.macro02_epoch!==epoch))return revision;
 try{
  const chain=medicationPending(scoped,stock),first=chain[0],last=chain.at(-1);
  if(!first||!last||!sameStock(last.stockAfter,stock)||compareStockInstants(last.stockRevisionAfter,revision)!==0)return revision;
  if(chain.some(intent=>intent.version!==1||intent.stockBefore.basis!==stock.basis||intent.stockAfter.basis!==stock.basis||intent.stockBefore.unit!==stock.unit||intent.stockAfter.unit!==stock.unit||compareStockInstants(intent.stockRevisionBefore,intent.stockRevisionAfter)===null||compareStockInstants(intent.stockRevisionBefore,intent.stockRevisionAfter)===1))return revision;
  return validInstant(first.stockRevisionBefore)&&compareStockInstants(first.stockRevisionBefore,revision)===-1?first.stockRevisionBefore:revision;
 }catch{return revision;}
}
const scopeMatches=(proof:CountChronology,stock:StockContext)=>proof.user_id===stock.user_id&&proof.person_id===stock.person_id&&proof.medicationId===stock.medicationId&&proof.basis===stock.basis;
/** Session-only memo of verified committed count receipts. No cache of absence
 * or pending intentions. Scope, unit, basis and activation epoch are part of
 * the key; the canonical transaction still rechecks current stock and proof. */
export function createCountChronologyCache(ttlMs=15*60*1000,limit=64){
 const entries=new Map<string,{proof:CountChronology;expires:number}>();
 const key=(stock:StockContext,epoch:string)=>JSON.stringify([stock.user_id,stock.person_id,stock.medicationId,stock.basis,stock.unit,epoch]);
 return {
  key,
  get(stock:StockContext,epoch:string,now=Date.now()):CountChronology|null{
   const k=key(stock,epoch),entry=entries.get(k);
   if(!entry||entry.expires<=now||!scopeMatches(entry.proof,stock)){entries.delete(k);return null;}
   return {...entry.proof};
  },
  remember(stock:StockContext,epoch:string,proof:CountChronology,now=Date.now()){
   if(!cycleIdentity(stock.basis)||!epoch||!scopeMatches(proof,stock)||!validInstant(proof.at))return;
   const k=key(stock,epoch);entries.delete(k);entries.set(k,{proof:{...proof},expires:now+ttlMs});
   while(entries.size>limit){const first=entries.keys().next();if(first.done)break;entries.delete(first.value);}
  },
 };
}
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
/** V51: separate, strictly scoped cycle lookup. Older count writers assigned
 * the operation UUID independently of the cycle UUID. R7's exact-ID recovery
 * semantics remain unchanged; never reinterpret absence at that fence. */
export function countChronologyFromCycleReceipt(raw:unknown,stock:StockContext,epoch:string):CountChronology|null {
 try {
  if(!raw||typeof raw!=='object'||!cycleIdentity(stock.basis))return null;
  const v=raw as {account_id?:unknown;fence_id?:unknown;person_id?:unknown;medication_id?:unknown;basis?:unknown;complete?:unknown;rows?:unknown[]};
  if(v.account_id!==stock.user_id||v.person_id!==stock.person_id||v.medication_id!==stock.medicationId||v.basis!==stock.basis||v.fence_id!==`m02-stock-count-v51:${stock.user_id}:${epoch}`||v.complete!==true||!Array.isArray(v.rows)||v.rows.length!==1)return null;
  const row=v.rows[0] as {operation_id?:unknown;status?:unknown;request?:unknown;ack?:unknown}|null;
  if(!row||row.status!=='committed'||!cycleIdentity(row.operation_id))return null;
  const request=parseStockAtomicIntent(row.request);
  if(request.operationId!==row.operation_id)return null;
  assertAtomicAck(request,row.ack);
  return countChronology(request,stock);
 } catch {return null;}
}
export function decideStockChronology(stock:StockContext,revision:string|null|undefined,actualAt:string|undefined,asOf:string,proof:CountChronology|null):StockChronologyDecision {
 const actual=ms(actualAt),rev=ms(revision);
 const actualVsNow=compareStockInstants(actualAt,asOf);
 if(!cycleIdentity(stock.basis)||actualVsNow===null||actualVsNow>0)return 'unresolved';
 if(proof&&scopeMatches(proof,stock)){
  const count=ms(proof.at);
  const countVsNow=compareStockInstants(proof.at,asOf),countVsRevision=compareStockInstants(proof.at,revision);
  if(Number.isFinite(count)&&countVsNow!==null&&countVsNow<=0&&(!Number.isFinite(rev)||countVsRevision!==null&&countVsRevision<=0)){
   // A minute-only timestamp cannot demonstrate precedence inside that minute.
   if(compareStockInstants(actualAt,proof.at)===1)return 'debit';
   if(proof.physical&&Math.floor(actual/60000)<Math.floor(count/60000))return 'covered';
   return 'unresolved';
  }
 }
 // A valid extant cycle must predate its observed revision. The revision
 // is an upper bound only; it never establishes a count or covers a fact.
 return Number.isFinite(rev)&&compareStockInstants(revision,asOf)!==null&&compareStockInstants(revision,asOf)!<=0&&compareStockInstants(actualAt,revision)===1?'debit':'unresolved';
}

export function countChronologyFromPending(rows:readonly PendingItem[],stock:StockContext,epoch:string):CountChronology|null {
 const candidates=medicationPending(rows,stock).filter((a):a is StockAtomicIntent=>a.version===2&&a.stockAfter.basis===stock.basis&&a.stockBefore.basis!==stock.basis);
 if(candidates.length!==1)return null;
 const a=candidates[0];
 if(!rows.some(row=>medicationQueueMatches(row,stock)&&row.payload.macro02_epoch===epoch&&(row.payload.macro02_atomic as {operationId?:string}|undefined)?.operationId===a.operationId))return null;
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
