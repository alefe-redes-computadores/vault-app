// Preserve the operation context; never interpolate an untrusted exception into it.
const uncertainConfirmation = /M02_COMPOUND_(?:REMOTE_UNAVAILABLE|ACK|ACCOUNT)|M02_R5_ATOMIC_(?:REMOTE_UNAVAILABLE|ACCOUNT_CHANGED)|M02_METADATA_(?:REMOTE_UNAVAILABLE|ACCOUNT_CHANGED|TRANSPORT_ACK)|LEDGER_NON_JSON|Failed to fetch|NetworkError|ETIMEDOUT|FetchError|AbortError|timed?\s*out/i;
const technicalMessage = /(?:MACRO\d+|M\d{2,}|VAULT|PT\d{3})[_:-][A-Z0-9_-]*|\b(?:PGRST\d+|SQLSTATE|RPC|PostgREST|SyntaxError|TypeError|ReferenceError|AbortError)\b|Unexpected token|violates .*constraint|(?:^|\s)(?:https?:\/\/|Bearer\s|eyJ[A-Za-z0-9_-]+\.)|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|(?:^|\s)<(?:!DOCTYPE|html|head|body)\b|^\s*[\[{]|\n\s*at\s+|\b(?:HTTP\s*[45]\d\d|permission denied|row-level security|foreign key constraint|duplicate key|invalid input syntax)\b/i;

function errorMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object") {
    const value = error as { message?: unknown; code?: unknown };
    const code = typeof value.code === "string" && safeOperationDiagnostic(value.code) ? value.code : "";
    const message = typeof value.message === "string" ? value.message : "";
    return [code, message].filter(Boolean).join(" ");
  }
  return "";
}

export function isRemoteConfirmationPending(message: string): boolean {
  return uncertainConfirmation.test(message);
}

/** Stable codes only. Server messages and payloads never enter the support copy. */
export function safeOperationDiagnostic(message: string): string | null {
  return message.match(/^(?:MACRO\d+_[A-Z0-9_]+|M\d{2,}_[A-Z0-9_]+|PGRST\d+|PT\d{3}|[0-9]{5})$/)?.[0] ?? null;
}

function knownFeedback(message: string, fallback: string, draft: string): string | null {
  if (/Invalid login credentials/i.test(message)) return "E-mail ou senha incorretos. Confira os dados e tente de novo.";
  if (/Email not confirmed/i.test(message)) return "Confirme o e-mail de cadastro antes de entrar.";
  if (/User already registered/i.test(message)) return "Já existe uma conta com este e-mail. Entre ou recupere a senha.";
  if (/MACRO02_CUTOVER_NON_JSON|M02_CUTOVER_STORAGE_JSONB_WRITE/.test(message))
    return fallback + ". O registro não foi concluído neste aparelho." + draft + " Tente novamente com o aplicativo atualizado.";
  if (isRemoteConfirmationPending(message))
    return fallback + ". A confirmação do servidor está pendente." + draft + " Confira o histórico e a sincronização antes de refazer o registro.";
  if (/PT409|\b409\b|(?:^|_)CAS(?:\b|_)/.test(message))
    return fallback + ". Os dados mudaram desde a última leitura." + draft + " Confira a versão mais recente antes de continuar.";
  if (/\b(?:401|403|42501)\b|(?:MACRO\d+|M02)_[A-Z0-9_]*(?:SESSION|AUTH)(?:\b|_)|JWT expired/i.test(message))
    return fallback + ". Confira se sua sessão está ativa e se você tem acesso ao registro." + draft;
  if (technicalMessage.test(message) || safeOperationDiagnostic(message))
    return fallback + "." + draft + " Consulte a Central de Diagnóstico se o problema persistir.";
  return null;
}

export function operationFeedback(error: unknown, fallback: string, formPreserved = false): string {
  const message = errorMessage(error);
  const draft = formPreserved ? " O formulário continua preenchido." : "";
  return knownFeedback(message, fallback, draft) ??
    (fallback + "." + draft + (message ? " Confira os dados e consulte a Central de Diagnóstico se o problema persistir." : ""));
}

/** Legacy callers also send authored human validation copy. Keep that copy;
 * raw exceptions must use operationFeedback at the source. */
export function presentErrorToast(message: string): string {
  return knownFeedback(message, "Não foi possível concluir a operação", "") ?? message;
}
