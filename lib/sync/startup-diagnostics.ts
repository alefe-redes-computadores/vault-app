/**
 * VLT-G03: Safe, structured classification of startup/bootstrap errors.
 * Never exposes tokens, secrets, raw SQL, clinical data, or internal stack traces.
 */
export type StartupErrorCategory =
  | "auth"
  | "authorization"
  | "schema"
  | "provisioning"
  | "connectivity"
  | "initialization";

export interface StartupErrorDiagnosis {
  category: StartupErrorCategory;
  code: string;
  title: string;
  guidance: string;
  recoverable: boolean;
}

export function classifyStartupError(rawError?: string | null): StartupErrorDiagnosis {
  const text = String(rawError ?? "").toLowerCase();

  if (/(pgrst205|pgrst204|42p01|42703|schema cache|could not find the table|column .* does not exist)/i.test(text)) {
    return {
      category: "schema",
      code: "VLT-SCHEMA-01",
      title: "Estrutura remota incompatível",
      guidance: "Seu acesso está ativo, mas o ambiente remoto ainda está sincronizando tabelas ou colunas. Tente novamente em instantes.",
      recoverable: true,
    };
  }

  if (/(42501|row-level security|permission denied|insufficient_privilege|forbidden|\b403\b)/i.test(text)) {
    return {
      category: "authorization",
      code: "VLT-AUTHZ-01",
      title: "Permissão de acesso recusada",
      guidance: "A conta foi reconhecida, mas não tem autorização para concluir esta leitura ou criação inicial. Sua sessão foi preservada.",
      recoverable: true,
    };
  }

  if (/(jwt|token expired|\b401\b|invalid login|not authenticated|sess[aã]o expirada)/i.test(text)) {
    return {
      category: "auth",
      code: "VLT-AUTH-01",
      title: "Sessão expirada ou inválida",
      guidance: "Entre novamente para renovar sua autenticação com segurança.",
      recoverable: false,
    };
  }

  if (/(vault_settings_ledger_guard|onboarding|default_person|provisionamento|persons)/i.test(text)) {
    return {
      category: "provisioning",
      code: "VLT-PROV-01",
      title: "Falha ao inicializar seu perfil",
      guidance: "Não foi possível preparar as configurações iniciais da conta agora. Tente novamente sem perder seus dados.",
      recoverable: true,
    };
  }

  if (/(timeout|deadline|timed out|failed to fetch|network|offline|econnreset|\b502\b|\b503\b|\b504\b)/i.test(text)) {
    return {
      category: "connectivity",
      code: "VLT-CONN-01",
      title: "Sem resposta da nuvem no momento",
      guidance: "A conexão demorou mais que o esperado. Sua sessão está preservada — tente novamente quando a rede estabilizar.",
      recoverable: true,
    };
  }

  return {
    category: "initialization",
    code: "VLT-INIT-01",
    title: "Não foi possível abrir seu espaço",
    guidance: "Houve uma falha temporária na leitura inicial da nuvem. Sua sessão foi preservada — tente novamente.",
    recoverable: true,
  };
}
