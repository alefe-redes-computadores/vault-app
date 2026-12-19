/** M103 P3 — authority for sync presentation; never triggers a data mutation. */
import type { VaultSyncPhase } from "./runtime-status";

export type RecoveryPresentationM103 = Readonly<{
  tone: "confirmed" | "working" | "waiting" | "issue";
  title: string;
  detail: string;
}>;

/** An empty queue proves only that no local upload is pending, not cloud parity. */
export function describeRecoveryStatusM103(input: {
  online: boolean;
  phase: VaultSyncPhase;
  pending: number;
  failed: number;
  pullFailures: number;
}): RecoveryPresentationM103 {
  const nonNegative = (value: number) => Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
  const failed = nonNegative(input.failed), pending = nonNegative(input.pending), pullFailures = nonNegative(input.pullFailures);
  if (failed > 0 || pullFailures > 0 || input.phase === "error") {
    return {tone:"issue",title:"Sincronização precisa de revisão",detail: failed ? `${failed} envio(s) chegaram ao limite de tentativas. Os registros locais foram preservados.` : pullFailures ? `${pullFailures} leitura(s) da nuvem não foram concluídas.` : "A última operação terminou com erro. Consulte os detalhes antes de tentar novamente."};
  }
  if (!input.online) {
    return {tone:"waiting",title:"Trabalhando offline",detail:"Os dados já disponíveis neste aparelho podem continuar acessíveis. A nuvem não foi conferida agora."};
  }
  if (input.phase === "pulling" || input.phase === "background" || input.phase === "pushing") {
    return {tone:"working",title:"Conferência em andamento",detail:"O resultado ainda não está confirmado. Não feche o aplicativo durante uma operação importante."};
  }
  if (pending > 0) {
    return {tone:"waiting",title:"Envios aguardando",detail:`${pending} item(ns) permanecem na fila local. A sincronização ainda não foi concluída.`};
  }
  if (input.phase === "synced") {
    return {tone:"confirmed",title:"Sincronização concluída",detail:"A última conferência terminou sem pendências conhecidas. Isso não comprova entrega de notificações Android."};
  }
  return {tone:"waiting",title:"Aguardando conferência",detail:"Nenhum envio pendente não significa que a nuvem foi conferida nesta sessão."};
}

export type SyncAuthorityTone = "confirmed" | "working" | "waiting" | "issue" | "offline";
export type SyncAuthorityState = "synced" | "syncing" | "pending" | "error" | "offline" | "unknown";

export type SyncAuthorityProjection = Readonly<{
  state: SyncAuthorityState;
  tone: SyncAuthorityTone;
  verified: boolean;
  hasIssue: boolean;
  shortLabel: string;
  headline: string;
  detail: string;
  localNote: string;
}>;

/**
 * HR01 — Shared semantic sync authority across SyncStatus, SyncStatusIndicator,
 * GlobalSyncIssueAlert, Mais, Diagnostico, and Recuperacao.
 */
export function describeSyncAuthority(input: {
  online: boolean;
  queueKnown?: boolean;
  phase: VaultSyncPhase;
  pending: number;
  failed: number;
  deferred?: number;
  pullIssue?: string | null;
  runtimeError?: string | null;
  queueUnavailable?: boolean;
  lastSyncedAt?: string | null;
  isProcessing?: boolean;
}): SyncAuthorityProjection {
  const clean = (v?: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.trunc(v)) : 0);
  const pending = clean(input.pending);
  const failed = clean(input.failed);
  const queueKnown = input.queueKnown !== false;
  const isWorking = Boolean(input.isProcessing) || input.phase === "pulling" || input.phase === "background" || input.phase === "pushing";
  const resolvedPullIssue = input.pullIssue ?? null;
  const hasPullIssue = Boolean(resolvedPullIssue);
  const hasRuntimeError = input.phase === "error";
  const hasIssue = Boolean(input.queueUnavailable) || failed > 0 || hasPullIssue || hasRuntimeError;

  const lastSyncTime = input.lastSyncedAt
    ? new Date(input.lastSyncedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    : null;

  if (!input.online) {
    return {
      state: "offline",
      tone: "offline",
      verified: false,
      hasIssue: false,
      shortLabel: "Offline",
      headline: "Sem conexão",
      detail: pending > 0
        ? `${pending} ${pending === 1 ? "registro salvo" : "registros salvos"} localmente aguardando conexão.`
        : "Dados locais disponíveis. A nuvem será conferida ao reconectar.",
      localNote: "Persistência local ativa.",
    };
  }

  if (!queueKnown) {
    return {
      state: "unknown",
      tone: "waiting",
      verified: false,
      hasIssue: false,
      shortLabel: "Consultando...",
      headline: "Consultando fila local",
      detail: "Aguardando conferência dos envios salvos neste aparelho.",
      localNote: "Persistência local em verificação.",
    };
  }

  if (isWorking) {
    return {
      state: "syncing",
      tone: "working",
      verified: false,
      hasIssue: false,
      shortLabel: "Sincronizando...",
      headline: "Sincronizando",
      detail: "Conferência com a nuvem em andamento.",
      localNote: "Registros locais preservados.",
    };
  }

  if (hasIssue) {
    const detail = input.queueUnavailable
      ? "Não foi possível consultar a fila local."
      : failed > 0
        ? `${failed} ${failed === 1 ? "envio requer revisão" : "envios requerem revisão"}.`
        : resolvedPullIssue || input.runtimeError || "A conferência da nuvem ainda não foi concluída.";
    return {
      state: "error",
      tone: "issue",
      verified: false,
      hasIssue: true,
      shortLabel: failed > 0 ? `${failed} com erro` : "Conferir sync",
      headline: "Sincronização precisa de revisão",
      detail,
      localNote: "Registros locais preservados; falha de leitura não apaga dados.",
    };
  }

  if (pending > 0) {
    return {
      state: "pending",
      tone: "waiting",
      verified: false,
      hasIssue: false,
      shortLabel: `${pending} pendente${pending === 1 ? "" : "s"}`,
      headline: "Envios aguardando confirmação",
      detail: `${pending} ${pending === 1 ? "item" : "itens"} na fila local aguardando envio.`,
      localNote: "Salvo no aparelho.",
    };
  }

  if (input.phase === "synced") {
    return {
      state: "synced",
      tone: "confirmed",
      verified: true,
      hasIssue: false,
      shortLabel: lastSyncTime ? `Sync ${lastSyncTime}` : "Sincronizado",
      headline: "Sincronização concluída",
      detail: lastSyncTime ? `Última conferência confirmada às ${lastSyncTime}.` : "Nuvem conferida sem pendências.",
      localNote: "Local e nuvem alinhados na última conferência.",
    };
  }

  return {
    state: "unknown",
    tone: "waiting",
    verified: false,
    hasIssue: false,
    shortLabel: "Pronto",
    headline: "Aguardando conferência",
    detail: "Fila local vazia; conferência com a nuvem ainda não confirmada nesta sessão.",
    localNote: "Persistência local ativa.",
  };
}
