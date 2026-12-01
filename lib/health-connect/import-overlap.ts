import type {ConnectRecord} from './types';
export type OverlapRow={source?:string|null;nome?:string;id?:string;user_id?:string;person_id?:string;tipo?:string;data?:string;horario?:string|null;inicio_em?:string|null;fim_em?:string|null;source_record_id?:string|null;deleted_at?:string|null};
/** Similarity is only a review signal, never a proof of identity. Daily aggregates are not additive. */
export function connectOverlapIds(scope:{user_id:string;person_id:string},incoming:{tipo:string;data:string;horario:string;inicio_em?:string|null;fim_em?:string|null;source_record_id:string},raw:ConnectRecord,rows:readonly OverlapRow[]):string[]{
 const ids=new Set<string>();
 for(const row of rows){
  if(!row.id||row.deleted_at||row.user_id!==scope.user_id||row.person_id!==scope.person_id||row.tipo!==incoming.tipo||row.source_record_id===incoming.source_record_id)continue;
  const a=Date.parse(incoming.inicio_em??''),b=Date.parse(incoming.fim_em??''),c=Date.parse(row.inicio_em??''),d=Date.parse(row.fim_em??'');
  const interval=[a,b,c,d].every(Number.isFinite)&&a<d&&c<b;
  const sameTime=row.data===incoming.data&&row.horario===incoming.horario;
  const aggregate=(raw.dailyAverage===true||raw.dailyTotal===true)&&row.data===incoming.data;
  const unbounded=!([a,b,c,d].every(Number.isFinite)&&a<b&&c<d)&&row.data===incoming.data&&(raw.type==='caminhada'||raw.type==='sono');
  if(interval||sameTime||aggregate||unbounded)ids.add(row.id);
 }
 return [...ids].sort();
}
export function canSeparateConnectOverlap(raw:ConnectRecord){return raw.dailyAverage!==true&&raw.dailyTotal!==true;}

/** Read-only reverse-order detection. An imported daily aggregate is not additive.
 * Unbounded walks/sleep on the same day cannot prove separate intervals.
 */
export function manualExternalOverlapIds(scope:{user_id:string;person_id:string},manual:OverlapRow,rows:readonly OverlapRow[]):string[]{
 if(manual.source==='health_connect'||!manual.tipo||!manual.data)return [];
 const ids=new Set<string>();
 for(const r of rows){
  if(!r.id||r.id===manual.id||r.deleted_at||r.source!=='health_connect'||r.user_id!==scope.user_id||r.person_id!==scope.person_id||r.tipo!==manual.tipo)continue;
  const a=Date.parse(manual.inicio_em??''),b=Date.parse(manual.fim_em??''),c=Date.parse(r.inicio_em??''),d=Date.parse(r.fim_em??'');
  const bounded=[a,b,c,d].every(Number.isFinite)&&a<b&&c<d;
  const daily=r.tipo==='passos'||r.tipo==='frequencia_cardiaca'&&(r.nome==='Batimentos · média diária'||r.source_record_id?.includes(':daily-'));
  const sameDay=r.data===manual.data;
  const interval=bounded?a<d&&c<b:sameDay&&(r.tipo==='caminhada'||r.tipo==='sono');
  if(interval||daily&&sameDay||sameDay&&!!manual.horario&&r.horario===manual.horario)ids.add(r.id);
 }
 return [...ids].sort();
}
/** Preserve facts; refuse an automatic aggregate for ambiguous walk pairs after pull/restore. */
export function unresolvedWalkDays(rows:readonly OverlapRow[],personId:string,userId:string):Set<string>{
 const scope={user_id:userId,person_id:personId},days=new Set<string>();
 for(const m of rows){if(m.deleted_at||m.user_id!==userId||m.person_id!==personId||m.source==='health_connect'||m.tipo!=='caminhada'||!m.data)continue;
  const matches=manualExternalOverlapIds(scope,m,rows);
  if(matches.length){days.add(m.data);for(const r of rows)if(r.id&&matches.includes(r.id)&&r.data)days.add(r.data);}
 }
 return days;
}
