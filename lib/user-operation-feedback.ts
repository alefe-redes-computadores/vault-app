import type { StockEvidence } from "@/lib/dose-premium/stock-evidence";

// Preserve the operation context; never interpolate an untrusted exception into it.
const uncertainConfirmation = /M02_COMPOUND_(?:REMOTE_UNAVAILABLE|ACK|ACCOUNT)|M02_R5_ATOMIC_(?:REMOTE_UNAVAILABLE|ACCOUNT_CHANGED)|M02_METADATA_(?:REMOTE_UNAVAILABLE|ACCOUNT_CHANGED|SESSION_CHANGED|TRANSPORT_ACK)|M02_R5_ATOMIC_ACK|M02_COMPOUND_SESSION|LEDGER_NON_JSON|Failed to fetch|NetworkError|ETIMEDOUT|FetchError|AbortError|timed?\s*out/i;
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
  if (/User already registered|user_already_exists|email_exists/i.test(message)) return "Não foi possível concluir a solicitação. Confira seu e-mail ou tente entrar.";
  if (/^M02_R5_DEVICE_(?:REVIEW_REQUIRED|QUEUE_CONFLICT|LOCAL_REVIEW_REQUIRED|NO_DOWNGRADE)$/.test(message))
    return `${fallback}. A gravação foi bloqueada antes de iniciar porque a autorização deste aparelho precisa ser conferida.${draft} Verifique a conexão com a internet e confira a autorização do aparelho antes de tentar novamente.`;
  if (/^M02_R5_(?:DEVICE_(?:CHANGED|SESSION_CHANGED|EPOCH_CHANGED|REMOTE_CHANGED|LOCAL_CHANGED|ONLINE_REQUIRED)|ENROLLMENT_UNAVAILABLE|ACCOUNT_CHANGED)$/.test(message))
    return fallback + ". A conferência foi interrompida; a autorização ainda não foi confirmada." + draft + " Confira o histórico e a autorização antes de repetir.";
  if (/MACRO02_CUTOVER_NON_JSON|M02_CUTOVER_STORAGE_JSONB_WRITE/.test(message))
    return fallback + ". O registro não foi concluído neste aparelho." + draft + " Tente novamente com o aplicativo atualizado.";
  if (message === "M02_RESIDUAL_LOCAL_ONLY_MUTATION" || message === "M02_RESIDUAL_QUEUE_LOCAL_IDENTITY")
    return fallback + ". O cadastro e a identificação visual não puderam ser gravados juntos." + draft + " Confira a Central de Diagnóstico antes de repetir.";
  if (message === "M02_METADATA_INITIAL_STOCK")
    return fallback + ". Confira a quantidade e a unidade do estoque inicial." + draft;
  if (message === "M02_METADATA_MED_CREATE")
    return fallback + ". Confira o nome, a apresentação e a dosagem informada." + draft;
  if (message === "Aguarde e confira a referência selecionada antes de salvar." || message === "A referência contém dados incompatíveis com a gravação clínica. Confira antes de salvar.")
    return "Confira a referência farmacêutica selecionada antes de salvar." + draft;
  if (/^M02_RESIDUAL_/.test(message))
    return fallback + ". O aparelho rejeitou a gravação local por uma inconsistência. Nenhuma nova tentativa deve ser feita sem conferir o diagnóstico." + draft;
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

// Explicit authored validation copy, not an acceptance of arbitrary exception strings.
const clinicalValidationCopy = new Set<string>([
  "Os documentos existentes mudaram durante a revisão. Confira novamente antes de salvar.",
  "Aguarde a confirmação dos vínculos pendentes antes de excluir este documento.",
  "Aguarde a confirmação do envio antes de excluir este documento.",
  "Consulta alterada. Confira novamente antes de excluir.",
  "Consulta não encontrada para a pessoa ativa.",
  "Conta da consulta não corresponde à sessão ativa.",
  "Retirada não encontrada para a pessoa ativa.",
  "Esta retirada já tem recebimento registrado; confira a aquisição vinculada.",
  "A retirada foi atualizada. Reabra para revisar o reagendamento.",
  "O cadastro mudou durante a revisão. Reabra a retirada.",
  "Retirada alterada. Revise novamente.",
  "Medicamento incompatível com a retirada.",
  "Aquisição sem confirmação local. Confira o histórico antes de registrar novamente.",
  "A aparência mudou desde a abertura. Confira novamente antes de salvar.",
  "Confira o formato e as cores da aparência.",
  "Confira o nome da etiqueta visual.",
  "A aparência não foi confirmada. Confira o cadastro antes de repetir.",
  "Confira o cadastro anterior antes de iniciar outro.",
  "Confira a recuperação do cadastro anterior antes de continuar.",
  "Não foi possível preparar a recuperação do cadastro neste aparelho.",
  "Resultado do cadastro não confirmado. Confira o registro anterior antes de repetir.",
  "Confirme que o saldo atual foi conferido e já inclui esta aquisição inicial.",
  "Para vincular a aquisição inicial, informe o saldo atual contado, sem estimativa retroativa. Ou registre a aquisição separadamente.",
  "Medicamento salvo neste aparelho; etapa adicional não confirmada. Abra o cadastro existente para conferir e concluir.",
  "Cadastro salvo neste aparelho. Aguarde a confirmação antes de concluir a etapa seguinte.",
  "Saldo alterado após cadastro. Confira a contagem antes de registrar a aquisição.",
  "Saldo mudou durante uma intenção pendente. Revise antes de continuar.",
  "O estoque mudou. Confira novamente a contagem antes de confirmar.",
  "Intenção clínica anterior aguarda confirmação.",
  "Alteração anterior de estoque aguarda sincronização.",
  "Há uma alteração antiga de dose ou estoque aguardando sincronização. Preserve a fila antes de alterar novamente.",
  "Esta dose já foi tomada. Atualize as pendências antes de confirmar o motivo.",
  "Esta dose já foi revisada. Atualize as pendências antes de alterar o motivo.",
  "Esta dose já foi revisada.",
  "Confira a unidade administrada.",
  "Confira a unidade.",
  "Confirme uma unidade válida.",
  "Informe a quantidade efetivamente administrada.",
  "Quantidade inválida.",
  "Unidade histórica inconsistente.",
  "Unidade histórica inconsistente. Revise no histórico.",
  "Sem unidade confirmada, registre somente o histórico individual.",
  "Movimentação não comprovada. Regularize o estoque ou confirme explicitamente o registro sem débito.",
  "A movimentação desta tomada não está comprovada. Revise individualmente; nenhum débito foi criado.",
  "O estoque ou a fila mudou durante a conferência. Abra novamente a revisão.",
  "Estoque registrado insuficiente. Confira a dose individualmente.",
  "Confira o histórico antes de repetir a tomada.",
  "Registro local requer conferência antes de nova tentativa.",
  "A não tomada não foi confirmada. Confira o histórico.",
  "A pendência mudou. Atualize a revisão.",
  "A pendência mudou. Abra a revisão atual.",
  "A pendência mudou. Volte à lista e abra a revisão atual.",
  "A ocorrência mudou. Atualize a revisão.",
  "Ocorrência mudou. Confira individualmente.",
  "As pendências mudaram. Confira a seleção.",
  "O contexto mudou. Abra novamente a revisão.",
  "Revise individualmente as ocorrências que mudaram.",
  "Pessoa ou dose mudou. Abra uma nova revisão.",
  "O saldo mudou ou não está comprovado. Revise individualmente.",
  "O estoque já possui uma contagem confirmada neste aparelho.",
  "A contagem anterior aguarda confirmação da sincronização.",
  "Confira a unidade do estoque no cadastro.",
  "Apresentação mudou. Reabra a revisão.",
  "Data ou horário inválido.",
  "Informe o instante real da tomada histórica.",
  "Informe o instante real da tomada.",
  "Registro mudou. Confira o histórico.",
  "Dados da dose mudaram durante a leitura. Atualize as pendências."
]);

export function operationFeedback(error: unknown, fallback: string, formPreserved = false): string {
  const message = errorMessage(error);
  const draft = formPreserved ? " O formulário continua preenchido." : "";
  if (error instanceof Error && clinicalValidationCopy.has(message)) return message + draft;
  if (message === "Nome obrigatório") return fallback + " — Nome obrigatório" + draft;
  // Collective validation uses a scoped medication name in its exception. Do not echo the prefix.
  if (error instanceof Error && message.endsWith(": o saldo não cobre todas as doses selecionadas.")) return "O saldo não cobre todas as doses selecionadas. Confira as quantidades." + draft;
  if (error instanceof Error && message.endsWith(": estoque ou unidade mudou. Confira individualmente.")) return "O estoque ou a unidade mudou. Confira individualmente." + draft;
  const known = knownFeedback(message, fallback, draft);
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    const connection = " Você está sem conexão. Reconecte-se e confira o histórico e a sincronização antes de repetir a operação.";
    if (known && !known.includes("Consulte a Central de Diagnóstico")) return known + (known.includes("conexão") ? "" : connection);
    return fallback + "." + draft + connection;
  }
  return known ??
    (fallback + "." + draft + (message ? " Confira os dados e consulte a Central de Diagnóstico se o problema persistir." : ""));
}

/** Legacy callers also send authored human validation copy. Keep that copy;
 * raw exceptions must use operationFeedback at the source. */
export function presentErrorToast(message: string): string {
  return knownFeedback(message, "Não foi possível concluir a operação", "") ?? message;
}

/** Authentication is not a clinical write; never put raw OAuth details in visible copy. */
export function authenticationFeedback(error: unknown): string {
  const message = errorMessage(error);
  if (/Invalid login credentials/i.test(message)) return "E-mail ou senha incorretos. Confira os dados e tente de novo.";
  if (/Email not confirmed/i.test(message)) return "Confirme o e-mail de cadastro antes de entrar.";
  if (/User already registered|user_already_exists|email_exists/i.test(message)) return "Não foi possível concluir a solicitação. Confira seu e-mail ou tente entrar.";
  if (/weak.password|password.*(?:at least|should be|too short)/i.test(message)) return "A senha não atende aos requisitos de segurança. Escolha uma senha mais longa e exclusiva.";
  if (isRemoteConfirmationPending(message)) return "Não foi possível confirmar a operação. Confira a conexão e tente novamente.";
  return "Não foi possível concluir a entrada. Volte ao login e tente novamente.";
}

/** The local receipt is authoritative about movement. Sync status is independent. */
export function administrationFeedback(evidence: StockEvidence | null | undefined, synced: boolean): { message: string; tone: "success" | "info" | "warning"; detailLines: readonly string[]; reviewStock?: boolean } {
  // Caller already verified the durable readback. This is a receipt snapshot,
  // not a subscription to future ACKs or evidence of a physical count.
  const sync=synced?"Sincronização confirmada no momento do registro.":"Sincronização pendente no momento do registro.";
  const detail=(stock:string)=>["Persistência local concluída.",stock,sync];
  if(evidence?.state==="applied")return {message:"Tomada registrada.",tone:synced?"success":"info",detailLines:detail("Estoque atualizado.")};
  // Historical no-adjustment is not proof of a physical count.
  if(evidence?.state==="not_applied"&&evidence.reason==="historical_review")return {message:"Tomada registrada. Sem nova baixa.",tone:"info",detailLines:detail("Registro histórico preservado sem nova movimentação. Consulte o recibo e o ciclo no histórico; este estado sozinho não comprova uma contagem física."),reviewStock:true};
  const reason=evidence?.state==="not_applied"?({
    unknown_quantity:"Quantidade administrada não comprovada no recibo.",
    unknown_unit:"Unidade administrada não comprovada no recibo.",
    unknown_balance:"Saldo não comprovado ou insuficiente no momento do registro.",
    incompatible_unit:"Unidades do registro e do estoque não conciliadas.",
    unavailable_basis:"Não foi possível comprovar a sequência entre o registro e o ciclo de estoque.",
    explicit_no_adjustment:"Registro preservado explicitamente sem movimentação.",
    historical_review:"Registro histórico sem nova baixa.",
  } as const)[evidence.reason]:"O recibo de movimentação não está disponível.";
  return {message:"Tomada registrada. Estoque requer conciliação.",tone:"warning",reviewStock:true,detailLines:[...detail("Estoque não movimentado — conciliação necessária."),reason]};
}
