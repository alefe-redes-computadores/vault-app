import { compareHealthPriority } from "./priority";
import type { HealthInsight, HealthInsightContext } from "@/lib/health-insights";
import { readProducerEvidence } from "./brain-provenance";

export type HealthInsightEntityType =
  | "medicamento" | "tratamento" | "consulta" | "exame"
  | "retirada" | "renovacao" | "registro" | "fornecimento";

const urgency = { alta: 0, media: 1, baixa: 2, nenhuma: 3 } as const;
const confidence = { alta: 0, media: 1, baixa: 2 } as const;

// VAULT_CONTEXTUAL_BRAIN_V57
export function selectContextualHealthInsights(
  insights: HealthInsight[],
  entityType: HealthInsightEntityType,
  entityId?: string | null,
  limit = 3,
  context?: HealthInsightContext
): HealthInsight[] {
  const id = entityId?.trim();
  if (!id) return [];
  const owned = (row:{id?:string;user_id?:string;person_id?:string}) => row.user_id===context?.userId && row.person_id===context?.personId;
  const sources = context ? {medicamento:context.medicamentos,tratamento:context.tratamentos,consulta:context.consultas,exame:context.exames,retirada:context.retiradas,renovacao:context.renovacoes,registro:context.registrosSaude,fornecimento:context.fornecimento?.processos??[]} : null;
  if(context && (!context.userId || !context.personId || sources![entityType].filter(row=>row.id===id&&owned(row)).length!==1)) return [];
  const matches = (item:HealthInsight,type:HealthInsightEntityType,ref:string) =>
      (item.entidadeTipo === type && (item.entidadeId === ref || item.entidadeIds?.includes(ref) === true)) ||
      item.relacoesContextuais?.some(x=>x.tipo===type&&x.id===ref) === true ||
      Boolean(context && readProducerEvidence(item.proveniencia).some(e=>e.refs.some(x=>x.kind===type&&x.id===ref)));
  // A consultation can show existing observations about an explicitly linked medication.
  // This is a suggestion for discussion, not an inferred specialty or new clinical link.
  const consultation=entityType==="consulta" ? context?.consultas.find(row=>row.id===id&&owned(row)) : null;
  const linked=consultation?.status==="agendada" ? (consultation.medicamento_ids??[]).filter(medId=>context!.medicamentos.filter(row=>row.id===medId&&owned(row)).length===1) : [];
  const unique=new Set<string>();
  return insights
    .filter(item=>matches(item,entityType,id)||linked.some(medId=>matches(item,"medicamento",medId)))
    .filter(item=>{if(unique.has(item.id))return false;unique.add(item.id);return true;})
    .sort(compareHealthPriority)
    .slice(0, Math.max(1, limit));
}
