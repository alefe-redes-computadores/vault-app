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
export function getPrivacySafeBrainNotificationCopy(kind: "care_plan" | "health_insight") {
  return kind === "care_plan"
    ? { title: "Continuidade do cuidado", body: "Confira o próximo passo no Vault." }
    : { title: "VAULT Brain", body: "Uma observação merece sua atenção. Abra o Vault para conferir." };
}


/** Called only after explicit consent and native confirmation of hidden lockscreen visibility. */
export function getProtectedBrainNotificationCopy(insight: HealthInsight): {title: string; body: string} {
  const comparison = insight.id.startsWith("padrao-sos-v1-") ? insight.comparacao : undefined;
  const validCounts = comparison && [comparison.valorAnterior, comparison.valorAtual].every(value=>Number.isSafeInteger(value) && value>=0);
  return {
    title: insight.titulo,
    body: validCounts
      ? `${comparison.valorAnterior} → ${comparison.valorAtual} tomadas registradas em períodos equivalentes. Confira a análise no Vault.`
      : "Confira a observação e as evidências no Vault.",
  };
}
