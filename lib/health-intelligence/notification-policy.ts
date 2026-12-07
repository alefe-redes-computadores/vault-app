import type { HealthInsight } from "@/lib/health-insights";
import { brainDecisionLane, compareBrainSignals } from "@/lib/health-intelligence/brain-next";
import { hasCurrentRegulatorySource } from "@/lib/health-intelligence/regulatory-evidence";
import type { CareForecastAction } from "@/lib/health-intelligence/care-forecast";

/** Agenda e projeções ficam na Central; só retirada vencida pode disputar push operacional. */
export function careForecastActionAllowsBehavioralPush(action: CareForecastAction): boolean {
  return action.kind === "overdue_withdrawal" && action.lane === "now";
}

const normalize = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function isPharmacologicalInteraction(insight: HealthInsight): boolean {
  const text = normalize(`${insight.titulo} ${insight.mensagem}`);
  return /interacao|seroton|combinacao|depressores|opioide/.test(text) && Boolean(insight.entidadeIds && insight.entidadeIds.length > 1);
}

function isEligibleForBehavioralPush(insight: HealthInsight): boolean {
  if (insight.categoria === "agenda") return false;
  if (insight.kind !== "alert" && insight.kind !== "pattern") return false;
  // A multi-medication pharmacological interaction may appear in the Central
  // with explicit limitations, but only reaches the OS as a priority push when
  // at least one reviewed regulatory source remains current.
  if (isPharmacologicalInteraction(insight) && !hasCurrentRegulatorySource(insight.fontesExternas)) return false;
  return brainDecisionLane(insight) === "now" &&
    (insight.gravidadeSeguranca === "critica" || insight.gravidadeSeguranca === "importante");
}

// VAULT_INSIGHT_NOTIFICATION_POLICY_V57
// VAULT_INSIGHT_NOTIFICATION_POLICY_V61_FINAL
export function rankHealthInsightNotificationCandidates(
  insights: HealthInsight[],
  limit = 5
): HealthInsight[] {
  const safeLimit = Math.max(1, Math.floor(limit));

  return [...insights]
    .filter(isEligibleForBehavioralPush)
    .sort(compareBrainSignals)
    .slice(0, safeLimit);
}

/** Compatibilidade com consumidores anteriores à V61. */
export function selectHealthInsightNotificationCandidate(
  insights: HealthInsight[]
): HealthInsight | null {
  return rankHealthInsightNotificationCandidates(insights, 1)[0] ?? null;
}

/**
 * VAULT_INSIGHT_EXACT_ENTRY_V1
 *
 * Uma notificação comportamental representa o próprio Insight. Portanto o
 * primeiro destino é a Central com o card exato aberto. O link contextual do
 * insight continua disponível dentro do sheet em "Abrir contexto".
 */
export function getHealthInsightNotificationRoute(insight: HealthInsight): string {
  const insightId = insight.id?.trim();
  return insightId
    ? `/inteligencia/alertas?insight=${encodeURIComponent(insightId)}`
    : "/inteligencia/alertas";
}

/** CE02: public-safe wording. Accept no clinical data; detail stays in the authenticated destination. */
export function getDiscreetContextualNotificationCopy(kind: "care_plan" | "health_insight"): {title: string; body: string} {
  return {
    title: "Lembrete do Vault",
    body: kind === "care_plan"
      ? "Há uma ação pendente. Toque para conferir."
      : "Há uma informação para revisar. Toque para abrir o contexto.",
  };
}


/** The contextual mode identifies the destination without serializing health records to the OS. */
export function getPrivacySafeBrainNotificationCopy(kind: "care_plan" | "health_insight", category?:string) {
  if(category&&["stock","withdrawal","acquisition","supply","estoque","renovacao"].includes(category))return {title:"Vault · Reposição",body:"Há uma informação de continuidade para conferir."};
  if(category&&["consultation","agenda","documents","prescription"].includes(category))return {title:"Vault · Agenda",body:"Confira a próxima etapa no Vault."};
  if(category&&["schedule","rotina","uso_sos"].includes(category))return {title:"Vault · Rotina",body:"Há uma observação de rotina para revisar."};
  return kind === "care_plan"
    ? { title: "Continuidade do cuidado", body: "Confira o próximo passo no Vault." }
    : { title: "VAULT Brain", body: "Uma observação merece sua atenção. Abra o Vault para conferir." };
}


/** Authenticated inbox text. Never pass this copy to the OS unless its
 * independently validated notification privacy policy permits it. */
export function getBrainInboxCopy(insight:HealthInsight):{title:string;body:string}{
 const bounded=(value:string|undefined,limit:number)=>Array.from((value??"").replace(/\s+/g," ").trim()).slice(0,limit).join("");
 return {title:bounded(insight.titulo,180)||"Análise do Brain",body:bounded(insight.mensagem,900)};
}
/** Called only after explicit consent and native confirmation of hidden lockscreen visibility.
 * Reuse factual producer copy. Only SOS comparisons have the documented unit "tomadas";
 * arbitrary comparisons must not be relabelled as doses, nor interpreted as diagnosis. */
export function getProtectedBrainNotificationCopy(insight: HealthInsight): {title: string; body: string} {
  const comparison = insight.categoria==="uso_sos" ? insight.comparacao : undefined;
  const validCounts = comparison && comparison.janelaAnterior?.trim() && comparison.janelaAtual?.trim() &&
    [comparison.valorAnterior, comparison.valorAtual].every(value=>Number.isSafeInteger(value) && value>=0);
  const bounded=(value:string|undefined,limit:number)=>Array.from((value??"").replace(/\s+/g," ").trim()).slice(0,limit).join("");
  const factual=bounded(insight.mensagem,180);
  return {
    title: bounded(insight.titulo,100)||"VAULT Brain",
    body: validCounts
      ? `${comparison.valorAnterior} → ${comparison.valorAtual} tomadas registradas nos períodos analisados. Confira a análise no Vault.`
      : factual ? factual+" Abra o Vault para conferir a análise." : "Confira a observação e as evidências no Vault.",
  };
}

/** Non-clinical version token. Never put material snapshot or clinical text
 * in the native metadata. A pending alarm belongs to one observed revision. */
export function brainNoticeRevision(row: {episode:number;occurrences:number;last_detected_at:string}): string {
  return JSON.stringify([row.episode,row.occurrences,row.last_detected_at]);
}
export function isCurrentBrainNotice(extra:Record<string,unknown>|undefined,row:{episode:number;occurrences:number;last_detected_at:string}|undefined,route:string|undefined):boolean {
  return Boolean(extra&&row&&route&&extra.brainRevision===brainNoticeRevision(row)&&extra.targetRoute===route);
}
