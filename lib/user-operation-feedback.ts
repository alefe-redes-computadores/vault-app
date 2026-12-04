const uncertainConfirmation = /M02_COMPOUND_(?:REMOTE_UNAVAILABLE|ACK|ACCOUNT)|LEDGER_NON_JSON|Failed to fetch|NetworkError|ETIMEDOUT|FetchError/i;

export function isRemoteConfirmationPending(message: string): boolean {
  return uncertainConfirmation.test(message);
}

/** Stable codes only. Server messages and payloads never enter the support copy. */
export function safeOperationDiagnostic(message: string): string | null {
  return message.match(/^(?:MACRO\d+_[A-Z0-9_]+|M\d{2,}_[A-Z0-9_]+|PGRST\d+|PT\d{3}|[0-9]{5})$/)?.[0] ?? null;
}

export function operationFeedback(error: unknown, fallback: string, formPreserved = false): string {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/Invalid login credentials/i.test(message)) return "E-mail ou senha incorretos. Confira os dados e tente de novo.";
  if (/Email not confirmed/i.test(message)) return "Confirme o e-mail de cadastro antes de entrar.";
  if (/User already registered/i.test(message)) return "Já existe uma conta com este e-mail. Entre ou recupere a senha.";
  const draft = formPreserved ? " O formulário continua preenchido." : "";
  if (message === "M02_R5_DEVICE_REVIEW_REQUIRED")
    return `${fallback}. A gravação foi bloqueada antes de iniciar porque a autorização deste aparelho precisa ser conferida.${draft} Verifique a conexão com a internet e confira a autorização do aparelho antes de tentar novamente.`;
  if (/MACRO02_CUTOVER_NON_JSON|M02_CUTOVER_STORAGE_JSONB_WRITE/.test(message))
    return `${fallback}. O registro não foi concluído neste aparelho.${draft} Tente novamente com o aplicativo atualizado.`;
  if (isRemoteConfirmationPending(message))
    return `${fallback}. A confirmação do servidor está pendente.${draft} Confira o histórico e a sincronização antes de refazer o registro.`;
  if (/PT409|\b409\b|(?:^|_)CAS(?:\b|_)/.test(message))
    return `${fallback}. Os dados mudaram desde a última leitura.${draft} Confira a versão mais recente antes de continuar.`;
  if (/\b(?:401|403|42501)\b|(?:MACRO\d+|M02)_[A-Z0-9_]*(?:SESSION|AUTH)(?:\b|_)|JWT expired/i.test(message))
    return `${fallback}. Confira se sua sessão está ativa e se você tem acesso ao registro.${draft}`;
  if (/(?:MACRO\d+|M\d{2,}|VAULT|PT\d{3})[_:-][A-Z0-9_-]*|\b(?:PGRST\d+|SQLSTATE|RPC|PostgREST|SyntaxError|TypeError)\b|Unexpected token|violates .*constraint|(?:^|\s)(?:https?:\/\/|Bearer\s|eyJ[A-Za-z0-9_-]+\.)/i.test(message))
    return `${fallback}.${draft} Consulte a Central de Diagnóstico se o problema persistir.`;
  return message ? `${fallback} — ${message}` : `${fallback}.${draft}`;
}

export function presentErrorToast(message: string): string {
  return operationFeedback(message, "Não foi possível concluir a operação").replace(
    /^Não foi possível concluir a operação — /, "",
  );
}
