/** Presentation only. Never infer whether a remote write committed from a transport error. */
export function syncAttemptFeedback(cause: unknown): string {
  const message = cause instanceof Error ? cause.message : typeof cause === "string" ? cause : "";
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "Você está sem conexão. A conferência da nuvem ficou pendente.";
  if (/tempo limite|timed?\s*out|timeout|confirmação.*pendente|failed to fetch|networkerror|aborterror/i.test(message)) return "A confirmação da nuvem ainda está pendente. Confira a sincronização antes de repetir qualquer cadastro.";
  return "Não foi possível concluir a conferência da nuvem. Confira os itens pendentes antes de repetir qualquer cadastro.";
}
