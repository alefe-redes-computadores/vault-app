import type { HealthInsightContext } from "../health-insights";
import type { BrainV5Alert } from "./brain-v5";
import { readProducerEvidence } from "./brain-provenance";
import {mealFactRef} from "../vital/nutrition-f2/overlap-pairs";
import { classifyDoseRealization } from "../dose-slot-authority";
import { describeHistoricalDose } from "../dose-premium/historical-unit";
import { safeReturnTarget } from "../navigation/return-context";
import { scopedCanonicalExamRows, canonicalExamRoute } from "./canonical-exam-context";
import { brainLinkedDirectoryIds, brainContextualReferences } from "./brain-care-relations";

const DAY_MS = 86_400_000;

function timestamp(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return null;
  if (Number(value.slice(11, 13)) > 23 || Number(value.slice(14, 16)) > 59 || Number(value.slice(17, 19)) > 59) return null;
  const civil = value.slice(0, 10);
  const day = Date.parse(civil + "T00:00:00Z");
  if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== civil) return null;
  const result = Date.parse(value);
  return Number.isFinite(result) ? result : null;
}

/** Material change in the ledger is distinct from clinical event time and source review. */
export function brainAnalysisAgeDays(changedAt: string, asOf: string): number | null {
  const change = timestamp(changedAt);
  const now = timestamp(asOf);
  return change === null || now === null || change > now ? null : (now - change) / DAY_MS;
}

const entityLabels = {
  medicamento: "Medicamento",
  medico: "Profissional de saúde",
  farmacia: "Farmácia",
  tratamento: "Tratamento",
  consulta: "Consulta",
  exame: "Exame",
  exam_order: "Pedido de exames",
  exam_session: "Sessão de exames",
  exam_order_item: "Item do pedido",
  cirurgia: "Cirurgia",
  registro: "Registro de saúde",
  vital_meal: "Refeição Vital",
  retirada: "Retirada",
  documento: "Documento",
  renovacao: "Renovação",
  dose_log: "Registro de dose",
  fornecimento: "Fornecimento",
  fornecimento_ciclo: "Ciclo de fornecimento",
} as const;

type EntityKind = keyof typeof entityLabels;
type ScopedName = { id?: string; user_id?: string; person_id?: string; label?: string | null;description?: string;format?:string;colors?:string[];href?:string;revision?:number;digest?:string;documentType?:string };

export type BrainProvenanceKind = "fato_registrado" | "evidencia_documental" | "observacao_calculada" |
  "inferencia_sustentada" | "hipotese" | "conhecimento_externo" | "evidencia_insuficiente";
export type BrainProvenance = {
  kind: BrainProvenanceKind;
  origin: "ledger" | "scoped_record" | "producer_comparison" | "external_reference" | "producer_declared";
  authority: string;
  label: string;
  limitation: string;
  reference?: { kind: EntityKind; id: string; revision?:number;digest?:string };
  attribute?:string;
  sourceReviewDate?: string | null;
  window?: {from:string;to:string};
};
const validInstant = (value: string | undefined, asOf: string) =>
  typeof value === "string" && brainAnalysisAgeDays(value, asOf) !== null ? value : null;
function validCivilDate(value: string, asOf: string): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && validInstant(value + "T00:00:00Z", asOf) ? value : null;
}
/** Only preserve a destination already declared by the producer; never construct one from labels. */
export function brainContextDestination(value: string | undefined): string | null {
  return safeReturnTarget(value, "") || null;
}
export type BrainEvidenceContext = {
  provenance: BrainProvenance[];
  temporal: { firstDetectionAt: string | null; materialChangeAt: string | null; lastEvaluationAt: string | null; eventAt: null; recordCreatedAt: null };
  lifecycle: { ledgerState: BrainV5Alert["state"]; unseen: boolean; recurringEpisode: boolean; deferred: boolean; clinicalResolution: "not_established"; closureReason: "not_reported" | "user_marked" | "dose_episode_not_reported" | "unknown" | null };
  unresolvedReferences: number;
  action: { destination: string; reason: string; authority: string; limitation: string } | null;
  analysisAgeDays: number | null;
  windowDays: number | null;
  limitations: "has_material" | "insufficient";
  occurrences: Array<{ id:string; medicationId:string; label:string; date:string; at:string; detail:string; state:"taken"|"ignored" }>;
  relations: Array<{ kind: EntityKind; id: string; label: string; kindLabel: string;description?: string;format?:string;colors?:string[];contextual?:true;href?:string;revision?:number;digest?:string;documentType?:string }>;
};

export function projectBrainEvidenceContext(
  alert: BrainV5Alert,
  scope: { userId?: string; personId?: string | null },
  context: HealthInsightContext | null | undefined,
  asOf: string,
  evaluatedAt?: string,
): BrainEvidenceContext | null {
  const { userId, personId } = scope;
  if (!userId || !personId || alert.person_id !== personId ||
      context?.userId !== userId || context.personId !== personId) return null;

  const { snapshot } = alert;
  let directoryIds:ReturnType<typeof brainLinkedDirectoryIds> | undefined;
  const getDirectoryIds=()=>directoryIds??=brainLinkedDirectoryIds([context.medicamentos,context.tratamentos,context.consultas,context.exames,context.cirurgias,context.renovacoes,context.retiradas],userId,personId);
  const canonicalRows=scopedCanonicalExamRows(context);
  const sources: Record<EntityKind, () => ScopedName[]> = {
    medicamento: () => context.medicamentos.map(row => ({ ...row, label: row.nome, description: [row.formato, row.dosagem].filter(Boolean).join(" · "),format:row.formato,colors:row.cores })),
    medico: () => (context.medicos??[]).map(row=>({...row,label:row.nome,description:row.especialidade})),
    farmacia: () => (context.farmacias??[]).map(row=>({...row,label:row.nome})),
    tratamento: () => context.tratamentos.map(row => ({ ...row, label: row.nome })),
    consulta: () => context.consultas.map(row => ({ ...row, label: row.especialidade })),
    exame: () => context.exames.map(row => ({ ...row, label: row.nome })),
    exam_order: () => canonicalRows.map(row=>({...row.order,label:row.order.title,href:canonicalExamRoute(row.order.id)})),
    exam_session: () => canonicalRows.flatMap(row=>row.sessions.map(({session})=>({...session,label:row.order.title,description:session.laboratory_name??undefined,href:canonicalExamRoute(row.order.id,session.id)}))),
    exam_order_item: () => canonicalRows.flatMap(row=>row.items.map(item=>({...item,label:item.name,href:canonicalExamRoute(row.order.id)}))),
    cirurgia: () => context.cirurgias.map(row => ({ ...row, label: row.procedimento })),
    registro: () => context.registrosSaude.map(row => ({ ...row, label: row.nome })),
    vital_meal: () => (context.vitalMeals??[]).flatMap(row=>{if(row.deleted_at||row.user_id!==userId||row.person_id!==personId)return [];try{return [{...row,label:"Refeição registrada",...mealFactRef({user_id:userId,person_id:personId},row)}];}catch{return [];}}),
    retirada: () => context.retiradas.map(row => ({ ...row, label: row.medicamento_nome })),
    documento: () => (context.documentos ?? []).map(row => ({ ...row, label: row.title, documentType: row.type })),
    renovacao: () => (context.renovacoes ?? []).map(row => ({ ...row, label: row.medicamento_nome })),
    dose_log: () => (context.doseLogs ?? []).map(row=>({...row,label:"Registro de dose"})),
    fornecimento: () => (context.fornecimento?.processos ?? []).map(row=>({...row,label:row.titulo})),
    fornecimento_ciclo: () => (context.fornecimento?.ciclos ?? []).map(row=>({...row,label:"Ciclo de fornecimento"})),
  };
  const declared = readProducerEvidence(snapshot.proveniencia);
  const kind = snapshot.entidade_tipo;
  const refs:Array<{tipo?:string;id?:string;revision?:number;digest?:string}> = [
    ...[snapshot.entidade_id, ...(snapshot.entidade_ids ?? [])].map(id => ({ tipo: kind, id })),
    ...(snapshot.relacoes_contextuais ?? []),
    ...declared.flatMap(item=>item.refs.map(ref=>({tipo:ref.kind,id:ref.id,...("revision" in ref?{revision:ref.revision,digest:ref.digest}:{})}))),
  ];
  const indexes = new Map<EntityKind, Map<string, ScopedName | null>>();
  const relations: BrainEvidenceContext["relations"] = [];
  const seen = new Set<string>();
  let unresolvedReferences = 0;
  function resolveReference(ref:typeof refs[number],contextual=false) {
    if (!ref?.tipo || typeof ref.id !== "string" || !ref.id.trim()) return;
    if (!Object.prototype.hasOwnProperty.call(sources, ref.tipo)) { if(!contextual)unresolvedReferences++; return; }
    const type = ref.tipo as EntityKind;
    if(type==="vital_meal"&&(!ref.revision||!ref.digest)){if(!contextual)unresolvedReferences++;return;}
    const key = JSON.stringify([type, ref.id,...(type==="vital_meal"?[ref.revision,ref.digest]:[])]);
    if (seen.has(key)) return;
    seen.add(key);

    let index = indexes.get(type);
    if (!index) {
      index = new Map();
      for (const row of sources[type]()) {
        if (!row.id || row.user_id !== userId) continue;
        if(type==="medico"||type==="farmacia"){if(!getDirectoryIds()[type].has(row.id))continue;}
        else if(row.person_id!==personId)continue;
        index.set(row.id, index.has(row.id) ? null : row);
      }
      indexes.set(type, index);
    }
    const row = index.get(ref.id);
    if (row&&(type!=="vital_meal"||row.revision===ref.revision&&row.digest===ref.digest)) relations.push({ kind: type, id: ref.id, kindLabel: entityLabels[type], label: row.label?.trim() || entityLabels[type],...(row.description ? {description:row.description}:{}),...(row.href?{href:row.href}:{}),...(type==='documento'&&row.documentType?{documentType:row.documentType}:{}),...(type==="medicamento"?{format:row.format,colors:row.colors}:{}),...(contextual?{contextual:true as const}:{}),...(type==="vital_meal"?{revision:ref.revision,digest:ref.digest}:{}) });
    else if(!contextual)unresolvedReferences++;
  }
  for(const ref of refs)resolveReference(ref);
  // Contextual links are navigation, not additional evidence of the observation.
  for(const ref of brainContextualReferences(context,relations,userId,personId))resolveReference(ref,true);
  const orderIds=new Set(relations.filter(r=>r.kind==="exam_order").map(r=>r.id));
  for(const link of context.canonicalExams?.consultationLinks??[])if(link.user_id===userId&&link.person_id===personId&&!link.deleted_at&&orderIds.has(link.order_id))resolveReference({tipo:"consulta",id:link.consultation_id},true);

  const doseRefs = new Set(relations.filter(relation=>relation.kind==="dose_log").map(relation=>relation.id));
  const occurrences: BrainEvidenceContext["occurrences"] = [];
  if (doseRefs.size) {
    const medsById = new Map<string, string | null>();
    for (const row of context.medicamentos) {
      if (!row.id || row.user_id!==userId || row.person_id!==personId) continue;
      medsById.set(row.id, medsById.has(row.id) ? null : row.nome);
    }
    for (const row of context.doseLogs ?? []) {
      if (!row.id || !doseRefs.has(row.id) || row.user_id!==userId || row.person_id!==personId) continue;
      const medicationName = medsById.get(row.medicamento_id);
      const realization = classifyDoseRealization(row);
      const date = validCivilDate(row.data, asOf);
      if (!medicationName || !date || !realization.confirmedAt ||
          Date.parse(realization.confirmedAt) > Date.parse(asOf) ||
          (realization.state!=="taken" && realization.state!=="ignored")) continue;
      occurrences.push({id:row.id,medicationId:row.medicamento_id,label:medicationName,date,
        at:realization.confirmedAt,state:realization.state,detail:realization.state==="taken" ? describeHistoricalDose(row) : "Ignorada explicitamente"});
    }
    occurrences.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)||a.id.localeCompare(b.id));
  }
  const hasEvidence = snapshot.evidencias.some(item => item.trim()) ||
    snapshot.fontes_internas.some(item => item.trim()) || snapshot.fontes_externas.length > 0;
  const provenance: BrainProvenance[] = [];
  for(const item of declared) {
    const from=item.window && validCivilDate(item.window.from,asOf), to=item.window && validCivilDate(item.window.to,asOf);
    provenance.push({kind:item.kind,origin:"producer_declared",authority:item.producer,label:item.label,limitation:item.limitation,...(item.version===2?{attribute:item.attribute}:{}),...(from&&to&&from<=to?{window:{from,to}}:{})});
  }
  // Text in legacy snapshots has no verified epistemic type.
  if (!declared.length && (snapshot.evidencias.some(item => item.trim()) || snapshot.fontes_internas.some(item => item.trim()))) provenance.push({
    kind: "evidencia_insuficiente", origin: "ledger", authority: "Brain V5 — produtor não identificado no snapshot",
    label: "Evidência textual da análise", limitation: "Tipo da evidência não registrado; texto não confirma fato clínico." });
  for (const relation of relations.filter(row=>!row.contextual)) provenance.push({
    kind: relation.kind === "documento" ? "evidencia_documental" : "fato_registrado",
    origin: "scoped_record", authority: relation.kindLabel + " — cadastro da pessoa", label: relation.label,
    reference: { kind: relation.kind, id: relation.id,...(relation.kind==="vital_meal"?{revision:relation.revision,digest:relation.digest}:{}) },
    limitation: relation.kind === "documento" ? "Documento vinculado por ID; conteúdo e validade não comprovados." : "Confirma apenas a existência do registro vinculado, não a conclusão do insight.",
  });
  const comparison = snapshot.comparacao;
  if (comparison && comparison.janelaAtual?.trim() && comparison.janelaAnterior?.trim() &&
      Number.isFinite(comparison.valorAtual) && Number.isFinite(comparison.valorAnterior)) provenance.push({
    kind: "observacao_calculada", origin: "producer_comparison", authority: "Comparação declarada pelo produtor do Brain",
    label: "Comparação entre janelas", limitation: "Valores informados pela regra; não estabelecem causalidade nem diagnóstico.",
  });
  for (const source of snapshot.fontes_externas) {
    if (!source?.titulo?.trim() || !source.autoridade?.trim()) continue;
    provenance.push({ kind: "conhecimento_externo", origin: "external_reference", authority: source.autoridade,
      label: source.titulo, sourceReviewDate: validCivilDate(source.revisadoEm, asOf),
      limitation: "Referência declarada pelo produtor; aplicabilidade individual e vigência não comprovadas por este vínculo." });
  }
  if (!provenance.length || snapshot.kind === "data_quality") provenance.push({
    kind: "evidencia_insuficiente", origin: "ledger", authority: "Brain V5",
    label: "Limite da análise", limitation: "Não há evidência tipada suficiente para confirmar a observação." });
  const destination = brainContextDestination(snapshot.link);
  const snooze = typeof alert.snoozed_until === "string" ? timestamp(alert.snoozed_until) : null;
  const now = timestamp(asOf);
  return {
    provenance, unresolvedReferences, occurrences,
    temporal: { firstDetectionAt: validInstant(alert.first_detected_at, asOf), materialChangeAt: validInstant(alert.last_detected_at, asOf),
      lastEvaluationAt: validInstant(evaluatedAt, asOf), eventAt: null, recordCreatedAt: null },
    lifecycle: { ledgerState: alert.state, unseen: !alert.last_seen_at,
      recurringEpisode: Number.isInteger(alert.episode) && alert.episode > 1,
      deferred: snooze !== null && now !== null && snooze > now, clinicalResolution: "not_established",
      closureReason: alert.state === "resolved" ? (alert.closure_reason ?? "unknown") : null },
    action: destination ? { destination, reason: snapshot.acao_segura || "Consultar o contexto indicado pelo produtor.",
      authority: declared[0]?.producer ?? "Brain V5", limitation: snapshot.limitacao_seguranca || "Navegação informativa; não autoriza decisão clínica." } : null,
    analysisAgeDays: brainAnalysisAgeDays(alert.last_detected_at, asOf),
    windowDays: typeof snapshot.periodo_dias === "number" && Number.isInteger(snapshot.periodo_dias) &&
      snapshot.periodo_dias > 0 ? snapshot.periodo_dias : null,
    limitations: hasEvidence && snapshot.kind !== "data_quality" ? "has_material" : "insufficient",
    relations,
  };
}
