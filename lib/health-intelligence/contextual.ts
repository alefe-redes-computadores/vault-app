import { compareHealthPriority } from "./priority";
import type { HealthInsight, HealthInsightContext } from "@/lib/health-insights";
import { readProducerEvidence, producerEvidenceIdentity } from "./brain-provenance";
import {mealFactRef} from "../vital/nutrition-f2/overlap-pairs";

export type HealthInsightEntityType =
  | "medicamento" | "tratamento" | "consulta" | "exame"
  | "retirada" | "renovacao" | "registro" | "fornecimento" | "documento" | "vital_meal";

const urgency = { alta: 0, media: 1, baixa: 2, nenhuma: 3 } as const;
const confidence = { alta: 0, media: 1, baixa: 2 } as const;

/** Exact repeated presentation, not semantic equivalence across clinical events. */
export function contextualObservationIdentity(item: HealthInsight): string {
  return JSON.stringify([item.id,item.kind,item.categoria,item.entidadeTipo,item.entidadeId,
    [...new Set(item.entidadeIds??[])].sort(),(item.relacoesContextuais??[]).map(x=>JSON.stringify([x.tipo,x.id])).sort(),
    item.titulo,item.mensagem,item.urgencia,item.gravidadeSeguranca,item.confianca,item.amostra,item.periodoDias,
    [...new Set(item.evidencias??[])].sort(),item.link,producerEvidenceIdentity(item.proveniencia)]);
}
function validCivilDate(v:unknown):v is string {
  if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
  const d=new Date(v+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;
}
// VAULT_CONTEXTUAL_BRAIN_V57
export function selectContextualHealthInsights(
  insights: HealthInsight[],
  entityType: HealthInsightEntityType,
  entityId?: string | null,
  limit = 3,
  context?: HealthInsightContext
): HealthInsight[] {
  const id = entityId?.trim();
  if (!id || ((entityType === "documento" || entityType === "vital_meal") && !context)) return [];
  const owned = (row:{id?:string;user_id?:string;person_id?:string}) => row.user_id===context?.userId && row.person_id===context?.personId;
  const sources = context ? {medicamento:context.medicamentos,tratamento:context.tratamentos,consulta:context.consultas,exame:context.exames,retirada:context.retiradas,renovacao:context.renovacoes,registro:context.registrosSaude,documento:context.documentos??[],fornecimento:context.fornecimento?.processos??[],vital_meal:(context.vitalMeals??[]).filter(row=>!row.deleted_at)} : null;
  if(context && (!context.userId || !context.personId || sources![entityType].filter(row=>row.id===id&&owned(row)).length!==1)) return [];
  const matches = (item:HealthInsight,type:HealthInsightEntityType,ref:string):boolean => {
    if(type==="vital_meal"){if(!context?.userId||!context.personId)return false;const rows=(context.vitalMeals??[]).filter(row=>row.id===ref&&owned(row)&&!row.deleted_at);if(rows.length!==1)return false;try{const proof=mealFactRef({user_id:context.userId,person_id:context.personId},rows[0]);return readProducerEvidence(item.proveniencia).some(e=>e.version===2&&e.refs.some(x=>x.id===ref&&x.revision===rows[0].revision&&x.digest===proof.digest));}catch{return false;}}
    return (item.entidadeTipo === type && (item.entidadeId === ref || item.entidadeIds?.includes(ref) === true)) ||
      item.relacoesContextuais?.some(x=>x.tipo===type&&x.id===ref) === true ||
      Boolean(context && readProducerEvidence(item.proveniencia).some(e=>e.refs.some(x=>x.kind===type&&x.id===ref)));};
  // A consultation can show existing observations about an explicitly linked medication.
  // This is a suggestion for discussion, not an inferred specialty or new clinical link.
  const consultation=entityType==="consulta" ? context?.consultas.find(row=>row.id===id&&owned(row)) : null;
  const linked=consultation?.status==="agendada" && validCivilDate(consultation.data) && validCivilDate(context?.hoje) && consultation.data>=context.hoje ? (consultation.medicamento_ids??[]).filter(medId=>context!.medicamentos.filter(row=>row.id===medId&&owned(row)).length===1) : [];
  const unique=new Set<string>();
  return insights
    .filter(item=>matches(item,entityType,id)||linked.some(medId=>matches(item,"medicamento",medId)))
    .filter(item=>{const key=contextualObservationIdentity(item);if(unique.has(key))return false;unique.add(key);return true;})
    .sort(compareHealthPriority)
    .slice(0, Math.max(1, limit));
}
