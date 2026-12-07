import { compoundReviewReason } from "@/lib/sync/compound-rejection";
import { isRemoteConfirmationPending, safeOperationDiagnostic } from "@/lib/user-operation-feedback";

export type SyncErrorPresentation = {
  title: string;
  explanation: string;
  technical: string;
  permanent: boolean;
};

export function presentSyncError(raw: unknown): SyncErrorPresentation {
  const message = String(raw ?? "").trim();
  const technical = safeOperationDiagnostic(message) ?? "Sem código técnico disponível.";
  const normalized = message.toLowerCase();
  const review = compoundReviewReason(message);
  if (review === "conflict") return {
    title: "Conflito de revisão na nuvem",
    explanation: "A operação original está preservada neste aparelho. Confira a versão do medicamento e os vínculos antes de tentar sincronizar novamente.",
    technical,
    permanent: true,
  };
  if (review === "rejected") return {
    title: "A nuvem recusou os dados do envio",
    explanation: "A operação original continua na fila. Confira os dados e os vínculos com o suporte antes de liberar o reenvio.",
    technical,
    permanent: true,
  };
  if (review === "unknown") return {
    title: "Envio requer conferência",
    explanation: "A nuvem devolveu uma resposta que não confirma a operação. A fila preservou a intenção original. Confira o histórico e o diagnóstico antes de liberar o reenvio.",
    technical,
    permanent: true,
  };
  if (/^M02_COMPOUND_(?:AUTH_HTTP_(?:401|403)|AUTH)$/.test(message)) return {
    title: "A sessão precisa ser conferida",
    explanation: "A operação permanece na fila deste aparelho. Verifique se você está na conta correta antes de tentar novamente.",
    technical,
    permanent: false,
  };
  if (isRemoteConfirmationPending(message)) return {
    title: "Confirmação da nuvem pendente",
    explanation: "O registro está salvo neste aparelho. Ao sincronizar novamente, a fila confere o mesmo registro sem repetir a movimentação.",
    technical,
    permanent: false,
  };
  if (message === "M02_R5_PREIMAGE_CAS") return {
    title: "Cadastro diverge da versão na nuvem",
    explanation: "A alteração local continua protegida. A nuvem recusou uma versão anterior diferente; não recrie o medicamento nem repita a contagem. Revise a causa antes de liberar uma nova tentativa.",
    technical,
    permanent: true,
  };
  if (normalized.includes("schema cache") && normalized.includes("is_sus")) return {
    title: "Cadastro de farmácia aguarda atualização da nuvem",
    explanation: "O registro continua protegido neste aparelho. Atualize o contrato da nuvem e tente novamente; não recrie a farmácia.",
    technical,
    permanent: true,
  };
  if (normalized.includes("foreign key constraint") && normalized.includes("farmacia")) return {
    title: "Medicamento aguarda a farmácia relacionada",
    explanation: "A farmácia precisa chegar à nuvem primeiro. O medicamento ficou na fila e não deve ser cadastrado novamente.",
    technical,
    permanent: false,
  };
  if (normalized.includes("row-level security") || normalized.includes("permission denied")) return {
    title: "A conta não autorizou este envio",
    explanation: "Confira a sessão e a propriedade do registro. O conteúdo local não foi descartado.",
    technical,
    permanent: true,
  };
  return {
    title: "Envio não concluído",
    explanation: "O registro permanece no aparelho e pode ser reenviado após a causa ser revisada.",
    technical,
    permanent: false,
  };
}
