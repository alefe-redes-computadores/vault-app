/** CI360 M2 / Metadona P0 — exact owner/cycle/day reconciliation; read-only. */
import type { Retirada, Medicamento } from '@/lib/types';
export type WithdrawalConflictM2={status:'review'; medicationId:string;cycleId:string;date:string;pendingId:string;completedIds:string[]};
const isOpenWithdrawal=(r:Retirada)=>r.status==='agendada'&&!r.realizada_em&&!r.renovacao_realizada_id;
const isCompleted=(r:Retirada)=>r.status==='realizada'||Boolean(r.realizada_em||r.renovacao_realizada_id);
const same=(a:Retirada,b:Retirada)=>Boolean(a.user_id&&a.person_id&&a.medicamento_id&&a.fornecimento_ciclo_id&&b.fornecimento_ciclo_id)&&
  a.user_id===b.user_id&&a.person_id===b.person_id&&a.medicamento_id===b.medicamento_id&&
  a.fornecimento_ciclo_id===b.fornecimento_ciclo_id&&a.data===b.data;
/** A same-day identical-cycle record marked completed is evidence of a conflict, NOT proof of arbitrary other-day closure. */
export function conflictingWithdrawalM2(row:Retirada,rows:readonly Retirada[]):WithdrawalConflictM2|null{
  if(!row.id||!row.fornecimento_ciclo_id||!isOpenWithdrawal(row))return null;
  const completed=rows.filter(other=>other.id!==row.id&&same(row,other)&&isCompleted(other)&&Boolean(other.id));
  return completed.length?{status:'review',medicationId:row.medicamento_id,cycleId:row.fornecimento_ciclo_id,date:row.data,pendingId:row.id,completedIds:completed.map(r=>r.id!)}:null;
}
// Build the completed evidence index once, rather than scanning every historical
// withdrawal for each pending commitment. Preserve exact owner/cycle/day scope.
const cycleKey=(r:Retirada)=>r.user_id&&r.person_id&&r.medicamento_id&&r.fornecimento_ciclo_id
  ?JSON.stringify([r.user_id,r.person_id,r.medicamento_id,r.fornecimento_ciclo_id,r.data]):null;
function completedIndex(rows:readonly Retirada[]){
 const index=new Map<string,string[]>();
 for(const row of rows){const key=cycleKey(row);if(!key||!row.id||!isCompleted(row))continue;const list=index.get(key);if(list)list.push(row.id);else index.set(key,[row.id]);}
 return index;
}
function indexedConflict(row:Retirada,index:Map<string,string[]>):WithdrawalConflictM2|null{
 const key=cycleKey(row);if(!key||!row.id||!row.fornecimento_ciclo_id||!isOpenWithdrawal(row))return null;
 const completedIds=(index.get(key)??[]).filter(id=>id!==row.id);
 return completedIds.length?{status:'review',medicationId:row.medicamento_id,cycleId:row.fornecimento_ciclo_id,date:row.data,pendingId:row.id,completedIds}:null;
}
export function availableWithdrawalsM2(rows:readonly Retirada[]):Retirada[]{
 const index=completedIndex(rows);return rows.filter(row=>isOpenWithdrawal(row)&&!indexedConflict(row,index));
}
export function withdrawalConflictsM2(rows:readonly Retirada[]):WithdrawalConflictM2[]{
 const index=completedIndex(rows);return rows.map(row=>indexedConflict(row,index)).filter((x):x is WithdrawalConflictM2=>Boolean(x));
}
export function withdrawalConflictForMedicationM2(med:Pick<Medicamento,'id'|'user_id'|'person_id'>,rows:readonly Retirada[]):WithdrawalConflictM2|null{
  if(!med.id||!med.user_id||!med.person_id)return null;
  return withdrawalConflictsM2(rows).find(x=>rows.some(r=>r.id===x.pendingId&&r.user_id===med.user_id&&r.person_id===med.person_id&&r.medicamento_id===med.id))||null;
}
export function contextualWithdrawalHrefM2<T extends {href:string;title?:string;reason?:string;medicationId?:string|null}>(action:T|null|undefined,
  med:readonly Pick<Medicamento,'id'|'user_id'|'person_id'>[],rows:readonly Retirada[]):T|null|undefined{
  if(!action||!/\/saude\/retiradas\/(?:detalhes|nova)/i.test(action.href))return action;
  const medication=med.find(m=>m.id&&m.id===action.medicationId);
  const conflict=medication?withdrawalConflictForMedicationM2(medication,rows):null;
  if(!conflict)return action;
  return {...action,href:`/saude/retiradas?review=${encodeURIComponent(conflict.pendingId)}`,
    title:'Conferir vínculo de retirada',reason:'Há retirada concluída e outra agendada para o mesmo ciclo e dia. Conferir antes de agir; nenhum registro foi alterado.'} as T;
}

/** The legacy medication date is a mirror without cycle identity. A terminal
 * public record on the exact owner/medication/day supersedes that date only
 * if no open record exists on the same day. This is a read projection, not
 * a completion, a stock fact or a persistent edit. Missing scope is excluded. */
const mirrorKey=(uid:unknown,pid:unknown,mid:unknown,day:unknown)=>typeof uid==='string'&&uid&&typeof pid==='string'&&pid&&typeof mid==='string'&&mid&&typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)?JSON.stringify([uid,pid,mid,day]):null;
export function indexClosedSUSMirrorDaysM2(rows:readonly Retirada[]):ReadonlySet<string>{
 const closed=new Set<string>(),open=new Set<string>();
 for(const r of rows){
  if(!r.id||r.tipo!=='sus')continue;
  const key=mirrorKey(r.user_id,r.person_id,r.medicamento_id,r.data);if(!key)continue;
  if(isOpenWithdrawal(r))open.add(key);
  else if(isCompleted(r)||r.status==='cancelada'||r.status==='nao_realizada')closed.add(key);
 }
 for(const key of open)closed.delete(key);
 return closed;
}
export function projectSUSMirrorM2<T extends Pick<Medicamento,'id'|'user_id'|'person_id'|'data_retorno_sus'|'tipo_aquisicao'>>(med:T,closed?:ReadonlySet<string>):T{
 const key=mirrorKey(med.user_id,med.person_id,med.id,med.data_retorno_sus);
 return med.tipo_aquisicao==='sus'&&key&&closed?.has(key)?{...med,data_retorno_sus:undefined}:med;
}
