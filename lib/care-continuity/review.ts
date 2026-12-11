import { validDay, validHour } from '@/lib/dose-premium/center-view';
import { homeReviewKey, type HomeDoseReview } from '@/lib/dose-premium/home-review';
import { validateReviewSelectionR3, type ReviewScopeR3, type ReviewSelectionR3 } from '@/lib/dose-premium/review-selection-r3';

export type CarePeriod = Readonly<{from:string;to:string}>;
export type CarePending = {medicamentoId:string;nome:string;data:string;horario:string;review:HomeDoseReview};
export type CareSession = Readonly<{scope:ReviewScopeR3;period:CarePeriod;keys:readonly string[]}>;
const scopeMatches=(a:ReviewScopeR3,b:ReviewScopeR3)=>!!b.user_id&&!!b.person_id&&a.user_id===b.user_id&&a.person_id===b.person_id;
export const careScopeKey=(scope:ReviewScopeR3)=>JSON.stringify([scope.user_id,scope.person_id]);
export function validCarePeriod(period:CarePeriod,today:string):boolean {
 return validDay(today)&&validDay(period.from)&&validDay(period.to)&&period.from<=period.to&&period.to<today;
}
/** Read-only projection of the actual DP01 rows. No new schedule or writer. */
export function projectCareContinuity<T extends CarePending>(rows:readonly T[],scope:ReviewScopeR3,today:string,period?:CarePeriod){
 if(!validDay(today)||!scope.user_id||!scope.person_id)return {pending:[] as T[],exceptions:[] as T[],days:[] as string[],period:null,byDate:[] as {id:string;items:T[]}[],byMedication:[] as {id:string;items:T[]}[],error:'Contexto indisponível para revisão.'};
 const slots=new Map<string,Map<string,T>>(),invalid:T[]=[];
 for(const row of rows){
  if(!row?.review?.scope||!scopeMatches(row.review.scope,scope))continue;
  const s=row.review.scope;
  if(typeof row.data!=='string'||typeof row.horario!=='string'||!validDay(row.data)||!validHour(row.horario)||s.medicamento_id!==row.medicamentoId||s.data!==row.data||s.horario!==row.horario){invalid.push(row);continue;}
  if(row.data>=today)continue;
  if(period&&(!validCarePeriod(period,today)||row.data<period.from||row.data>period.to))continue;
  const slot=JSON.stringify([scope.user_id,scope.person_id,row.medicamentoId,row.data,row.horario]);
  let versions=slots.get(slot);if(!versions){versions=new Map();slots.set(slot,versions);}
  const key=homeReviewKey(row.review);if(!versions.has(key))versions.set(key,row);
 }
 const pending:T[]=[],exceptions:T[]=[...invalid];
 for(const versions of slots.values()){
  const group=[...versions.values()];
  if(group.length!==1||group[0].review.blocked)exceptions.push(...group);else pending.push(group[0]);
 }
 const order=(a:T,b:T)=>String(a.data??'').localeCompare(String(b.data??''))||String(a.horario??'').localeCompare(String(b.horario??''))||String(a.medicamentoId??'').localeCompare(String(b.medicamentoId??''));
 pending.sort(order);exceptions.sort(order);
 const group=(key:(row:T)=>string)=>{const map=new Map<string,T[]>();for(const row of pending){const id=key(row),items=map.get(id);if(items)items.push(row);else map.set(id,[row]);}return [...map].map(([id,items])=>({id,items}));};
 const days=[...new Set(pending.map(row=>row.data))];
 return {pending,exceptions,days,period:days.length?{from:days[0],to:days[days.length-1]}:null,byDate:group(row=>row.data).reverse(),byMedication:group(row=>row.medicamentoId),error:null};
}
export function careReviewSelection(rows:readonly CarePending[],scope:ReviewScopeR3,keys:readonly string[]):ReviewSelectionR3 {
 const selection:ReviewSelectionR3={scope:{...scope},path:'specific',keys:[...keys]};
 const live=rows.map(row=>({...row.review.scope,key:homeReviewKey(row.review),eligible:!row.review.blocked}));
 if(!validateReviewSelectionR3(selection,scope,live).ok)throw Error('Os registros mudaram. Confira a seleção novamente.');
 return selection;
}
/** Only the host's successful canonical write/read-back may supply these keys. */
export function careReviewProgress(session:CareSession,scope:ReviewScopeR3,live:readonly CarePending[],verifiedKeys:readonly string[]){
 if(!scopeMatches(session.scope,scope))return {total:0,reviewed:0,remaining:0,changed:0};
 const original=new Set(session.keys),verified=new Set(verifiedKeys.filter(key=>original.has(key)));
 const current=new Set(live.filter(row=>scopeMatches(row.review.scope,scope)).map(row=>homeReviewKey(row.review)));
 return {total:original.size,reviewed:verified.size,remaining:[...original].filter(key=>!verified.has(key)&&current.has(key)).length,changed:[...original].filter(key=>!verified.has(key)&&!current.has(key)).length};
}
// Session memory only; never persist a raw clinical signature or interpret dismissal as resolution.
const dismissed=new Map<string,string>();
export function careSuggestionSignature(rows:readonly CarePending[],scope:ReviewScopeR3,today:string){return JSON.stringify([careScopeKey(scope),rows.map(row=>homeReviewKey(row.review)).sort()]);}
const dismissalSlot=(scope:ReviewScopeR3,slot:string)=>slot==='care'?careScopeKey(scope):JSON.stringify([careScopeKey(scope),slot]);
export function isCareSuggestionDismissed(scope:ReviewScopeR3,signature:string,slot='care'){return dismissed.get(dismissalSlot(scope,slot))===signature;}
export function dismissCareSuggestion(scope:ReviewScopeR3,signature:string,slot='care'){dismissed.set(dismissalSlot(scope,slot),signature);if(dismissed.size>24)dismissed.delete(dismissed.keys().next().value!);}
