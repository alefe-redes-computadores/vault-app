import type {ConnectRecord} from './types';
export type OverlapRow={id?:string;user_id?:string;person_id?:string;tipo?:string;data?:string;horario?:string|null;inicio_em?:string|null;fim_em?:string|null;source_record_id?:string|null;deleted_at?:string|null};
/** Similarity is only a review signal, never a proof of identity. Daily aggregates are not additive. */
export function connectOverlapIds(scope:{user_id:string;person_id:string},incoming:{tipo:string;data:string;horario:string;inicio_em?:string|null;fim_em?:string|null;source_record_id:string},raw:ConnectRecord,rows:readonly OverlapRow[]):string[]{
 const ids=new Set<string>();
 for(const row of rows){
  if(!row.id||row.deleted_at||row.user_id!==scope.user_id||row.person_id!==scope.person_id||row.tipo!==incoming.tipo||row.source_record_id===incoming.source_record_id)continue;
  const a=Date.parse(incoming.inicio_em??''),b=Date.parse(incoming.fim_em??''),c=Date.parse(row.inicio_em??''),d=Date.parse(row.fim_em??'');
  const interval=[a,b,c,d].every(Number.isFinite)&&a<d&&c<b;
  const sameTime=row.data===incoming.data&&row.horario===incoming.horario;
  const aggregate=(raw.dailyAverage===true||raw.dailyTotal===true)&&row.data===incoming.data;
  if(interval||sameTime||aggregate)ids.add(row.id);
 }
 return [...ids].sort();
}
export function canSeparateConnectOverlap(raw:ConnectRecord){return raw.dailyAverage!==true&&raw.dailyTotal!==true;}
