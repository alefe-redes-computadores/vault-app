import { buildPrescriptionLifecycle, potentiallyRelevantPrescription } from "./prescription-lifecycle";
import { decideMedicationAlerts } from "./medication-alert-policy";
import type { HealthInsightContext } from "@/lib/health-insights";
import { buildCautiousAssociations } from "./cautious-associations";
import { buildCareForecast, type CareForecast } from "./care-forecast";
import { buildCareReadiness, type CareReadinessPortfolio } from "./care-readiness";
import { buildCareDocumentReadiness, type CareDocumentReadinessPortfolio } from "./care-document-readiness";
import { buildPrescriptionPlanningPortfolio } from "./prescription-planning";
import { buildConsultationWindow, type ConsultationWindowSummary } from "./consultation-window";

export type BrainCarePlanLane = "now" | "prepare" | "discuss" | "observe";
export type BrainCarePlanEvidence = "recorded" | "projected" | "association" | "missing_data";
/** Operational phenomenon, distinct from medication identity and urgency. */
export type BrainCarePhenomenon = "withdrawal" | "acquisition" | "stock" | "prescription" | "documents" | "supply" | "schedule" | "consultation" | "association" | "other";
export type BrainCarePlanItem = {
  id: string;
  lane: BrainCarePlanLane;
  evidenceKind: BrainCarePlanEvidence;
  phenomenon: BrainCarePhenomenon;
  /** Explicit event where multiple occurrences of the same phenomenon can coexist. */
  occurrenceKey?: string;
  title: string;
  reason: string;
  evidence: string[];
  href: string;
  medicationId?: string;
  medicationName?: string;
  dueDate?: string | null;
  supplyRoute?: string;
  relatedCount: number;
  relatedSteps: string[];
  priorityScore: number;
  priorityReasons: string[];
  confidence: "high" | "moderate" | "limited";
};
export type BrainCarePlan = {
  ownerKey: string;
  generatedFor: string;
  items: BrainCarePlanItem[];
  focus: BrainCarePlanItem[];
  counts: Record<BrainCarePlanLane, number>;
  nextConsultation: string | null;
  daysSinceConsultation: number | null;
  projectedCost30d: number;
  projectedCostCoverage30d: number;
  note: string;
  decision: BrainCarePlanItem | null;
  consultationWindow: ConsultationWindowSummary;
};

const laneRank: Record<BrainCarePlanLane, number> = { now: 0, prepare: 1, discuss: 2, observe: 3 };
const laneScore: Record<BrainCarePlanLane, number> = { now: 80, prepare: 55, discuss: 35, observe: 20 };
const evidenceScore: Record<BrainCarePlanEvidence, number> = { recorded: 15, projected: 9, association: 5, missing_data: 0 };
const validDay = (value?: string | null) => Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value.slice(0, 10)));

function explain(item: Omit<BrainCarePlanItem, "priorityScore" | "priorityReasons" | "confidence">): BrainCarePlanItem {
  const reasons = [
    item.lane === "now" ? "prazo atual ou vencido" : item.lane === "prepare" ? "próxima etapa previsível" : item.lane === "discuss" ? "assunto para decisão compartilhada" : "dado que melhora a leitura",
    item.evidenceKind === "recorded" ? "baseado em registro" : item.evidenceKind === "projected" ? "baseado em projeção identificada" : item.evidenceKind === "association" ? "associação temporal cautelosa" : "depende de informação ausente",
  ];
  const sample = Math.min(5, item.evidence.filter(Boolean).length);
  const priorityScore = Math.min(100, laneScore[item.lane] + evidenceScore[item.evidenceKind] + sample);
  const confidence = item.evidenceKind === "recorded" && sample >= 2 ? "high" : item.evidenceKind === "missing_data" || sample === 0 ? "limited" : "moderate";
  return { ...item, priorityScore, priorityReasons: reasons, confidence };
}

/**
 * Read-only care plan. It joins operational facts, projections and cautious
 * associations while preserving their authority. It never marks care as
 * completed and never turns missing records into a clinical failure.
 */
export function buildBrainCarePlan(
  context: HealthInsightContext,
  forecast: CareForecast = buildCareForecast(context),
  readiness: CareReadinessPortfolio = buildCareReadiness(context, forecast.generatedFor, forecast),
  documents: CareDocumentReadinessPortfolio = buildCareDocumentReadiness(context),
): BrainCarePlan {
  const readinessByMedication = new Map(readiness.items.map(item => [item.medicationId, item]));
  const items: BrainCarePlanItem[] = forecast.actions.map(action => {
    const route = readinessByMedication.get(action.medicationId)?.route;
    return explain({
    id: `action:${action.id}`,
    lane: action.lane === "now" ? "now" : action.lane === "review_data" ? "observe" : "prepare",
    evidenceKind: action.lane === "review_data" ? "missing_data" : (action.kind === "stock_projection" || action.kind === "planned_acquisition") ? "projected" : "recorded",
    phenomenon: action.kind === "overdue_withdrawal" || action.kind === "upcoming_withdrawal" ? "withdrawal"
      : action.kind === "planned_acquisition" ? "acquisition"
      : action.kind === "review_schedule_data" ? "schedule" : "stock",
    // Withdrawal and acquisition events are independent, even on the same date.
    occurrenceKey: action.kind === "overdue_withdrawal" || action.kind === "upcoming_withdrawal" || action.kind === "planned_acquisition" ? action.id : undefined,
    title: action.title,
    reason: action.reason,
    evidence: action.evidence,
    href: action.href,
    medicationId: action.medicationId,
    medicationName: action.medicationName,
    dueDate: action.date,
    supplyRoute: route?.labels.join(" + ") || "Origem não informada",
    relatedCount: 1,
    relatedSteps: [action.title],
  });
  });

  for (const entry of readiness.items) {
    if (entry.state === "ready") continue;
    const headline = entry.headline.toLocaleLowerCase("pt-BR");
    const phenomenon: BrainCarePhenomenon = /retirada/.test(headline) ? "withdrawal"
      : /aquisi|compra/.test(headline) ? "acquisition"
      : "supply";
    // Do not hide a different phenomenon solely because this medication already has a task.
    // Exact forecast of the same scheduled event, however, is not a second task.
    if (items.some(item => item.medicationId === entry.medicationId && item.phenomenon === phenomenon &&
      item.dueDate === entry.nextDate && item.evidenceKind !== "missing_data")) continue;
    items.push(explain({
      id: `readiness:${entry.medicationId}`,
      lane: entry.state === "overdue" ? "now" : entry.state === "unknown" ? "observe" : "prepare",
      evidenceKind: entry.state === "unknown" ? "missing_data" : "recorded",
      phenomenon,
      title: `${entry.medicationName}: ${entry.headline.toLocaleLowerCase("pt-BR")}`,
      reason: entry.missing.length ? `Ainda falta: ${entry.missing.join(" e ")}.` : "A próxima etapa está registrada, mas ainda não foi concluída.",
      evidence: entry.evidence,
      href: entry.href,
      medicationId: entry.medicationId,
      medicationName: entry.medicationName,
      dueDate: entry.nextDate,
      supplyRoute: entry.route.labels.join(" + ") || "Origem não informada",
      relatedCount: 1,
      relatedSteps: [entry.headline],
    }));
  }

  for (const entry of documents.items) {
    const missing=entry.requirements.filter(requirement=>requirement.status==="missing");
    if(!missing.length)continue;
    items.push(explain({
      id:`documents:${entry.medicationId}`,
      lane:"prepare",
      evidenceKind:"recorded",
      phenomenon:"documents",
      // Mixed history is not proof that today's purchase requires SUS paperwork.
      title:entry.routeLabel.includes("Comprado")
        ? `${entry.medicationName}: conferir vínculo do processo SUS`
        : `${entry.medicationName}: preparar documento SUS`,
      reason:entry.routeLabel.includes("Comprado")
        ? `Há rota pública ativa e histórico de compra particular. Confira qual rota será utilizada e a documentação vinculada ao processo antes de concluir que falta um documento SUS. Registros distintos não se substituem.`
        : `O processo público está registrado e ainda falta vincular: ${missing.map(item=>item.label).join(" e ")}. Receita regulatória e comprovante de compra não substituem esse documento.`,
      evidence:[entry.routeLabel,...missing.flatMap(item=>item.evidence)].slice(0,6),
      href:entry.href,
      medicationId:entry.medicationId,
      medicationName:entry.medicationName,
      supplyRoute:entry.routeLabel,
      relatedCount:missing.length,
      relatedSteps: missing.map(item => item.label),
    }));
  }

  // One Brain: documentary review is an operational concern, never clinical severity.
  const lifecycleByMed=new Map(context.medicamentos.filter(m=>m.id&&m.user_id===context.userId&&m.person_id===context.personId&&m.status!=="descontinuado").map(m=>[m.id!,buildPrescriptionLifecycle({medication:m,renewals:context.renovacoes,documents:context.documentos,withdrawals:context.retiradas,links:context.prescriptionLinks,today:forecast.generatedFor})]));
  for(const medication of context.medicamentos) {
    const rows=lifecycleByMed.get(medication.id??"");
    if(!rows||medication.user_id!==context.userId||medication.person_id!==context.personId)continue;
    if(!decideMedicationAlerts({medication,withdrawals:context.retiradas.filter(row=>row.medicamento_id===medication.id),today:forecast.generatedFor}).showPrescription)continue;
    if(medication.lembrete_receita_modo==="data_personalizada")continue;
    const rx=rows.filter(potentiallyRelevantPrescription).filter(r=>r.expires && r.validity!=="expired" && r.validity!=="unknown" && (Date.parse(r.expires+"T12:00:00Z")-Date.parse(forecast.generatedFor+"T12:00:00Z"))/86400000 <= (medication.lembrete_receita_modo==="15_dias"?15:7)).sort((a,b)=>(a.expires??"").localeCompare(b.expires??""))[0];
    if(!rx||rx.planned.length)continue;
    items.push(explain({id:"prescription-expiry:"+(rx.prescriptionId??rx.documentId),lane:"prepare",evidenceKind:"recorded",phenomenon:"prescription",
      occurrenceKey:rx.prescriptionId??rx.documentId??undefined,title:medication.nome+": conferir validade informada",
      reason:"Prazo documental informado até "+rx.expires!.split("-").reverse().join("/")+". Não confirma possibilidade de dispensação.",
      evidence:["Data informada no documento","Dispensação não confirmada"],href:rx.href,medicationId:medication.id,medicationName:medication.nome,dueDate:rx.expires,relatedCount:1,relatedSteps:["Conferir receita"]}));
  }

  const prescriptionPlans = buildPrescriptionPlanningPortfolio(context);
  for (const entry of prescriptionPlans.items) {
    const existing=lifecycleByMed.get(entry.medicationId)?.find(r=>potentiallyRelevantPrescription(r)&&(r.validity==="current"||r.validity==="near_expiry"));
    items.push(explain({
      id: `prescription-plan:${entry.medicationId}`,
      lane: entry.due ? "now" : "prepare",
      evidenceKind: "projected",
      phenomenon: "prescription",
      occurrenceKey: entry.date,
      title: `${entry.medicationName}: ${existing ? "conferir receita registrada" : entry.due ? "solicitar nova receita" : "receita planejada"}`,
      reason: existing ? `Data de revisão escolhida: ${entry.date}. Confira a receita registrada e a possibilidade de dispensação; o planejamento continua até ação explícita.` : `Data de solicitação escolhida: ${entry.date}. O planejamento não representa receita recebida e será concluído somente quando a nova prescrição for registrada.`,
      evidence: ["Data escolhida pelo usuário", `Solicitação: ${entry.date}`],
      href: existing?.href ?? entry.href,
      medicationId: entry.medicationId,
      medicationName: entry.medicationName,
      dueDate: entry.date,
      relatedCount: 1,
      relatedSteps: [existing ? "Conferir receita registrada" : entry.due ? "Solicitar nova receita" : "Receita planejada"],
    }));
  }

  const associations = context.userId ? buildCautiousAssociations({
    records: context.registrosSaude,
    userId: context.userId,
    personId: context.personId,
    today: forecast.generatedFor,
    days: 30,
  }) : [];
  for (const association of associations.slice(0, 2)) {
    items.push(explain({
      id: `association:${association.id}`,
      lane: "discuss",
      evidenceKind: "association",
      phenomenon: "association",
      occurrenceKey: association.id,
      title: "Padrão para conversar na próxima consulta",
      reason: `${association.message} É uma associação temporal, não prova causa nem efeito de tratamento.`,
      evidence: [`${association.pairedDays} dias comparáveis`, `Coeficiente descritivo ${association.coefficient}`],
      href: "/saude/registros/relatorio",
      relatedCount: 1,
      relatedSteps: ["Conversar na próxima consulta"],
    }));
  }

  const nextConsultation = context.consultas
    .filter(item => item.person_id === context.personId && item.status !== "cancelada" && validDay(item.data) && item.data >= forecast.generatedFor)
    .sort((a, b) => a.data.localeCompare(b.data))[0] ?? null;
  const consultationWindow = buildConsultationWindow(context, forecast.generatedFor);
  if (nextConsultation) {
    items.push(explain({
      id: `consultation:${nextConsultation.id || nextConsultation.data}`,
      lane: "prepare",
      evidenceKind: "recorded",
      phenomenon: "consultation",
      occurrenceKey: nextConsultation.id || nextConsultation.data,
      title: "Preparar a próxima consulta",
      reason: `Consulta registrada para ${nextConsultation.data}. O resumo reúne somente mudanças e eventos explicitamente registrados desde o último atendimento.`,
      evidence: consultationWindow.evidence,
      href: "/saude/registros/relatorio",
      dueDate: nextConsultation.data,
      relatedCount: 1,
      relatedSteps: ["Preparar resumo desde a última consulta"],
    }));
  }

  const ranked = [...items].sort((a, b) => laneRank[a.lane] - laneRank[b.lane] || b.priorityScore - a.priorityScore || (a.dueDate || "9999").localeCompare(b.dueDate || "9999") || a.title.localeCompare(b.title, "pt-BR"));
  // Distinct problems of the same medication retain their own destination and evidence.
  // Only the same phenomenon, occurrence and destination can be collapsed.
  const unique = new Map<string, BrainCarePlanItem>();
  for (const item of ranked) {
    const key = item.medicationId
      ? [context.personId || "active", item.medicationId, item.phenomenon,
          item.occurrenceKey || item.dueDate || "current", item.href].join("::")
      : item.id;
    const primary = unique.get(key);
    if (!primary) unique.set(key, item);
    else unique.set(key, {
      ...primary,
      relatedCount: primary.relatedCount + item.relatedCount,
      evidence: [...new Set([...primary.evidence, ...item.evidence])].slice(0, 6),
      priorityReasons: [...new Set([...primary.priorityReasons, ...item.priorityReasons])],
      relatedSteps: [...new Set([...primary.relatedSteps, ...item.relatedSteps])].slice(0, 6),
    });
  }
  const ordered = [...unique.values()];
  const counts: Record<BrainCarePlanLane, number> = { now: 0, prepare: 0, discuss: 0, observe: 0 };
  ordered.forEach(item => { counts[item.lane] += 1; });
  const month = forecast.windows.find(window => window.days === 30)!;
  return {
    ownerKey: `${context.userId || "local"}:${context.personId || "active"}`,
    generatedFor: forecast.generatedFor,
    items: ordered,
    focus: ordered.slice(0, 4),
    counts,
    nextConsultation: nextConsultation?.data ?? null,
    daysSinceConsultation: consultationWindow.days,
    projectedCost30d: month.plannedKnownCost + month.expectedRefillCost,
    projectedCostCoverage30d: month.expectedRefillCostCoverage,
    note: "Plano orientativo baseado somente no que foi registrado. Projeções e associações aparecem identificadas e não substituem avaliação profissional.",
    decision: ordered[0] ?? null,
    consultationWindow,
  };
}

/** Texto curto e auditável para consulta; mantém plano, origem e incerteza separados. */
export function formatBrainCarePlan(plan: BrainCarePlan, limit = 6): string {
  if (!plan.items.length) return "";
  const laneLabel: Record<BrainCarePlanLane, string> = { now: "Agora", prepare: "Preparar", discuss: "Conversar", observe: "Completar dado" };
  const evidenceLabel: Record<BrainCarePlanEvidence, string> = { recorded: "registro", projected: "projeção", association: "associação", missing_data: "dado ausente" };
  const date = (value?: string | null) => value ? value.split("-").reverse().join("/") : null;
  return [
    "Plano atual organizado pelo Brain:",
    ...plan.items.slice(0, limit).map(item => `• [${laneLabel[item.lane]}] ${item.title}${item.dueDate ? ` · ${date(item.dueDate)}` : ""}${item.supplyRoute ? ` · ${item.supplyRoute}` : ""} (${evidenceLabel[item.evidenceKind]}, confiança ${item.confidence === "high" ? "alta" : item.confidence === "moderate" ? "moderada" : "limitada"})`),
    "Plano orientativo do aplicativo: não confirma diagnóstico, prescrição, aquisição, retirada ou adesão sem o respectivo registro.",
  ].join("\n");
}
