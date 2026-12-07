// lib/notifications.ts

import { isVaultNotificationCategoryEnabled } from "@/lib/notification-preferences";
import { decideMedicationAlerts } from "@/lib/health-intelligence/medication-alert-policy";
import {
  isVaultAndroid,
  isVaultNative,
} from "@/lib/native-runtime";

import {
  LocalNotifications,
} from "@capacitor/local-notifications";

import {
  CATEGORIES,
} from "@/lib/types";

import type {
  Document,
  Medicamento,
} from "@/lib/types";

export const NOTIFICATION_PREFERENCE_STORAGE_KEY =
  "vault_notifications_enabled";

export const VAULT_NOTIFICATION_CHANNEL_ID =
  "vault_reminders";

export function supportsNativeNotifications(): boolean {
  return isVaultNative();
}

export async function ensureVaultNotificationChannel(): Promise<void> {
  if (
    !isVaultAndroid()
  ) {
    return;
  }

  await LocalNotifications.createChannel({
    id: VAULT_NOTIFICATION_CHANNEL_ID,
    name: "Lembretes do Vault",
    description: "Doses, receitas e documentos importantes",
    importance: 4,
    visibility: 0,
    vibration: true,
    lights: true,
  });
}

export function isNotificationPreferenceEnabled(): boolean {
  if (
    typeof window ===
    "undefined"
  ) {
    return false;
  }

  try {
    return (
      window.localStorage.getItem(
        NOTIFICATION_PREFERENCE_STORAGE_KEY
      ) === "true"
    );
  } catch {
    return false;
  }
}

export function setNotificationPreferenceEnabled(
  enabled: boolean
): void {
  if (
    typeof window ===
    "undefined"
  ) {
    return;
  }

  try {
    window.localStorage.setItem(
      NOTIFICATION_PREFERENCE_STORAGE_KEY,
      String(enabled)
    );
    window.dispatchEvent(new Event("vault:notification-preferences-changed"));
  } catch (
    error
  ) {
    console.error(
      "[notifications] Erro ao salvar preferência:",
      error
    );
  }
}

// ============================================================
// HELPERS
// ============================================================

function isNativePlatform(): boolean {
  return isVaultNative();
}

function hashToId(
  value: string
): number {
  let hash = 0;

  for (
    let index = 0;
    index < value.length;
    index += 1
  ) {
    hash =
      (hash << 5) -
      hash +
      value.charCodeAt(
        index
      );

    hash |= 0;
  }

  const unsigned =
    hash >>> 0;

  return (
    unsigned %
      2147483646
  ) + 1;
}

function parseLocalDate(
  value: string
): Date | null {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})$/.exec(
      value.trim()
    );

  if (
    !match
  ) {
    return null;
  }

  const year =
    Number(
      match[1]
    );

  const month =
    Number(
      match[2]
    );

  const day =
    Number(
      match[3]
    );

  const date =
    new Date(
      year,
      month - 1,
      day,
      9,
      0,
      0,
      0
    );

  if (
    date.getFullYear() !==
      year ||
    date.getMonth() !==
      month - 1 ||
    date.getDate() !==
      day
  ) {
    return null;
  }

  return date;
}

function normalizeDaysBefore(
  value: number
): number {
  if (
    !Number.isFinite(
      value
    ) ||
    value < 0
  ) {
    return 0;
  }

  return Math.floor(
    value
  );
}

function getDocumentExpiryNotificationId(
  documentId: string
): number | null {
  const safeDocumentId =
    documentId.trim();

  if (
    !safeDocumentId
  ) {
    return null;
  }

  return hashToId(
    `document-expiry:${safeDocumentId}`
  );
}

async function cancelNotificationById(
  notificationId: number
): Promise<void> {
  if (
    !isNativePlatform()
  ) {
    return;
  }

  if (
    !Number.isInteger(
      notificationId
    ) ||
    notificationId <= 0
  ) {
    return;
  }

  try {
    await LocalNotifications.cancel({
      notifications: [
        {
          id:
            notificationId,
        },
      ],
    });
  } catch (
    error
  ) {
    console.error(
      "[notifications] Erro ao cancelar notificação:",
      error
    );
  }
}

type NotificationExtra =
  Record<
    string,
    unknown
  >;

function asNotificationExtra(
  value: unknown
): NotificationExtra {
  if (
    !value ||
    typeof value !==
      "object"
  ) {
    return {};
  }

  return value as NotificationExtra;
}

async function cancelPendingNotificationsWhere(
  predicate: (
    extra: NotificationExtra
  ) => boolean
): Promise<void> {
  if (
    !isNativePlatform()
  ) {
    return;
  }

  try {
    const pending =
      await LocalNotifications.getPending();

    const notifications =
      pending.notifications
        .filter(
          (
            notification
          ) =>
            predicate(
              asNotificationExtra(
                notification.extra
              )
            )
        )
        .map(
          (
            notification
          ) => ({
            id:
              notification.id,
          })
        );

    if (
      notifications.length ===
      0
    ) {
      return;
    }

    await LocalNotifications.cancel({
      notifications,
    });
  } catch (
    error
  ) {
    console.error(
      "[notifications] Erro ao reconciliar agendamentos:",
      error
    );
  }
}

// ============================================================
// PERMISSÕES
// ============================================================

export async function checkNotificationPermissions(): Promise<boolean> {
  if (
    !isNativePlatform()
  ) {
    return false;
  }

  try {
    const result =
      await LocalNotifications.checkPermissions();

    return (
      result.display ===
      "granted"
    );
  } catch (
    error
  ) {
    console.error(
      "[notifications] Erro ao verificar permissões:",
      error
    );

    return false;
  }
}

export async function requestNotificationPermissions(): Promise<boolean> {
  if (
    !isNativePlatform()
  ) {
    return false;
  }

  try {
    const current =
      await LocalNotifications.checkPermissions();

    if (
      current.display ===
      "granted"
    ) {
      await ensureVaultNotificationChannel();
      return true;
    }

    const result =
      await LocalNotifications.requestPermissions();

    const granted =
      result.display ===
      "granted";

    if (granted) {
      await ensureVaultNotificationChannel();
    }

    return granted;
  } catch (
    error
  ) {
    console.error(
      "[notifications] Erro ao solicitar permissões:",
      error
    );

    return false;
  }
}

// ============================================================
// VENCIMENTO DE DOCUMENTOS
// ============================================================

export async function cancelDocumentExpiryNotification(
  documentId: string
): Promise<void> {
  if (
    !isNativePlatform()
  ) {
    return;
  }

  const notificationId =
    getDocumentExpiryNotificationId(
      documentId
    );

  if (
    notificationId ===
    null
  ) {
    return;
  }

  await cancelNotificationById(
    notificationId
  );
}

export async function scheduleDocumentExpiryNotification(
  documentId: string,
  title: string,
  expiryDate: string,
  categoryName: string,
  daysBefore: number = 30
): Promise<void> {
  if (
    !isNativePlatform()
  ) {
    return;
  }

  const safeDocumentId =
    documentId.trim();

  if (
    !safeDocumentId
  ) {
    return;
  }

  const notificationId =
    getDocumentExpiryNotificationId(
      safeDocumentId
    );

  if (
    notificationId ===
    null
  ) {
    return;
  }

  /*
   * Sempre removemos o agendamento anterior.
   * Se a preferência estiver desligada, paramos aqui.
   */
  await cancelNotificationById(
    notificationId
  );

  if (!isVaultNotificationCategoryEnabled("documentos") || !isNotificationPreferenceEnabled()) return;

  const expiry =
    parseLocalDate(
      expiryDate
    );

  if (
    !expiry
  ) {
    console.warn(
      "[notifications] Data de vencimento inválida:",
      expiryDate
    );

    return;
  }

  const notificationDate =
    new Date(
      expiry
    );

  notificationDate.setDate(
    notificationDate.getDate() -
      normalizeDaysBefore(
        daysBefore
      )
  );

  if (
    notificationDate <=
    new Date()
  ) {
    return;
  }

  try {
    const {scheduleWithInbox}=await import("@/lib/notification-inbox/native");
    await scheduleWithInbox([
        {
          id:
            notificationId,

          title:
            "Documento vencendo em breve",

          body:
            "Abra o Vault para conferir o documento.",

          schedule: {
            at:
              notificationDate,
          },

          sound:
            "default",

          channelId:
            VAULT_NOTIFICATION_CHANNEL_ID,

          extra: {
            type:
              "document_expiry",

            docId:
              safeDocumentId,
          },
        },
      ],notifications=>LocalNotifications.schedule({notifications}));
  } catch (
    error
  ) {
    console.error(
      "[notifications] Erro ao agendar vencimento de documento:",
      error
    );
  }
}

// ============================================================
// RENOVAÇÃO DE MEDICAMENTO
// ============================================================

export async function cancelMedicationRenewalNotification(
  medicamentoId: string
): Promise<void> {
  if (
    !isNativePlatform()
  ) {
    return;
  }

  const safeMedicamentoId =
    medicamentoId.trim();

  if (
    !safeMedicamentoId
  ) {
    return;
  }

  /*
   * Cancela tanto o formato novo quanto IDs antigos,
   * porque a identificação principal vem do extra.
   */
  await cancelPendingNotificationsWhere(
    (
      extra
    ) =>
      extra.type ===
        "medication_renewal" &&
      extra.medicamentoId ===
        safeMedicamentoId
  );

  await cancelNotificationById(
    hashToId(
      `medication-renewal:${safeMedicamentoId}`
    )
  );
}

/** Documentary ownership is derived from the existing lifecycle, not native pending alarms. */
async function renewalOwnedByPrescriptionDocument(id:string,scope:Pick<Medicamento,"user_id"|"person_id">):Promise<boolean>{
  const {db}=await import("@/lib/db");
  const {projectPrescriptionReminderEvents}=await import("@/lib/health-intelligence/prescription-reminder-events");
  const current=await db.medicamentos.get(id);
  if(!current||!scope.user_id||!scope.person_id||current.user_id!==scope.user_id||current.person_id!==scope.person_id)return true;
  const [documents,renewals,withdrawals,links]=await Promise.all([
    db.documents.where("user_id").equals(scope.user_id).toArray(),
    db.renovacoes.where("user_id").equals(scope.user_id).toArray(),
    db.retiradas.where("user_id").equals(scope.user_id).toArray(),
    db.a1_prescription_links.where("user_id").equals(scope.user_id).toArray(),
  ]);
  const projection=projectPrescriptionReminderEvents({userId:scope.user_id,today:new Date().toLocaleDateString("sv-SE"),medications:[current],documents,renewals,withdrawals,links});
  return projection.suppressedRenewalIds.includes(id);
}

export async function scheduleMedicationRenewalNotification(
  medicamentoId: string,
  nome: string,
  dataRenovacao: string,
  medico: string,
  daysBefore: number = 7,
  scope?:Pick<Medicamento,"user_id"|"person_id">
): Promise<void> {
  if (!isNativePlatform()) return;

  const safeMedicamentoId =
    medicamentoId.trim();

  if (
    !safeMedicamentoId
  ) {
    return;
  }

  if(scope&&await renewalOwnedByPrescriptionDocument(safeMedicamentoId,scope)){
    // The canonical event reconciler owns this document. Never briefly recreate the legacy duplicate.
    if(typeof window!=="undefined")window.dispatchEvent(new Event("vault:health-reminders-reconcile"));
    return;
  }
  await cancelMedicationRenewalNotification(
    safeMedicamentoId
  );
  if (!isVaultNotificationCategoryEnabled("renovacoes")) return;

  if (
    !isNotificationPreferenceEnabled()
  ) {
    return;
  }

  const renewal =
    parseLocalDate(
      dataRenovacao
    );

  if (
    !renewal
  ) {
    console.warn(
      "[notifications] Data de renovação inválida:",
      dataRenovacao
    );

    return;
  }

  const notificationDate =
    new Date(
      renewal
    );

  notificationDate.setDate(
    notificationDate.getDate() -
      normalizeDaysBefore(
        daysBefore
      )
  );

  if (
    notificationDate <=
    new Date()
  ) {
    return;
  }

  const id =
    hashToId(
      `medication-renewal:${safeMedicamentoId}`
    );

  try {
    const {scheduleWithInbox}=await import("@/lib/notification-inbox/native");
    await scheduleWithInbox([
        {
          id,

          title:
            "Lembrete do Vault",

          body:
            "Abra o Vault para conferir ou reagendar.",

          schedule: {
            at:
              notificationDate,
          },

          sound:
            "default",

          channelId:
            VAULT_NOTIFICATION_CHANNEL_ID,

          extra: {
            type:
              "medication_renewal",

            medicamentoId:
              safeMedicamentoId,
          },
        },
      ],notifications=>LocalNotifications.schedule({notifications}));
  } catch (
    error
  ) {
    console.error(
      "[notifications] Erro ao agendar renovação de medicamento:",
      error
    );
  } finally {
    if(typeof window!=="undefined")window.dispatchEvent(new Event("vault:health-reminders-reconcile"));
  }
}

// ============================================================
// RECONCILIAÇÃO DOS DADOS PERSISTIDOS
// ============================================================

function readDocumentExpiryDate(
  document: Document
): string | null {
  const metadata =
    document.metadata || {};

  const candidates = [
    metadata.expiry_date,
    metadata.data_validade,
    metadata.validade,
  ];

  const value =
    candidates.find(
      (candidate) =>
        typeof candidate ===
          "string" &&
        candidate.trim().length >
          0
    );

  return typeof value ===
    "string"
    ? value.trim()
    : null;
}

export async function reconcilePersistentNotifications(
  documents: Document[],
  medicamentos: Medicamento[]
): Promise<{
  documents: number;
  renewals: number;
}> {
  if (
    !isNativePlatform()
  ) {
    return {
      documents: 0,
      renewals: 0,
    };
  }

  const validDocumentIds =
    new Set(
      documents
        .map(
          (
            document
          ) =>
            document.id?.trim()
        )
        .filter(
          (
            id
          ): id is string =>
            Boolean(
              id
            )
        )
    );

  const validMedicationIds =
    new Set(
      medicamentos
        .filter(
          (
            medicamento
          ) =>
            medicamento.status !==
            "descontinuado" &&
            decideMedicationAlerts({medication:medicamento,today:new Date().toLocaleDateString("sv-SE")}).showPrescription
        )
        .map(
          (
            medicamento
          ) =>
            medicamento.id?.trim()
        )
        .filter(
          (
            id
          ): id is string =>
            Boolean(
              id
            )
        )
    );

  /*
   * Antes de reagendar, removemos somente notificações
   * persistentes gerenciadas por este módulo que já não
   * correspondem aos dados atuais.
   *
   * Notificações de dose e outros tipos NÃO são tocadas aqui.
   */
  try {
    const pending =
      await LocalNotifications.getPending();

    const orphanedPersistentNotifications =
      pending.notifications
        .filter(
          (
            notification
          ) => {
            const extra =
              asNotificationExtra(
                notification.extra
              );

            if (
              extra.type ===
              "document_expiry"
            ) {
              const docId =
                typeof extra.docId ===
                  "string"
                  ? extra.docId.trim()
                  : "";

              return (
                !isNotificationPreferenceEnabled() || !isVaultNotificationCategoryEnabled("documentos") ||
                !docId ||
                !validDocumentIds.has(
                  docId
                )
              );
            }

            if (
              extra.type ===
              "medication_renewal"
            ) {
              const medicamentoId =
                typeof extra.medicamentoId ===
                  "string"
                  ? extra.medicamentoId.trim()
                  : "";

              return (
                !isNotificationPreferenceEnabled() || !isVaultNotificationCategoryEnabled("renovacoes") ||
                !medicamentoId ||
                !validMedicationIds.has(
                  medicamentoId
                )
              );
            }

            return false;
          }
        )
        .map(
          (
            notification
          ) => ({
            id:
              notification.id,
          })
        );

    if (
      orphanedPersistentNotifications.length >
      0
    ) {
      await LocalNotifications.cancel({
        notifications:
          orphanedPersistentNotifications,
      });
    }
  } catch (
    error
  ) {
    console.error(
      "[notifications] Erro ao reconciliar notificações persistentes órfãs:",
      error
    );
  }

  /*
   * Com a preferência desligada, não criamos novos lembretes.
   *
   * A limpeza acima ainda roda para não abandonar órfãos
   * antigos no aparelho.
   */
  if (
    !isNotificationPreferenceEnabled()
  ) {
    return {
      documents: 0,
      renewals: 0,
    };
  }

  const documentTasks =
    documents.flatMap(
      (
        document
      ) => {
        const id =
          document.id?.trim();

        const expiryDate =
          readDocumentExpiryDate(
            document
          );

        if (
          document.type === "receita" ||
          !id ||
          !expiryDate
        ) {
          return [];
        }

        return [
          scheduleDocumentExpiryNotification(
            id,
            document.title,
            expiryDate,
            CATEGORIES[
              document.category_id
            ]?.name ||
              "Documento"
          ),
        ];
      }
    );

  const renewalTasks =
    medicamentos.flatMap(
      (
        medicamento
      ) => {
        const id =
          medicamento.id?.trim();

        /*
         * proxima_renovacao é planejamento operacional.
         *
         * Este agendamento NÃO afirma que a receita clínica
         * está vencida ou próxima do vencimento.
         */
        const renewalDate =
          (medicamento.lembrete_receita_modo === "data_personalizada" && medicamento.lembrete_receita_data
            ? medicamento.lembrete_receita_data : medicamento.proxima_renovacao)?.trim();

        if (
          !id ||
          !renewalDate ||
          medicamento.status ===
            "descontinuado" ||
          !decideMedicationAlerts({medication:medicamento,today:new Date().toLocaleDateString("sv-SE")}).showPrescription
        ) {
          return [];
        }

        return [
          scheduleMedicationRenewalNotification(
            id,
            medicamento.nome,
            renewalDate,
            medicamento.medico ||
              "",
            medicamento.lembrete_receita_modo === "data_personalizada" ? 0 : 7,
            medicamento
          ),
        ];
      }
    );

  await Promise.all([
    ...documentTasks,
    ...renewalTasks,
  ]);

  return {
    documents:
      documentTasks.length,

    renewals:
      renewalTasks.length,
  };
}

// ============================================================
// CANCELAMENTO
// ============================================================

export async function cancelNotification(
  notificationId: number
): Promise<void> {
  await cancelNotificationById(
    notificationId
  );
}

export async function cancelAllNotifications(): Promise<void> {
  if (
    !isNativePlatform()
  ) {
    return;
  }

  try {
    const {
      notifications,
    } =
      await LocalNotifications.getPending();

    if (
      notifications.length ===
      0
    ) {
      return;
    }

    await LocalNotifications.cancel({
      notifications:
        notifications.map(
          (
            notification
          ) => ({
            id:
              notification.id,
          })
        ),
    });
  } catch (
    error
  ) {
    console.error(
      "[notifications] Erro ao cancelar notificações:",
      error
    );
  }
}
