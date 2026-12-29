import type { HealthInsightContext } from "../health-insights";

type Owned = {id?:string;user_id?:string;person_id?:string};
type DirectoryLink = Owned & {medico_id?:string|null;medico_ids?:string[];farmacia_id?:string|null};
type DirectRef = {kind:string;id:string};
export type BrainContextLink = {tipo:"medico"|"farmacia"|"tratamento"|"consulta"|"exame"|"documento";id:string};

/** An ambiguous typed identity is never used to derive a second relationship. */
function uniqueOwned<T extends Owned>(rows:readonly T[],userId:string,personId:string,wanted?:ReadonlySet<string>):Array<T & {id:string}> {
  if(wanted?.size===0)return [];
  const map=new Map<string,(T & {id:string})|null>();
  for(const row of rows) {
    if(!row.id||(wanted&&!wanted.has(row.id))||row.user_id!==userId||row.person_id!==personId)continue;
    map.set(row.id,map.has(row.id)?null:{...row,id:row.id});
  }
  return [...map.values()].filter((row):row is T & {id:string}=>row!==null);
}
const ids=(items:readonly (string|null|undefined)[])=>new Set(items.filter((id):id is string=>typeof id==="string"&&!!id.trim()));
/** Account directories are not patient records. Their identity is available
 * only through an explicit link on a uniquely owned clinical record. */
export function brainLinkedDirectoryIds(groups:ReadonlyArray<readonly DirectoryLink[]>,userId:string,personId:string) {
  const rows=groups.flatMap(group=>uniqueOwned(group,userId,personId));
  return {medico:ids(rows.flatMap(row=>[row.medico_id,...(row.medico_ids??[])])),farmacia:ids(rows.map(row=>row.farmacia_id))};
}
export function brainContextualReferences(context:HealthInsightContext,direct:readonly DirectRef[],userId:string,personId:string):BrainContextLink[] {
  if(context.userId!==userId||context.personId!==personId)return [];
  const directIds=(kind:string)=>new Set(direct.filter(ref=>ref.kind===kind).map(ref=>ref.id));
  const medIds=directIds("medicamento");
  const relatedMeds=uniqueOwned(context.medicamentos,userId,personId,medIds);
  const txIds=directIds("tratamento");
  const allTreatments=uniqueOwned(context.tratamentos,userId,personId,medIds.size?undefined:txIds);
  const knownTxIds=new Set(allTreatments.map(row=>row.id));
  for(const row of relatedMeds)for(const id of row.tratamento_ids??[])if(knownTxIds.has(id))txIds.add(id);
  for(const row of allTreatments)if((row.medicamento_ids??[]).some(id=>medIds.has(id)))txIds.add(row.id);
  const consultIds=directIds("consulta"),examIds=directIds("exame");
  const consultations=uniqueOwned(context.consultas,userId,personId,medIds.size||txIds.size?undefined:consultIds).filter(row=>consultIds.has(row.id)||(row.medicamento_ids??[]).some(id=>medIds.has(id))||(row.tratamento_ids??[]).some(id=>txIds.has(id)));
  const exams=uniqueOwned(context.exames,userId,personId,txIds.size?undefined:examIds).filter(row=>examIds.has(row.id)||(row.tratamento_ids??[]).some(id=>txIds.has(id)));
  const treatments=allTreatments.filter(row=>txIds.has(row.id));
  const renovacaoIds=directIds("renovacao");
  const retiradaIds=directIds("retirada");
  const cirurgiaIds=directIds("cirurgia");
  const renewals=uniqueOwned(context.renovacoes??[],userId,personId,renovacaoIds);
  const withdrawals=uniqueOwned(context.retiradas??[],userId,personId,retiradaIds);
  const surgeries=uniqueOwned(context.cirurgias,userId,personId,cirurgiaIds);
  const directories=brainLinkedDirectoryIds([relatedMeds,treatments,consultations,exams,renewals,withdrawals,surgeries],userId,personId);
  const out:BrainContextLink[]=[];
  const add=(tipo:BrainContextLink["tipo"],values:Iterable<string>)=>{for(const id of values)out.push({tipo,id});};
  add("medico",directories.medico);
  add("consulta",consultations.map(row=>row.id));
  add("tratamento",treatments.map(row=>row.id));
  add("farmacia",directories.farmacia);
  add("documento",ids([...relatedMeds,...consultations,...exams,...renewals,...surgeries].map(row=>row.document_id)));
  add("exame",exams.map(row=>row.id));
  return out;
}
