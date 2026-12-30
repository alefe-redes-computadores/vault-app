// hooks/useSyncQueue.ts

"use client";
import {presentSyncError} from "@/lib/sync/error-presentation";

import { inboxReceiptContains,type InboxCommunication } from "@/lib/notification-inbox/domain";
import { homePreferencesAcknowledged } from "@/lib/home/context-preferences";
import { experiencePreferencesAcknowledged } from "@/lib/preferences/experience";

import {sendCompoundR6,finalizeCompoundR6} from '@/lib/sync/macro02-compound-r6';
import {syncTreatmentVisualIntentR03,finalizeTreatmentVisualIntentR03,TreatmentVisualConflictR03} from "@/lib/sync/treatment-visual-transport-r03";
import {markQueueEligibilityR5 as markEligibility,runQueueDispatchR5,recordQueueFailureR5} from "@/lib/sync/queue-dispatch-eligibility-r5";
import {isMacro02AuthorityTable} from "@/lib/dose-premium/authority-session";
import {incompletePullCandidateR5} from "@/lib/dose-premium/cutover-isolated-dose-r5";
import {readMacro02AuthorityQueue} from "@/lib/sync/macro02-authority-queue";
import { isMacro02Atomic, pendingAtomicPredecessor, sendMacro02Atomic, sendAndFinalizeMacro02AtomicR5, finalizeMacro02Atomic } from "@/lib/sync/macro02-atomic";
import { intentFromQueue, type AtomicAck } from "@/lib/dose-premium/atomic-envelope";
import {isMacro02Metadata,metadataIntentFromQueue} from "@/lib/dose-premium/cutover-metadata-transport-r5";
import {compoundFromQueueR6} from "@/lib/dose-premium/cutover-compound-r6";
import {sendMacro02MetadataR5,finalizeMacro02MetadataR5} from "@/lib/sync/macro02-metadata-r5";
import {sameMacro02JsonbWire,exactMacro02ValueIdentity} from '@/lib/dose-premium/cutover-storage-codec';
import {projectLegacyRepresentation} from '@/lib/dose-premium/cutover-legacy-representation';
import {finalizeLegacyDoseAck} from '@/lib/sync/legacy-dose-ack';
import {documentDispatch,documentSuccessor,DOCUMENT_ACK_COLUMNS,documentQueueScope,documentWire,assertDocumentAck,finalizeDocumentAck} from '@/lib/sync/document-ack';
import {CLINICAL_ATTACHMENT_ACK_COLUMNS,clinicalAttachmentAddScope,clinicalAttachmentAddWire,assertClinicalAttachmentAddAck,finalizeClinicalAttachmentAdd} from '@/lib/sync/clinical-attachment-ack';
import { DOSE_PREMIUM_SELECT, dosePremiumWireFields, assertDosePremiumAck } from "@/lib/dose-premium/wire-fields";

import { selectDefaultPersonSettings, buildSettingsLedgerPatch, validDefaultPersonRevision, mergeIncomingSettings, canReplayObsoleteSettingsWriter } from "@/lib/repositories/settings";
import { resolveConsultaSyncPayloadP0 } from "@/lib/sync/consulta-payload-authority";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import type {
  Table,
  UpdateSpec,
} from "dexie";

import {
  db,
} from "@/lib/db";

import {
  supabase,
} from "@/lib/supabase/client";

import type {
  AppSettings,
  BankCard,
  Cid,
  Cirurgia,
  Consulta,
  Credential,
  Document,
  DoseLog,
  Exame,
  Farmacia,
  Hospital,
  InstituicaoEnsino,
  LocalSaude,
  Medicamento,
  Medico,
  Person,
  RegistroSaude,
  Renovacao,
  Retirada,
  SyncQueueItem,
  Tratamento,
  Vault,
  VaultMember,
} from "@/lib/types";

import {
  buildSyncFailureUpdate,
  getSyncQueueState,
  getSyncQueueRetryState,
  getSyncRetryDelayMs,
  resetSyncFailure,
  SYNC_MAX_BACKOFF_MS,
  SYNC_MAX_RETRIES,
} from "@/lib/sync/queue-health";
import { flushPendingHabitualUnitSync } from "@/lib/sync/unit-memory";
import { setVaultSyncRuntime } from "@/lib/sync/runtime-status";
import { getPullFailureMessage } from "@/lib/sync/diagnostics";
import { clinicalExamDependenciesM1 } from "@/lib/clinical-exams-m1/dependencies";
import { syncClinicalExamM1 } from "@/lib/clinical-exams-m1/sync";
import { syncSurgeryConsultationLinkM4P2 } from "@/lib/clinical-journey-m4/sync-links-p2";
import { syncRehabM5 } from "@/lib/rehab-m5/sync";
import {vitalTable} from '@/lib/vital/cloud-transport';
import {VITAL_SYNC_PRIORITY,syncCanonicalVital,pendingCanonicalVitalDependency,finalizeCanonicalVital} from '@/lib/vital-runtime/canonical';
import { syncHospitalizationA5,pendingA5Dependency } from "@/lib/hospitalizations-a5/sync";
import {syncSurgeryA7,pendingSurgeryA7Dependency} from "@/lib/surgery-a7/sync";
import {syncVaccinationA8,pendingVaccinationA8Dependency} from "@/lib/vaccination-a8/sync";
import {syncA9,pendingA9Dependency} from "@/lib/clinical-a9/sync";
import {syncContinuityA7M5,pendingContinuityDependencyA7M5} from "@/lib/surgery-continuity-a7m5/sync";
import { REHAB_ALL_TABLES_M5, type RehabTableM5 } from "@/lib/rehab-m5/types";
import { isClinicalExamTableM1 } from "@/lib/clinical-exams-m1/types";
import {
  blockedSyncDependency,
  syncEntityKey,
  type SyncEntityKey,
} from "@/lib/sync/dependency-order";
import {
  enfileirarOperacao,
} from "@/lib/sync/enfileirarOperacao";
import {
  resolveMedicationDocumentDependency,
} from "@/lib/sync/medication-document-dependency";

// ============================================================
// CONSTANTES
// ============================================================

const MAX_RETRIES =
  SYNC_MAX_RETRIES;

const MAX_BACKOFF_MS = SYNC_MAX_BACKOFF_MS;

// ============================================================
// TRAVA GLOBAL
// ============================================================

let globalProcessingPromise:
  Promise<SyncProcessResult> | null =
  null;
// LF-S01 / P0 B2439: Coalesce follow-up push requests enqueued while a pass is in flight
// so a newly saved preference or dose never waits up to SYNC_MAX_BACKOFF_MS (60s).
// Each sync:process Event MUST be handled once across all mounted useSyncQueue() hooks;
// otherwise sibling listeners echo the same event, set pendingFollowUpPush = true, and
// trigger an infinite self-sustaining loop even when db.syncQueue is empty.
let pendingFollowUpPush = false;
const handledSyncProcessEvents = new WeakSet<Event>();

// ============================================================
// TIPOS
// ============================================================

type SyncLogType =
  | "info"
  | "success"
  | "error";

interface SyncLog {
  time: string;
  message: string;
  type: SyncLogType;
}

class SyncDependencyDeferredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SyncDependencyDeferredError";
  }
}

export interface SyncProcessResult {
  processed: number;
  succeeded: number;
  failed: number;
  remaining: number;
  permanentlyFailed: number;
  offline: boolean;
  fatalError: string | null;
}

interface AnexoClinico {
  id?: string;

  user_id?: string;
  person_id?: string;

  tratamento_id?: string;
  medicamento_id?: string;

  nome?: string;
  titulo?: string;

  tipo?: string;
  url?: string;

  thumbnail_url?: string;
  tags?: string[];

  created_at?: string;
  updated_at?: string;

  synced?: boolean;
}

type SyncableLocalRecord = {
  id?: string;
  updated_at?: string;
  synced?: boolean;
};

// ============================================================
// HELPERS
// ============================================================

function emptySyncResult(
  overrides:
    Partial<SyncProcessResult> = {}
): SyncProcessResult {
  return {
    processed:
      0,

    succeeded:
      0,

    failed:
      0,

    remaining:
      0,

    permanentlyFailed:
      0,

    offline:
      false,

    fatalError:
      null,

    ...overrides,
  };
}

function requirePayloadId(
  item: SyncQueueItem
): string {
  const payload =
    item.payload as unknown as {
      id?: string;
    };

  const id =
    payload.id?.trim();

  if (!id) {
    throw new Error(
      `Item da fila "${item.table}" sem id válido.`
    );
  }

  return id;
}

function requirePersonId(
  value: string | undefined,
  entity: string,
  id?: string
): string {
  const normalized =
    value?.trim();

  if (!normalized) {
    throw new Error(
      `${entity}${id ? ` ${id}` : ""} sem person_id.`
    );
  }

  return normalized;
}

function requireUserId(
  value: string | undefined,
  entity: string,
  id?: string
): string {
  const normalized =
    value?.trim();

  if (!normalized) {
    throw new Error(
      `${entity}${id ? ` ${id}` : ""} sem user_id.`
    );
  }

  return normalized;
}

// ============================================================
// COMPONENTE / HOOK
// ============================================================

export function useSyncQueue(canonicalLab?: import('../lib/health-connect/canonical-write').CanonicalWriteLab) {
  const [
    isProcessing,
    setIsProcessing,
  ] =
    useState(false);

  const [
    isOnline,
    setIsOnline,
  ] =
    useState(
      () =>
        typeof navigator !==
        "undefined"
          ? navigator.onLine
          : false
    );

  const [
    syncLogs,
    setSyncLogs,
  ] =
    useState<SyncLog[]>(
      []
    );

  const timeoutRef =
    useRef<
      ReturnType<
        typeof setTimeout
      > | null
    >(null);

  // ============================================================
  // LOGS
  // ============================================================

  const addLog =
    useCallback(
      (
        message: string,
        type:
          SyncLogType =
          "info"
      ) => {
        const time =
          new Date()
            .toLocaleTimeString();

        setSyncLogs(
          (
            prev
          ) => {
            const next =
              [
                {
                  time,
                  message,
                  type,
                },
                ...prev,
              ];

            return next.slice(
              0,
              50
            );
          }
        );
      },
      []
    );

  const clearLogs =
    useCallback(
      () => {
        setSyncLogs(
          []
        );
      },
      []
    );

  // ============================================================
  // ESTADO GLOBAL DO SYNC
  // ============================================================

  useEffect(
    () => {
      const handleStart =
        () => {
          setIsProcessing(
            true
          );
        };

      const handleEnd =
        () => {
          setIsProcessing(
            false
          );
        };

      window.addEventListener(
        "sync:start",
        handleStart
      );

      window.addEventListener(
        "sync:end",
        handleEnd
      );

      return () => {
        window.removeEventListener(
          "sync:start",
          handleStart
        );

        window.removeEventListener(
          "sync:end",
          handleEnd
        );
      };
    },
    []
  );

  // ============================================================
  // ONLINE / OFFLINE
  // ============================================================

  useEffect(
    () => {
      const handleOnline =
        () => {
          setIsOnline(
            true
          );
        };

      const handleOffline =
        () => {
          setIsOnline(
            false
          );
        };

      window.addEventListener(
        "online",
        handleOnline
      );

      window.addEventListener(
        "offline",
        handleOffline
      );

      return () => {
        window.removeEventListener(
          "online",
          handleOnline
        );

        window.removeEventListener(
          "offline",
          handleOffline
        );

        if (
          timeoutRef.current
        ) {
          clearTimeout(
            timeoutRef.current
          );

          timeoutRef.current =
            null;
        }
      };
    },
    []
  );

  // ============================================================
  // SUPABASE
  // ============================================================

  const requireSupabase =
    () => {
      if (
        !supabase
      ) {
        throw new Error(
          "Cliente Supabase indisponível."
        );
      }

      return supabase;
    };

  // ============================================================
  // MARCAR REGISTRO LOCAL COMO SYNCED
  // ============================================================

  const markRecordSyncedIfCurrent =
    async <
      T extends
        SyncableLocalRecord
    >(
      table:
        Table<
          T,
          string
        >,
      id: string,
      expectedUpdatedAt?: string
    ) => {
      const current =
        await table.get(
          id
        );

      if (
        !current
      ) {
        return;
      }

      if (
        expectedUpdatedAt &&
        current.updated_at &&
        current.updated_at !==
          expectedUpdatedAt
      ) {
        return;
      }

      await table.update(
        id,
        {
          synced:
            true,
        } as unknown as UpdateSpec<T>
      );
    };

  // ============================================================
  // JUNÇÕES N:N
  // ============================================================

  const syncMedicamentoTratamentos =
    async (
      medicamentoId: string,
      tratamentoIds: string[]
    ) => {
      const client =
        requireSupabase();

      const {
        error:
          deleteError,
      } =
        await client
          .from(
            "medicamento_tratamentos"
          )
          .delete()
          .eq(
            "medicamento_id",
            medicamentoId
          );

      if (
        deleteError
      ) {
        throw new Error(
          `medicamento_tratamentos delete error: ${deleteError.message}`
        );
      }

      const uniqueIds =
        Array.from(
          new Set(
            tratamentoIds.filter(
              Boolean
            )
          )
        );

      if (
        uniqueIds.length ===
        0
      ) {
        return;
      }

      const rows =
        uniqueIds.map(
          (
            tratamentoId
          ) => ({
            medicamento_id:
              medicamentoId,

            tratamento_id:
              tratamentoId,
          })
        );

      const {
        error:
          insertError,
      } =
        await client
          .from(
            "medicamento_tratamentos"
          )
          .insert(
            rows
          );

      if (
        insertError
      ) {
        throw new Error(
          `medicamento_tratamentos insert error: ${insertError.message}`
        );
      }
    };

  const syncTratamentoCids =
    async (
      tratamentoId: string,
      cidIds: string[]
    ) => {
      const client =
        requireSupabase();

      const {
        error:
          deleteError,
      } =
        await client
          .from(
            "tratamento_cids"
          )
          .delete()
          .eq(
            "tratamento_id",
            tratamentoId
          );

      if (
        deleteError
      ) {
        throw new Error(
          `tratamento_cids delete error: ${deleteError.message}`
        );
      }

      const uniqueIds =
        Array.from(
          new Set(
            cidIds.filter(
              Boolean
            )
          )
        );

      if (
        uniqueIds.length ===
        0
      ) {
        return;
      }

      const rows =
        uniqueIds.map(
          (
            cidId
          ) => ({
            tratamento_id:
              tratamentoId,

            cid_id:
              cidId,
          })
        );

      const {
        error:
          insertError,
      } =
        await client
          .from(
            "tratamento_cids"
          )
          .insert(
            rows
          );

      if (
        insertError
      ) {
        throw new Error(
          `tratamento_cids insert error: ${insertError.message}`
        );
      }
    };

  const syncExameTratamentos =
    async (
      exameId: string,
      tratamentoIds: string[]
    ) => {
      const client =
        requireSupabase();

      const {
        error:
          deleteError,
      } =
        await client
          .from(
            "exame_tratamentos"
          )
          .delete()
          .eq(
            "exame_id",
            exameId
          );

      if (
        deleteError
      ) {
        throw new Error(
          `exame_tratamentos delete error: ${deleteError.message}`
        );
      }

      const uniqueIds =
        Array.from(
          new Set(
            tratamentoIds.filter(
              Boolean
            )
          )
        );

      if (
        uniqueIds.length ===
        0
      ) {
        return;
      }

      const rows =
        uniqueIds.map(
          (
            tratamentoId
          ) => ({
            exame_id:
              exameId,

            tratamento_id:
              tratamentoId,
          })
        );

      const {
        error:
          insertError,
      } =
        await client
          .from(
            "exame_tratamentos"
          )
          .insert(
            rows
          );

      if (
        insertError
      ) {
        throw new Error(
          `exame_tratamentos insert error: ${insertError.message}`
        );
      }
    };

  const syncExameCids =
    async (
      exameId: string,
      cidIds: string[]
    ) => {
      const client =
        requireSupabase();

      const {
        error:
          deleteError,
      } =
        await client
          .from(
            "exame_cids"
          )
          .delete()
          .eq(
            "exame_id",
            exameId
          );

      if (
        deleteError
      ) {
        throw new Error(
          `exame_cids delete error: ${deleteError.message}`
        );
      }

      const uniqueIds =
        Array.from(
          new Set(
            cidIds.filter(
              Boolean
            )
          )
        );

      if (
        uniqueIds.length ===
        0
      ) {
        return;
      }

      const rows =
        uniqueIds.map(
          (
            cidId
          ) => ({
            exame_id:
              exameId,

            cid_id:
              cidId,
          })
        );

      const {
        error:
          insertError,
      } =
        await client
          .from(
            "exame_cids"
          )
          .insert(
            rows
          );

      if (
        insertError
      ) {
        throw new Error(
          `exame_cids insert error: ${insertError.message}`
        );
      }
    };

  // ============================================================
  // PERSONS
  // ============================================================

  const syncPerson =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const person =
        item.payload as unknown as Person;

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          const {
            error,
          } =
            await client
              .from(
                "persons"
              )
              .upsert(
                {
                  id:
                    person.id,

                  user_id:
                    person.user_id,

                  name:
                    person.name,

                  email:
                    person.email ||
                    null,

                  phone:
                    person.phone ||
                    null,

                  avatar_url:
                    person.avatar_url ||
                    null,

                  color:
                    person.color ||
                    "#60A5FA",

                  is_default:
                    person.isDefault ||
                    false,

                  created_at:
                    person.created_at,

                  updated_at:
                    person.updated_at,
                },
                {
                  onConflict:
                    "id",
                }
              );

          if (
            error
          ) {
            throw new Error(
              `Persons upsert error: ${error.message}`
            );
          }

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "persons"
              )
              .delete()
              .eq(
                "id",
                id
              );

          if (
            error
          ) {
            throw new Error(
              `Persons delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em persons: ${item.operation}`
          );
      }
    };

  // A1: same offline queue, no parallel sync engine.
  const syncClinicalA1Ledger = async (item: SyncQueueItem) => {
    const client = requireSupabase();
    if(item.operation === "delete") throw new Error("A1: historical records require explicit soft-delete workflow.");
    const payload = item.payload as Record<string,unknown>;
    const id = requirePayloadId(item);
    const personId = requirePersonId(payload.person_id as string | undefined, "Registro A1", id);
    const userId = requireUserId(payload.user_id as string | undefined, "Registro A1", id);
    const pending = await db.syncQueue.toArray();
    const parent = item.table === "a1_treatment_phases" ? ["tratamentos",payload.tratamento_id]
       : item.table === "a1_prescription_links" ? ["renovacoes",payload.renovacao_atual_id]
       : ["fornecimentos",payload.fornecimento_id];
    if(pending.some(row=>row.id!==item.id && row.chave===`${parent[0]}:${parent[1]}`))
      throw new Error(`A1: aguardar a sincronização da entidade de origem (${parent[0]}).`);
    const {synced, ...clean} = payload;
    const {error} = await client.from(item.table).upsert({...clean,user_id:userId,person_id:personId},{onConflict:"id"});
    if(error) throw new Error(`A1 ${item.table} ${id}: ${error.message}`);
  };

  // ============================================================
  // MÉDICOS
  // ============================================================

  const syncMedico =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const medico =
        item.payload as unknown as Medico;

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          const {
            error,
          } =
            await client
              .from(
                "medicos"
              )
              .upsert(
                {
                  id:
                    medico.id,

                  user_id:
                    medico.user_id,

                  nome:
                    medico.nome,

                  especialidade:
                    medico.especialidade ||
                    null,

                  crm:
                    medico.crm ||
                    null,

                  categoria_profissional: medico.categoria_profissional ?? null,
                  conselho_tipo: medico.conselho_tipo ?? null,
                  conselho_numero: medico.conselho_numero ?? null,
                  conselho_uf: medico.conselho_uf ?? null,
                  a1_identity_revision: medico.a1_identity_revision ?? 0,

                  telefone:
                    medico.telefone ||
                    null,

                  email:
                    medico.email ||
                    null,

                  observacoes:
                    medico.observacoes ||
                    null,

                  created_at:
                    medico.created_at,

                  updated_at:
                    medico.updated_at,
                },
                {
                  onConflict:
                    "id",
                }
              );

          if (
            error
          ) {
            throw new Error(
              `Medicos upsert error: ${error.message}`
            );
          }

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "medicos"
              )
              .delete()
              .eq(
                "id",
                id
              );

          if (
            error
          ) {
            throw new Error(
              `Medicos delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em medicos: ${item.operation}`
          );
      }
    };

  // ============================================================
  // FARMÁCIAS
  // ============================================================

  const syncFarmacia =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const farmacia =
        item.payload as unknown as Farmacia;

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          const {
            error,
          } =
            await client
              .from(
                "farmacias"
              )
              .upsert(
                {
                  id:
                    farmacia.id,

                  user_id:
                    farmacia.user_id,

                  nome:
                    farmacia.nome,

                  endereco:
                    farmacia.endereco ||
                    null,

                  telefone:
                    farmacia.telefone ||
                    null,

                  observacoes:
                    farmacia.observacoes ||
                    null,

                  tipo:
                    farmacia.tipo ||
                    null,

                  is_sus:
                    farmacia.is_sus ??
                    false,

                  created_at:
                    farmacia.created_at,

                  updated_at:
                    farmacia.updated_at,
                },
                {
                  onConflict:
                    "id",
                }
              );

          if (
            error
          ) {
            throw new Error(
              `Farmacias upsert error: ${error.message}`
            );
          }

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "farmacias"
              )
              .delete()
              .eq(
                "id",
                id
              );

          if (
            error
          ) {
            throw new Error(
              `Farmacias delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em farmacias: ${item.operation}`
          );
      }
    };

  // ============================================================
  // HOSPITAIS
  // ============================================================

  const syncHospital =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const hospital =
        item.payload as unknown as Hospital;

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          const {
            error,
          } =
            await client
              .from(
                "hospitais"
              )
              .upsert(
                {
                  id:
                    hospital.id,

                  user_id:
                    hospital.user_id,

                  nome:
                    hospital.nome,

                  endereco:
                    hospital.endereco ||
                    null,

                  telefone:
                    hospital.telefone ||
                    null,

                  tipo:
                    hospital.tipo ||
                    null,

                  observacoes:
                    hospital.observacoes ||
                    null,

                  medico_ids:
                    hospital.medico_ids ||
                    [],

                  created_at:
                    hospital.created_at,

                  updated_at:
                    hospital.updated_at,
                },
                {
                  onConflict:
                    "id",
                }
              );

          if (
            error
          ) {
            throw new Error(
              `Hospitais upsert error: ${error.message}`
            );
          }

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "hospitais"
              )
              .delete()
              .eq(
                "id",
                id
              );

          if (
            error
          ) {
            throw new Error(
              `Hospitais delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em hospitais: ${item.operation}`
          );
      }
    };

  // ============================================================
  // LOCAIS
  // ============================================================

  const syncLocal =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const local =
        item.payload as unknown as LocalSaude;

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          const {
            error,
          } =
            await client
              .from(
                "locais"
              )
              .upsert(
                {
                  id:
                    local.id,

                  user_id:
                    local.user_id,

                  nome:
                    local.nome,

                  endereco:
                    local.endereco ||
                    null,

                  telefone:
                    local.telefone ||
                    null,

                  tipo:
                    local.tipo ||
                    null,

                  observacoes:
                    local.observacoes ||
                    null,

                  medico_ids:
                    local.medico_ids ||
                    [],

                  created_at:
                    local.created_at,

                  updated_at:
                    local.updated_at,
                },
                {
                  onConflict:
                    "id",
                }
              );

          if (
            error
          ) {
            throw new Error(
              `Locais upsert error: ${error.message}`
            );
          }

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "locais"
              )
              .delete()
              .eq(
                "id",
                id
              );

          if (
            error
          ) {
            throw new Error(
              `Locais delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em locais: ${item.operation}`
          );
      }
    };

  // ============================================================
  // INSTITUIÇÕES
  // ============================================================

  const syncInstituicao =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const instituicao =
        item.payload as unknown as InstituicaoEnsino;

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          const {
            error,
          } =
            await client
              .from(
                "instituicoes"
              )
              .upsert(
                {
                  id:
                    instituicao.id,

                  user_id:
                    instituicao.user_id,

                  nome:
                    instituicao.nome,

                  cnpj:
                    instituicao.cnpj ||
                    null,

                  created_at:
                    instituicao.created_at,

                  updated_at:
                    instituicao.updated_at,
                },
                {
                  onConflict:
                    "id",
                }
              );

          if (
            error
          ) {
            throw new Error(
              `Instituicoes upsert error: ${error.message}`
            );
          }

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "instituicoes"
              )
              .delete()
              .eq(
                "id",
                id
              );

          if (
            error
          ) {
            throw new Error(
              `Instituicoes delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em instituicoes: ${item.operation}`
          );
      }
    };

  // ============================================================
  // CIDS
  // ============================================================

  const syncCid =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const cid =
        item.payload as unknown as Cid;

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          requirePersonId(
            cid.person_id,
            "CID",
            cid.id
          );

          const {
            error,
          } =
            await client
              .from(
                "cids"
              )
              .upsert(
                {
                  id:
                    cid.id,

                  user_id:
                    cid.user_id,

                  person_id:
                    cid.person_id,

                  codigo:
                    cid.codigo,

                  descricao:
                    cid.descricao,

                  data_diagnostico:
                    cid.data_diagnostico ||
                    null,

                  medico_id:
                    cid.medico_id ||
                    null,

                  hospital_id:
                    cid.hospital_id ||
                    null,

                  local_id:
                    cid.local_id ||
                    null,

                  observacoes:
                    cid.observacoes ||
                    null,

                  anexo_url:
                    cid.anexo_url ||
                    null,

                  created_at:
                    cid.created_at,

                  updated_at:
                    cid.updated_at,
                },
                {
                  onConflict:
                    "id",
                }
              );

          if (
            error
          ) {
            throw new Error(
              `Cids upsert error: ${error.message}`
            );
          }

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "cids"
              )
              .delete()
              .eq(
                "id",
                id
              );

          if (
            error
          ) {
            throw new Error(
              `Cids delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em cids: ${item.operation}`
          );
      }
    };

  // ============================================================
  // TRATAMENTOS
  // ============================================================

  const syncTratamento =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const tratamento =
        item.payload as unknown as Tratamento;

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          requirePersonId(
            tratamento.person_id,
            "Tratamento",
            tratamento.id
          );

          const {
            error,
          } =
            await client
              .from(
                "tratamentos"
              )
              .upsert(
                {
                  id:
                    tratamento.id,

                  user_id:
                    tratamento.user_id,

                  person_id:
                    tratamento.person_id,

                  nome:
                    tratamento.nome,

                  status:
                    tratamento.status,

                  cor:
                    tratamento.cor ||
                    "#8B5CF6",

                  observacoes:
                    tratamento.observacoes ||
                    null,

                  medico_ids:
                    tratamento.medico_ids ||
                    [],

                  hospital_ids:
                    tratamento.hospital_ids ||
                    [],

                  local_ids:
                    tratamento.local_ids ||
                    [],

                  cid_ids:
                    tratamento.cid_ids ||
                    [],

                  // A0: paridade TypeScript/Dexie/Postgres; omissões legadas não devem apagar histórico.
                  data_inicio: tratamento.data_inicio ?? null,
                  condicao: tratamento.condicao ?? null,

                  created_at:
                    tratamento.created_at,

                  updated_at:
                    tratamento.updated_at,
                },
                {
                  onConflict:
                    "id",
                }
              );

          if (
            error
          ) {
            throw new Error(
              `Tratamentos upsert error: ${error.message}`
            );
          }

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "tratamentos"
              )
              .delete()
              .eq(
                "id",
                id
              );

          if (
            error
          ) {
            throw new Error(
              `Tratamentos delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em tratamentos: ${item.operation}`
          );
      }

      if (
        item.operation !==
          "delete" &&
        tratamento.id
      ) {
        await syncTratamentoCids(
          tratamento.id,
          tratamento.cid_ids ||
            []
        );
      }
    };

  // ============================================================
  // MEDICAMENTOS
  // ============================================================

  const syncMedicamento =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      let med =
        item.payload as unknown as Medicamento;

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          const personId =
            requirePersonId(
              med.person_id,
              "Medicamento",
              med.id
            );

          requireUserId(
            med.user_id,
            "Medicamento",
            med.id
          );

          /*
           * O estoque de uma dose pode reenfileirar um medicamento muito
           * tempo depois de seu documento ter sido criado ou excluído. A
           * ordem global da fila não basta quando o pai já não está nela.
           * Relemos o registro canônico e confirmamos a FK antes do upsert.
           */
          const currentMedication = med.id
            ? await db.medicamentos.get(med.id)
            : undefined;
          if((await db.syncQueue.toArray()).some(q=>isMacro02Atomic(q)&&intentFromQueue(q)?.stockBefore.medicationId===med.id&&q.payload.user_id===med.user_id&&q.payload.person_id===personId))throw new SyncDependencyDeferredError('Macro02: saldo acoplado a dose pendente; preserve a fila até confirmação integral.');

          if (
            currentMedication &&
            currentMedication.user_id === med.user_id &&
            currentMedication.person_id === personId
          ) {
            med = currentMedication;
          }

          if (med.document_id) {
            const localDocument =
              await db.documents.get(med.document_id);

            const {
              data: remoteDocument,
              error: remoteDocumentError,
            } = await client
              .from("documents")
              .select("id")
              .eq("id", med.document_id)
              .eq("user_id", med.user_id)
              .eq("person_id", personId)
              .maybeSingle();

            if (remoteDocumentError) {
              throw new Error(
                `Falha ao validar o documento do medicamento: ${remoteDocumentError.message}`
              );
            }

            const dependency = resolveMedicationDocumentDependency({
              documentId: med.document_id,
              medicationUserId: med.user_id,
              medicationPersonId: personId,
              localDocument: localDocument
                ? {
                    id: localDocument.id,
                    user_id: localDocument.user_id,
                    person_id: localDocument.person_id,
                  }
                : null,
              remoteExists: Boolean(remoteDocument),
            });

            if (dependency === "enqueue_parent" && localDocument) {
              await db.transaction("rw",[db.documents,db.medicamentos,db.syncQueue],async()=>{
                const fresh=await db.documents.get(localDocument.id!);
                const source=med.id?await db.medicamentos.get(med.id):undefined;
                if(!fresh||fresh.user_id!==med.user_id||fresh.person_id!==personId||
                   !source||source.user_id!==med.user_id||source.person_id!==personId||source.document_id!==fresh.id)
                  throw new SyncDependencyDeferredError("Vínculo documental alterado. Confira a próxima sincronização.");
                const pending=await db.syncQueue.where("chave").equals("documents:"+fresh.id).first();
                if(!pending)await enfileirarOperacao("documents","add",fresh,{dispatchSync:false});
                // A pending deletion or update is not a new creation request.
              });

              throw new SyncDependencyDeferredError(
                "Medicamento aguardando o documento vinculado ser enviado primeiro."
              );
            }

            if (dependency === "review_missing_parent") {
              // Absence is not proof that a clinical relation can be erased.
              // Never mutate the local medication or immutable queue to repair it.
              throw Error("Documento vinculado não confirmado. O medicamento e o histórico foram preservados para revisão.");
            }
          }

          const {
            data:
              remoteRows,
            error,
          } =
            await client
              .from(
                "medicamentos"
              )
              .upsert(
                {
                  id:
                    med.id,

                  user_id:
                    med.user_id,

                  person_id:
                    personId,

                  document_id:
                    med.document_id ||
                    null,

                  medico_id:
                    med.medico_id ||
                    null,

                  farmacia_id:
                    med.farmacia_id ||
                    null,

                  hospital_id:
                    med.hospital_id ||
                    null,

                  local_id:
                    med.local_id ||
                    null,

                  nome:
                    med.nome,

                  dosagem:
                    med.dosagem,

                  medico:
                    med.medico ||
                    "",

                  farmacia:
                    med.farmacia ||
                    null,

                  data_receita:
                    med.data_receita ||
                    null,

                  proxima_renovacao:
                    med.proxima_renovacao ||
                    null,

                  observacoes:
                    med.observacoes ||
                    null,

                  tipo_receita:
                    med.tipo_receita ||
                    "comum",

                  lembrete_receita_modo:
                    med.lembrete_receita_modo ||
                    "automatico",

                  lembrete_receita_data:
                    med.lembrete_receita_data ||
                    null,

                  tipo_uso:
                    med.tipo_uso ||
                    "continuo",

                  forma_farmaceutica:
                    med.forma_farmaceutica ||
                    null,

                  cor_principal:
                    med.cor_principal ||
                    null,

                  cor_secundaria:
                    med.cor_secundaria ||
                    null,

                  status:
                    med.status ||
                    "ativo",

                  estoque_quantidade:
                    med.estoque_quantidade !==
                    undefined
                      ? med.estoque_quantidade
                      : null,

                  estoque_data_referencia:
                    med.estoque_data_referencia ||
                    null,

                  estoque_horarios:
                    med.estoque_horarios ||
                    [],

                  estoque_unidade_por_dose:
                    med.estoque_unidade_por_dose !==
                    undefined
                      ? med.estoque_unidade_por_dose
                      : null,

                  estoque_unidade_medida:
                    med.estoque_unidade_medida ||
                    null,

                  estoque_ml_total:
                    med.estoque_ml_total !==
                    undefined
                      ? med.estoque_ml_total
                      : null,

                  estoque_gotas_por_ml:
                    med.estoque_gotas_por_ml !==
                    undefined
                      ? med.estoque_gotas_por_ml
                      : null,

                  formato:
                    med.formato ||
                    null,

                  cores:
                    med.cores ||
                    [],

                  preco:
                    med.preco !==
                    undefined
                      ? med.preco
                      : null,

                  tipo_aquisicao:
                    med.tipo_aquisicao ||
                    null,

                  data_retorno_sus:
                    med.data_retorno_sus ||
                    null,

                  motivo_descontinuacao:
                    med.motivo_descontinuacao ||
                    null,

                  medico_descontinuacao_id:
                    med.medico_descontinuacao_id ||
                    null,

                  medico_descontinuacao_nome:
                    med.medico_descontinuacao_nome ||
                    null,

                  substituido_por_id:
                    med.substituido_por_id ||
                    null,

                  data_descontinuacao:
                    med.data_descontinuacao ||
                    null,

                  historico_dosagens:
                    med.historico_dosagens ||
                    [],
                  contexto_clinico_m1: med.contexto_clinico_m1 ?? null,
                  ...(med.catalog_snapshot !== undefined ? {catalog_snapshot:med.catalog_snapshot} : {}),

                  cid_ids:
                    med.cid_ids ||
                    [],

                  created_at:
                    med.created_at,

                  updated_at:
                    med.updated_at,
                },
                {
                  onConflict:
                    "id",
                }
              )
              .select("id,user_id,person_id,catalog_snapshot");

          if (
            error
          ) {
            throw new Error(
              `Medicamentos upsert error: ${error.message}`
            );
          }

          if (
            !remoteRows ||
            remoteRows.length ===
              0
          ) {
            throw new Error(
              `Medicamento ${med.id} não foi confirmado pelo Supabase após upsert.`
            );
          }

          if(remoteRows.length!==1||remoteRows[0].id!==med.id||remoteRows[0].user_id!==med.user_id||remoteRows[0].person_id!==personId||
            med.catalog_snapshot!==undefined&&!sameMacro02JsonbWire(med.catalog_snapshot,remoteRows[0].catalog_snapshot)){
            throw Error('Medicamento: snapshot farmacêutico ou escopo não confirmado; preserve a fila.');
          }

          break;
        }

        case "delete": {
          // Preserve legacy physical deletion intents for explicit reconciliation.
          throw new Error("Macro02: exclusão física legada de medicamento retida; revise pela descontinuação segura sem apagar histórico.");
        }

        default:
          throw new Error(
            `Operação não suportada em medicamentos: ${item.operation}`
          );
      }

      // Only add/update can reach this point: delete and default throw above.
      if (med.id) {
        await syncMedicamentoTratamentos(
          med.id,
          med.tratamento_ids ||
            []
        );
      }
    };

  // ============================================================
  // DOCUMENTOS
  // ============================================================

  const syncDocument = async (item:SyncQueueItem,uid:string) => {
    const client=requireSupabase(),scope=documentQueueScope(item,uid);
    let invalid=false;
    const {data:{subscription}}=client.auth.onAuthStateChange(event=>{if(event!=='INITIAL_SESSION')invalid=true;});
    const guard=()=>{if(invalid)throw Error('Documento: sessão alterada. A fila foi preservada.');};
    try{
      const session=await client.auth.getSession(),token=session.data.session?.access_token;
      guard();if(session.error||session.data.session?.user.id!==uid||!token)throw Error('Documento: sessão não confirmada.');
      const bearer='Bearer '+token;
      const pinned=await db.transaction('rw',db.syncQueue,async()=>{
        guard();
        const live=await db.syncQueue.get(item.id!);
        if(!live||live.chave!==item.chave||documentQueueScope(live,uid).person_id!==scope.person_id)return null;
        if(!live.document_dispatch){
          live.document_dispatch={operation:live.operation,payload:live.payload};
          await db.syncQueue.put(live);
        }
        return documentDispatch(live,uid);
      });
      guard();if(!pinned)return false;
      item=pinned;
      const scoped=()=>client.from('documents').select(DOCUMENT_ACK_COLUMNS).eq('id',scope.id).eq('user_id',uid).eq('person_id',scope.person_id).setHeader('Authorization',bearer);
      let rows:unknown;
      if(item.operation==='add'){
        // Creation must not overwrite a different existing document on retry.
        const response=await client.from('documents').upsert(documentWire(item.payload as unknown as Document),{onConflict:'id',ignoreDuplicates:true}).select(DOCUMENT_ACK_COLUMNS).setHeader('Authorization',bearer);
        guard();if(response.error)throw Error('Documento: criação não confirmada.');
        if(response.data?.length===0){const existing=await scoped();guard();if(existing.error)throw Error('Documento: criação anterior não confirmada.');rows=existing.data;}
        else rows=response.data;
      }else if(item.operation==='update'){
        const after=documentWire(item.payload as unknown as Document);
        const before=item.document_before;
        if(!before){
          // Legacy intents have no trustworthy baseline. Only an exact
          // already-applied result may complete the existing ACK path.
          const result=await scoped();
          guard();if(result.error)throw Error('Não foi possível conferir o documento.');
          rows=result.data;
        }else{
          const image=Object.fromEntries(DOCUMENT_ACK_COLUMNS.split(',').map(key=>[key,before[key]??null]));
          const result=await client.rpc('vault_rx04_update_document',{p_before:image,p_after:after}).setHeader('Authorization',bearer);
          guard();if(result.error)throw Error('Não foi possível confirmar a edição. A versão local foi preservada.');
          rows=[result.data];
        }
      }else{
        const before=item.document_before;
        if(!before)throw Error('Não foi possível conferir a versão anterior à exclusão. O pedido foi preservado.');
        const image=Object.fromEntries(DOCUMENT_ACK_COLUMNS.split(',').map(key=>[key,before[key]??null]));
        const response=await client.rpc('vault_rx04_delete_document',{p_before:image}).setHeader('Authorization',bearer);
        guard();if(response.error)throw Error('Exclusão não confirmada. Confira os vínculos e a versão do documento.');
        rows=[response.data];
      }
      assertDocumentAck(item,uid,rows);
      const verified=await client.auth.getUser(token);guard();
      if(verified.error||verified.data.user?.id!==uid)throw Error('Documento: conta não confirmada.');
      const current=await client.auth.getSession();guard();
      if(current.error||current.data.session?.user.id!==uid||current.data.session?.access_token!==token)throw Error('Documento: sessão alterada.');
      const advanced=await db.transaction('rw',db.syncQueue,async()=>{
        guard();
        const live=await db.syncQueue.get(item.id!);
        if(!live)return true;
        const successor=documentSuccessor(live,item,uid,rows);
        if(!successor)return false;
        await db.syncQueue.update(item.id!,successor);
        guard();return true;
      });
      if(advanced)return false;
      return await finalizeDocumentAck({
        assertSession:guard,transaction:run=>db.transaction('rw',[db.documents,db.syncQueue],run),
        readQueue:id=>db.syncQueue.get(id),readDocument:id=>db.documents.get(id),
        hasOtherQueue:async(key,id)=>!!await db.syncQueue.where('chave').equals(key).filter(q=>q.id!==id).first(),
        markSynced:id=>db.documents.update(id,{synced:true}),deleteQueue:id=>db.syncQueue.delete(id),
      },item,uid,rows);
    }finally{invalid=true;subscription.unsubscribe();}
  };

  // ============================================================
  // EXAMES
  // ============================================================

  const syncExame =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const exame =
        item.payload as unknown as Exame;

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          requirePersonId(
            exame.person_id,
            "Exame",
            exame.id
          );

          const {
            error,
          } =
            await client
              .from(
                "exames"
              )
              .upsert(
                {
                  id:
                    exame.id,

                  user_id:
                    exame.user_id,

                  person_id:
                    exame.person_id,

                  document_id:
                    exame.document_id ||
                    null,

                  medico_id:
                    exame.medico_id ||
                    null,

                  local_id:
                    exame.local_id ||
                    null,

                  laboratorio:
                    exame.laboratorio ||
                    null,

                  medico:
                    exame.medico ||
                    null,

                  nome:
                    exame.nome,

                  data:
                    exame.data,

                  horario:
                    exame.horario ||
                    null,

                  data_retorno:
                    exame.data_retorno ||
                    null,

                  motivo:
                    exame.motivo ||
                    null,

                  observacoes:
                    exame.observacoes ||
                    null,

                  anexo_url:
                    exame.anexo_url ||
                    null,

                  created_at:
                    exame.created_at,

                  updated_at:
                    exame.updated_at,
                },
                {
                  onConflict:
                    "id",
                }
              );

          if (
            error
          ) {
            throw new Error(
              `Exames upsert error: ${error.message}`
            );
          }

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "exames"
              )
              .delete()
              .eq(
                "id",
                id
              );

          if (
            error
          ) {
            throw new Error(
              `Exames delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em exames: ${item.operation}`
          );
      }

      if (
        item.operation !==
          "delete" &&
        exame.id
      ) {
        await syncExameTratamentos(
          exame.id,
          exame.tratamento_ids ||
            []
        );

        await syncExameCids(
          exame.id,
          exame.cid_ids ||
            []
        );
      }
    };

  // ============================================================
  // CONSULTAS
  // ============================================================

  const syncConsulta =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const queuedConsultaP0 =
        item.payload as unknown as Partial<Consulta> & { id?: string };
      const localConsultaP0 = queuedConsultaP0.id
        ? await db.consultas.get(queuedConsultaP0.id)
        : undefined;
      const consulta = item.operation === "delete"
        ? queuedConsultaP0 as Consulta
        : resolveConsultaSyncPayloadP0(queuedConsultaP0, localConsultaP0);

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          requirePersonId(
            consulta.person_id,
            "Consulta",
            consulta.id
          );

          const {
            error,
          } =
            await client
              .from(
                "consultas"
              )
              .upsert(
                {
                  id:
                    consulta.id,

                  user_id:
                    consulta.user_id,

                  person_id:
                    consulta.person_id,

                  medico_id:
                    consulta.medico_id ||
                    null,

                  hospital_id:
                    consulta.hospital_id ||
                    null,

                  local_id:
                    consulta.local_id ||
                    null,

                  document_id:
                    consulta.document_id ||
                    null,

                  especialidade:
                    consulta.especialidade,

                  medico:
                    consulta.medico ||
                    "",

                  data:
                    consulta.data,

                  horario:
                    consulta.horario ||
                    null,

                  status:
                    consulta.status,

                  motivo:
                    consulta.motivo ||
                    null,

                  observacoes:
                    consulta.observacoes ||
                    null,

                  // CI360 P6: migracao explicita em public.consultas, nunca em tratamento_ids.
                  medicamento_ids: consulta.medicamento_ids ?? [],
                  revisao_vinculos_rejeitados: consulta.revisao_vinculos_rejeitados ?? [],
                  percepcao_paciente: consulta.percepcao_paciente ?? null,
                  orientacao_profissional: consulta.orientacao_profissional ?? null,
                  proximos_passos: consulta.proximos_passos ?? null,
                  desfecho_clinico_m1: consulta.desfecho_clinico_m1 ?? null,

                  created_at:
                    consulta.created_at,

                  updated_at:
                    consulta.updated_at,
                },
                {
                  onConflict:
                    "id",
                }
              );

          if (
            error
          ) {
            throw new Error(
              `Consultas upsert error: ${error.message}`
            );
          }

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "consultas"
              )
              .delete()
              .eq(
                "id",
                id
              );

          if (
            error
          ) {
            throw new Error(
              `Consultas delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em consultas: ${item.operation}`
          );
      }
    };

  // ============================================================
  // CIRURGIAS
  // ============================================================

  const syncCirurgia =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const cirurgia =
        item.payload as unknown as Cirurgia;

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          requirePersonId(
            cirurgia.person_id,
            "Cirurgia",
            cirurgia.id
          );

          const {
            error,
          } =
            await client
              .from(
                "cirurgias"
              )
              .upsert(
                {
                  id:
                    cirurgia.id,

                  user_id:
                    cirurgia.user_id,

                  person_id:
                    cirurgia.person_id,

                  procedimento:
                    cirurgia.procedimento,

                  ...(cirurgia.regiao_corporal !== undefined ? { regiao_corporal: cirurgia.regiao_corporal } : {}),
                  ...(cirurgia.lateralidade !== undefined ? { lateralidade: cirurgia.lateralidade } : {}),

                  data:
                    cirurgia.data,

                  horario:
                    cirurgia.horario ||
                    null,

                  local_id:
                    cirurgia.local_id ||
                    null,

                  medico_id:
                    cirurgia.medico_id ||
                    null,

                  hospital_id:
                    cirurgia.hospital_id ||
                    null,

                  document_id:
                    cirurgia.document_id ||
                    null,

                  status:
                    cirurgia.status,

                  observacoes:
                    cirurgia.observacoes ||
                    null,

                  // A0: NULL indica cliente legado/sem campo; o trigger conserva os vínculos já remotos.
                  // [] é a retirada explícita de TODOS os vínculos pelo cliente atual.
                  tratamento_ids: cirurgia.tratamento_ids ?? null,
                  cid_ids: cirurgia.cid_ids ?? null,

                  created_at:
                    cirurgia.created_at,

                  updated_at:
                    cirurgia.updated_at,
                },
                {
                  onConflict:
                    "id",
                }
              );

          if (
            error
          ) {
            throw new Error(
              `Cirurgias upsert error: ${error.message}`
            );
          }

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "cirurgias"
              )
              .delete()
              .eq(
                "id",
                id
              );

          if (
            error
          ) {
            throw new Error(
              `Cirurgias delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em cirurgias: ${item.operation}`
          );
      }
    };

  // ============================================================
  // RENOVAÇÕES
  //
  // A renovação é histórico financeiro e clínico.
  //
  // Por isso não consideramos o item sincronizado apenas porque
  // o Supabase respondeu sem exception. O registro retornado
  // precisa confirmar os campos que influenciam histórico,
  // vínculo por pessoa e cálculo financeiro.
  // ============================================================

  const syncRenovacao =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const renovacao =
        item.payload as unknown as Renovacao;

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          if (
            !renovacao.id
          ) {
            throw new Error(
              "Renovação sem id."
            );
          }

          const personId =
            requirePersonId(
              renovacao.person_id,
              "Renovação",
              renovacao.id
            );

          const userId =
            requireUserId(
              renovacao.user_id,
              "Renovação",
              renovacao.id
            );

          const medicamentoId =
            renovacao.medicamento_id?.trim();

          if (
            !medicamentoId
          ) {
            throw new Error(
              `Renovação ${renovacao.id} sem medicamento_id.`
            );
          }

          const dataRenovacao =
            renovacao.data?.trim();

          if (
            !dataRenovacao
          ) {
            throw new Error(
              `Renovação ${renovacao.id} sem data.`
            );
          }

          if (
            renovacao.preco !==
              undefined &&
            renovacao.preco !==
              null &&
            (
              !Number.isFinite(
                renovacao.preco
              ) ||
              renovacao.preco <
                0
            )
          ) {
            throw new Error(
              `Renovação ${renovacao.id} com preço inválido.`
            );
          }

          if (
            renovacao.quantidade !==
              undefined &&
            renovacao.quantidade !==
              null &&
            (
              !Number.isFinite(
                renovacao.quantidade
              ) ||
              renovacao.quantidade <
                0
            )
          ) {
            throw new Error(
              `Renovação ${renovacao.id} com quantidade inválida.`
            );
          }

          const payloadRemoto =
            {
              id:
                renovacao.id,

              user_id:
                userId,

              person_id:
                personId,

              medicamento_id:
                medicamentoId,

              medicamento_nome:
                renovacao.medicamento_nome ??
                null,

              medicamento_dosagem:
                renovacao.medicamento_dosagem ??
                null,

              medico_id:
                renovacao.medico_id ??
                null,

              farmacia_id:
                renovacao.farmacia_id ??
                null,

              hospital_id:
                renovacao.hospital_id ??
                null,

              local_id:
                renovacao.local_id ??
                null,

              document_id:
                renovacao.document_id ??
                null,

               a3_location_snapshot:renovacao.a3_location_snapshot??null,
               a3_location_changes:renovacao.a3_location_changes??[],

              tipo_aquisicao:
                renovacao.tipo_aquisicao ??
                null,

              data_proxima_retirada:
                renovacao.data_proxima_retirada ??
                null,

              data_retorno_sus:
                renovacao.data_retorno_sus ??
                null,

              exige_nova_receita:
                renovacao.exige_nova_receita ??
                false,

              quantidade:
                renovacao.quantidade ??
                null,

              preco:
                renovacao.preco ??
                null,

              lote:
                renovacao.lote ??
                null,

              validade_produto:
                renovacao.validade_produto ??
                null,

              data:
                dataRenovacao,

              data_aquisicao:
                renovacao.data_aquisicao ??
                null,

              anexo_url:
                renovacao.anexo_url ??
                null,

              observacoes:
                renovacao.observacoes ??
                null,

              created_at:
                renovacao.created_at,

              updated_at:
                renovacao.updated_at,
            };

          const {
            data:
              confirmedRows,
            error,
          } =
            await client
              .from(
                "renovacoes"
              )
              .upsert(
                payloadRemoto,
                {
                  onConflict:
                    "id",
                }
              )
              .select(
"id,user_id,person_id,medicamento_id,medicamento_nome,medicamento_dosagem,tipo_aquisicao,quantidade,preco,data,data_aquisicao,updated_at,document_id,exige_nova_receita,a3_location_snapshot,a3_location_changes"
            );

          if (
            error
          ) {
            throw new Error(
              `Renovacoes upsert error: ${error.message}`
            );
          }

          const remote =
            confirmedRows?.find(
              (
                row
              ) =>
                row.id ===
                renovacao.id
            );

          if (
            !remote
          ) {
            throw new Error(
              `Renovação ${renovacao.id} não foi confirmada pelo Supabase após upsert.`
            );
          }

          if (
            remote.user_id !==
            userId
          ) {
            throw new Error(
              `Renovação ${renovacao.id} foi salva com user_id divergente no Supabase.`
            );
          }

          if (
            remote.person_id !==
            personId
          ) {
            throw new Error(
              `Renovação ${renovacao.id} foi salva com person_id divergente no Supabase.`
            );
          }

          if (
            remote.medicamento_id !==
            medicamentoId
          ) {
            throw new Error(
              `Renovação ${renovacao.id} foi salva com medicamento_id divergente no Supabase.`
            );
          }

          if(remote.document_id!==payloadRemoto.document_id||remote.exige_nova_receita!==payloadRemoto.exige_nova_receita||
            !sameMacro02JsonbWire(payloadRemoto.a3_location_snapshot,remote.a3_location_snapshot)||
            !sameMacro02JsonbWire(payloadRemoto.a3_location_changes,remote.a3_location_changes)){
            throw Error('Renovação: vínculo documental, requisito ou histórico A3 não confirmado; preserve a fila.');
          }

          const medicamentoNomeLocal =
            renovacao.medicamento_nome ??
            null;

          const medicamentoNomeRemoto =
            remote.medicamento_nome ??
            null;

          if (
            medicamentoNomeRemoto !==
            medicamentoNomeLocal
          ) {
            throw new Error(
              `Renovação ${renovacao.id} foi salva com nome do medicamento divergente no Supabase.`
            );
          }

          const medicamentoDosagemLocal =
            renovacao.medicamento_dosagem ??
            null;

          const medicamentoDosagemRemota =
            remote.medicamento_dosagem ??
            null;

          if (
            medicamentoDosagemRemota !==
            medicamentoDosagemLocal
          ) {
            throw new Error(
              `Renovação ${renovacao.id} foi salva com dosagem do medicamento divergente no Supabase.`
            );
          }

          if (
            remote.data !==
            dataRenovacao
          ) {
            throw new Error(
              `Renovação ${renovacao.id} foi salva com data divergente no Supabase.`
            );
          }

          const dataAquisicaoLocal =
            renovacao.data_aquisicao ??
            null;

          const dataAquisicaoRemota =
            remote.data_aquisicao ??
            null;

          if (
            dataAquisicaoRemota !==
            dataAquisicaoLocal
          ) {
            throw new Error(
              `Renovação ${renovacao.id} foi salva com data de aquisição divergente no Supabase.`
            );
          }

          const precoLocal =
            renovacao.preco ??
            null;

          const precoRemoto =
            remote.preco ===
              null ||
            remote.preco ===
              undefined
              ? null
              : Number(
                  remote.preco
                );

          if (
            precoLocal ===
              null
              ? precoRemoto !==
                null
              : (
                  precoRemoto ===
                    null ||
                  !Number.isFinite(
                    precoRemoto
                  ) ||
                  precoRemoto !==
                    precoLocal
                )
          ) {
            throw new Error(
              `Renovação ${renovacao.id} foi salva com preço divergente no Supabase. Local: ${String(
                precoLocal
              )}; remoto: ${String(
                remote.preco
              )}.`
            );
          }

          const quantidadeLocal =
            renovacao.quantidade ??
            null;

          const quantidadeRemota =
            remote.quantidade ===
              null ||
            remote.quantidade ===
              undefined
              ? null
              : Number(
                  remote.quantidade
                );

          if (
            quantidadeLocal ===
              null
              ? quantidadeRemota !==
                null
              : (
                  quantidadeRemota ===
                    null ||
                  !Number.isFinite(
                    quantidadeRemota
                  ) ||
                  quantidadeRemota !==
                    quantidadeLocal
                )
          ) {
            throw new Error(
              `Renovação ${renovacao.id} foi salva com quantidade divergente no Supabase. Local: ${String(
                quantidadeLocal
              )}; remoto: ${String(
                remote.quantidade
              )}.`
            );
          }

          const tipoLocal =
            renovacao.tipo_aquisicao ??
            null;

          const tipoRemoto =
            remote.tipo_aquisicao ??
            null;

          if (
            tipoRemoto !==
            tipoLocal
          ) {
            throw new Error(
              `Renovação ${renovacao.id} foi salva com tipo de aquisição divergente no Supabase.`
            );
          }

          if (
            renovacao.updated_at &&
            remote.updated_at
          ) {
            const updatedAtLocal =
              Date.parse(
                renovacao.updated_at
              );

            const updatedAtRemoto =
              Date.parse(
                remote.updated_at
              );

            if (
              !Number.isFinite(
                updatedAtLocal
              ) ||
              !Number.isFinite(
                updatedAtRemoto
              ) ||
              updatedAtRemoto !==
                updatedAtLocal
            ) {
              throw new Error(
                `Renovação ${renovacao.id} retornou versão remota diferente da versão enviada.`
              );
            }
          }

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "renovacoes"
              )
              .delete()
              .eq(
                "id",
                id
              );

          if (
            error
          ) {
            throw new Error(
              `Renovacoes delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em renovacoes: ${item.operation}`
          );
      }
    };

  // ============================================================
  // RETIRADAS
  // ============================================================

  const syncRetirada=async(item:SyncQueueItem)=>{
    const client=requireSupabase();
    const r=item.payload as unknown as Retirada;
    if(item.operation!=="delete"&&(await db.syncQueue.filter(q=>q.table==="renovacoes"&&q.payload.macro02_atomic!==undefined&&q.payload.user_id===r.user_id&&q.payload.person_id===r.person_id&&(q.payload.id===r.renovacao_origem_id||q.payload.id===r.renovacao_realizada_id)).first()))throw new SyncDependencyDeferredError("Retirada aguardando confirmação da aquisição acoplada.");

    switch(item.operation){
      case "add":
      case "update":{
        if(!r.id)throw new Error("Retirada sem id.");

        const personId=requirePersonId(r.person_id,"Retirada",r.id);
        const userId=requireUserId(r.user_id,"Retirada",r.id);

        const {data,error}=await client
          .from("retiradas")
          .upsert({
            id:r.id,
            user_id:userId,
            person_id:personId,
            medicamento_id:r.medicamento_id,
            fornecimento_id:r.fornecimento_id??null,
            fornecimento_ciclo_id:r.fornecimento_ciclo_id??null,
            renovacao_origem_id:r.renovacao_origem_id??null,
            renovacao_realizada_id:r.renovacao_realizada_id??null,
            medico_id:r.medico_id??null,
            farmacia_id:r.farmacia_id??null,
            hospital_id:r.hospital_id??null,
            local_id:r.local_id??null,
            a3_location_snapshot:r.a3_location_snapshot??null,
            a3_location_changes:r.a3_location_changes??[],
            medicamento_nome:r.medicamento_nome??null,
            medicamento_dosagem:r.medicamento_dosagem??null,
            data:r.data,
            horario:r.horario??null,
            tipo:r.tipo,
            status:r.status,
            quantidade_prevista:r.quantidade_prevista??null,
            quantidade_retirada:r.quantidade_retirada??null,
            exige_nova_receita:r.exige_nova_receita??false,
            observacoes:r.observacoes??null,
            realizada_em:r.realizada_em??null,

                  reagendamentos:
                    r.reagendamentos ??
                    [],
            created_at:r.created_at,
            updated_at:r.updated_at
          },{onConflict:"id"})
          .select("id,user_id,person_id,medicamento_id,horario,exige_nova_receita,a3_location_snapshot,a3_location_changes");

        if(error){
          throw new Error(`Retiradas upsert error: ${error.message}`);
        }

        if(!data?.some(x=>x.id===r.id)){
          throw new Error(`Retirada ${r.id} não confirmada pelo Supabase.`);
        }

        const confirmed=data?.length===1?data[0]:null;
        if(!confirmed||confirmed.id!==r.id||confirmed.user_id!==userId||confirmed.person_id!==personId||confirmed.medicamento_id!==r.medicamento_id||
          projectLegacyRepresentation('retiradas',{horario:r.horario??null},'local').horario!==projectLegacyRepresentation('retiradas',{horario:confirmed.horario},'remote').horario||
          confirmed.exige_nova_receita!==(r.exige_nova_receita??false)||
          !sameMacro02JsonbWire(r.a3_location_snapshot??null,confirmed.a3_location_snapshot)||
          !sameMacro02JsonbWire(r.a3_location_changes??[],confirmed.a3_location_changes)){
          throw Error('Retirada: horário, requisito ou histórico A3 não confirmado; preserve a fila.');
        }

        break;
      }

      case "delete":{
        const id=requirePayloadId(item);

        const {error}=await client
          .from("retiradas")
          .delete()
          .eq("id",id);

        if(error){
          throw new Error(`Retiradas delete error: ${error.message}`);
        }

        break;
      }

      default:
        throw new Error(`Operação não suportada em retiradas: ${item.operation}`);
    }
  };

  // ============================================================
  // DOSE LOGS
  // ============================================================

  const syncDoseLog =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const log =
        item.payload as unknown as DoseLog;
      if(isMacro02Atomic(item)){const {data,error}=await client.auth.getUser();if(error||!data.user)throw Error('Macro02: sessão não confirmada.');return sendMacro02Atomic(item,data.user.id);}

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          if (
            !log.id
          ) {
            throw new Error(
              "DoseLog sem id."
            );
          }

          const personId =
            requirePersonId(
              log.person_id,
              "DoseLog",
              log.id
            );

          const userId =
            requireUserId(
              log.user_id,
              "DoseLog",
              log.id
            );

          if (
            !log.medicamento_id
          ) {
            throw new Error(
              `DoseLog ${log.id} sem medicamento_id.`
            );
          }

          if (
            !log.data
          ) {
            throw new Error(
              `DoseLog ${log.id} sem data.`
            );
          }

          if (
            !log.horario
          ) {
            throw new Error(
              `DoseLog ${log.id} sem horário.`
            );
          }

          const expected = { ...log, id: log.id, user_id: userId, person_id: personId, tomado_em:log.tomado_em||null, ignorado_em:log.ignorado_em||null, motivo:log.motivo||null };
          const wire = dosePremiumWireFields(expected);
          const {
            data:
              confirmedRows,
            error,
          } =
            await client
              .from(
                "dose_logs"
              )
              .upsert(
                {
                  id:
                    log.id,

                  user_id:
                    userId,

                  person_id:
                    personId,

                  medicamento_id:
                    log.medicamento_id,

                  data:
                    log.data,

                  horario:
                    log.horario,

                  tomado_em:
                    log.tomado_em ||
                    null,

                  ignorado_em:
                    log.ignorado_em ||
                    null,

                  quantidade:
                    log.quantidade !==
                    undefined
                      ? log.quantidade
                      : null,

                  dose_kind:
                    log.dose_kind ||
                    null,

                  motivo:
                    log.motivo ||
                    null,

                  ...wire,

                  created_at:
                    log.created_at,

                  updated_at:
                    log.updated_at,
                },
                {
                  onConflict:
                    "id",
                }
              )
              .select(DOSE_PREMIUM_SELECT);

          if (
            error
          ) {
            throw new Error(
              `Dose_logs upsert error: ${error.message}`
            );
          }

          // Full clinical read-back; an ID alone must never clear the outbox.
          assertDosePremiumAck(expected, confirmedRows);
          return finalizeLegacyDoseAck({
            transaction:run=>db.transaction('rw',[db.doseLogs,db.syncQueue],run),
            readQueue:id=>db.syncQueue.get(id),readDose:id=>db.doseLogs.get(id),
            hasOtherQueue:async(key,id)=>!!await db.syncQueue.where('chave').equals(key).filter(q=>q.id!==id).first(),
            markSynced:id=>db.doseLogs.update(id,{synced:true}),
            deleteQueue:id=>db.syncQueue.delete(id),
          },item,expected,confirmedRows);
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );
          const personId = requirePersonId(log.person_id, "DoseLog", id);
          const userId = requireUserId(log.user_id, "DoseLog", id);

          const {
            error,
          } =
            await client
              .from(
                "dose_logs"
              )
              .delete()
              .eq("id", id)
              .eq("user_id", userId)
              .eq("person_id", personId);

          if (
            error
          ) {
            throw new Error(
              `Dose_logs delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em doseLogs: ${item.operation}`
          );
      }
    };

  // ============================================================
  // ANEXOS CLÍNICOS
  // ============================================================

  // Creation only: preserve the existing legacy update/delete contract until
  // a separately certified comparison base is available. No blind overwrite.
  const syncClinicalAttachmentAdd=async(item:SyncQueueItem,uid:string)=>{
    const client=requireSupabase(),scope=clinicalAttachmentAddScope(item,uid);
    let invalid=false;
    const {data:{subscription}}=client.auth.onAuthStateChange(event=>{if(event!=="INITIAL_SESSION")invalid=true;});
    const guard=()=>{if(invalid)throw Error("Anexo: sessão alterada. A fila foi preservada.");};
    try{
      const session=await client.auth.getSession(),token=session.data.session?.access_token;
      guard();
      if(session.error||session.data.session?.user.id!==uid||!token)throw Error("Anexo: sessão não confirmada.");
      const bearer="Bearer "+token;
      const live=await db.syncQueue.get(item.id!);guard();
      if(!live||exactMacro02ValueIdentity(live)!==exactMacro02ValueIdentity(item))return false;
      const wire=clinicalAttachmentAddWire(item,uid);
      const response=await client.from("anexos_clinicos").upsert(wire,{onConflict:"id",ignoreDuplicates:true}).select(CLINICAL_ATTACHMENT_ACK_COLUMNS).setHeader("Authorization",bearer);
      guard();if(response.error)throw Error("Anexo: criação não confirmada.");
      let rows:unknown=response.data;
      if(response.data?.length===0){
        const existing=await client.from("anexos_clinicos").select(CLINICAL_ATTACHMENT_ACK_COLUMNS).eq("id",scope.id).eq("user_id",uid).eq("person_id",scope.person_id).setHeader("Authorization",bearer);
        guard();if(existing.error)throw Error("Anexo: envio anterior não confirmado.");rows=existing.data;
      }
      assertClinicalAttachmentAddAck(item,uid,rows);
      const verified=await client.auth.getUser(token);guard();
      if(verified.error||verified.data.user?.id!==uid)throw Error("Anexo: conta não confirmada.");
      const current=await client.auth.getSession();guard();
      if(current.error||current.data.session?.user.id!==uid||current.data.session?.access_token!==token)throw Error("Anexo: sessão alterada.");
      return await finalizeClinicalAttachmentAdd({
        assertSession:guard,transaction:run=>db.transaction("rw",[db.anexos_clinicos,db.syncQueue],run),
        readQueue:id=>db.syncQueue.get(id),readAttachment:id=>db.anexos_clinicos.get(id),
        hasOtherQueue:async(key,id)=>!!await db.syncQueue.where("chave").equals(key).filter(q=>q.id!==id).first(),
        markSynced:id=>db.anexos_clinicos.update(id,{synced:true}),deleteQueue:id=>db.syncQueue.delete(id),
      },item,uid,rows);
    }finally{invalid=true;subscription.unsubscribe();}
  };

  const syncAnexoClinico =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const anexo =
        item.payload as unknown as AnexoClinico;

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          requirePersonId(
            anexo.person_id,
            "Anexo clínico",
            anexo.id
          );

          const titulo =
            anexo.titulo?.trim() ||
            anexo.nome?.trim();

          if (
            !titulo
          ) {
            throw new Error(
              "Anexo clínico sem título/nome."
            );
          }

          if (
            !anexo.tipo
          ) {
            throw new Error(
              "Anexo clínico sem tipo."
            );
          }

          if (
            !anexo.url
          ) {
            throw new Error(
              "Anexo clínico sem URL."
            );
          }

          const {
            error,
          } =
            await client
              .from(
                "anexos_clinicos"
              )
              .upsert(
                {
                  id:
                    anexo.id,

                  user_id:
                    anexo.user_id,

                  person_id:
                    anexo.person_id,

                  tratamento_id:
                    anexo.tratamento_id ||
                    null,

                  medicamento_id:
                    anexo.medicamento_id ||
                    null,

                  titulo,

                  tipo:
                    anexo.tipo,

                  url:
                    anexo.url,

                  thumbnail:
                    anexo.thumbnail_url ||
                    null,

                  tags:
                    anexo.tags ||
                    [],

                  created_at:
                    anexo.created_at,

                  updated_at:
                    anexo.updated_at,
                },
                {
                  onConflict:
                    "id",
                }
              );

          if (
            error
          ) {
            throw new Error(
              `Anexos_clinicos upsert error: ${error.message}`
            );
          }

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "anexos_clinicos"
              )
              .delete()
              .eq(
                "id",
                id
              );

          if (
            error
          ) {
            throw new Error(
              `Anexos_clinicos delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em anexos_clinicos: ${item.operation}`
          );
      }
    };

  // ============================================================
  // REGISTROS DE SAÚDE
  // ============================================================

  const syncRegistroSaude =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const reg =
        item.payload as unknown as RegistroSaude;

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          requirePersonId(
            reg.person_id,
            "Registro de saúde",
            reg.id
          );

          const {
            error,
          } =
            await client
              .from(
                "registros_saude"
              )
              .upsert(
                {
                  id:
                    reg.id,

                  user_id:
                    reg.user_id,

                  person_id:
                    reg.person_id,

                  device_id:reg.device_id??null,source:reg.source??"manual",source_record_id:reg.source_record_id??null,inicio_em:reg.inicio_em??null,fim_em:reg.fim_em??null,
                  categoria:
                    reg.categoria,

                  tipo:
                    reg.tipo ||
                    null,

                  nome:
                    reg.nome,

                  intensidade:
                    reg.intensidade !==
                    undefined
                      ? reg.intensidade
                      : null,

                  valor_medicao:
                    reg.valor_medicao ||
                    null,

                  valor_numerico:
                    reg.valor_numerico ??
                    null,

                  unidade_medida:
                    reg.unidade_medida ||
                    null,

                  registro_chave:
                    reg.registro_chave ||
                    null,

                  duracao_minutos:
                    reg.duracao_minutos ??
                    null,

                  contexto:
                    reg.contexto ||
                    null,

                  data:
                    reg.data,

                  horario:
                    reg.horario ||
                    null,

                  observacoes:
                    reg.observacoes ||
                    null,

                  medicamento_id:
                    reg.medicamento_id ||
                    null,

                  tratamento_ids:
                    reg.tratamento_ids ||
                    [],

                  cid_ids:
                    reg.cid_ids ||
                    [],

                  created_at:
                    reg.created_at,

                  updated_at:
                    reg.updated_at,
                },
                {
                  onConflict:
                    "id",
                }
              );

          if (
            error
          ) {
            throw new Error(
              `Registros_saude upsert error: ${error.message}`
            );
          }

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "registros_saude"
              )
              .delete()
              .eq(
                "id",
                id
              );

          if (
            error
          ) {
            throw new Error(
              `Registros_saude delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em registros_saude: ${item.operation}`
          );
      }
    };

  // ============================================================
  // LEMBRETES E METAS DE SAÚDE
  // ============================================================

  // CI360 M2: new clinical facts only. Never UPDATE/DELETE a CareFlow event.
  const syncCareFlowM2 = async (item: SyncQueueItem) => {
    const client = requireSupabase();
    if (item.operation !== 'add') throw new Error('Evento CareFlow imutável: operação não permitida.');
    const p = item.payload;
    const id = requirePayloadId(item);
    const userId = requireUserId(typeof p.user_id === 'string' ? p.user_id : undefined,'CareFlow',id);
    const personId = requirePersonId(typeof p.person_id === 'string' ? p.person_id : undefined,'CareFlow',id);
    const row = {id,user_id:userId,person_id:personId,kind:p.kind,parent_id:p.parent_id||null,related_id:p.related_id||null,payload:p.payload,created_at:p.created_at,updated_at:p.updated_at};
    const {error} = await client.from('careflow_events_m2').insert(row);
    if(!error)return;
    if((error as {code?:string}).code==='23505'){
      const existing=await client.from('careflow_events_m2')
        .select('id,user_id,person_id,kind,parent_id,related_id,payload,created_at,updated_at')
        .eq('id',id).eq('user_id',userId).eq('person_id',personId).maybeSingle();
      const old=existing.data as Record<string,unknown>|null;
      const stable=(value:unknown):unknown=>Array.isArray(value)?value.map(stable):
        value&&typeof value==='object'?Object.fromEntries(Object.entries(value as Record<string,unknown>)
          .sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,stable(v)])):value;
      const equal=(a:unknown,b:unknown)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
      const sameTime=(a:unknown,b:unknown)=>typeof a==='string'&&typeof b==='string'&&
        Number.isFinite(Date.parse(a))&&Date.parse(a)===Date.parse(b);
      if(!existing.error&&old&&old.kind===row.kind&&old.parent_id===row.parent_id&&old.related_id===row.related_id&&
        equal(old.payload,row.payload)&&sameTime(old.created_at,row.created_at)&&sameTime(old.updated_at,row.updated_at))return;
      throw new Error('Conflito de identidade/evento CareFlow: bloqueado para revisão; nada sobrescrito.');
    }
    throw new Error(`CareFlow insert error: ${error.message}`);
  };

  // M1: guards dependency chains even when a parent is deferred in the offline queue.
  const syncClinicalCanonicalM1 = async (item: SyncQueueItem) => {
    const client=requireSupabase();
    const {data,error}=await client.auth.getUser();
    if(error||!data.user)throw Error('M1 requer sessão autenticada.');
    if(!isClinicalExamTableM1(item.table))throw Error('M1: tabela inesperada.');
    for(const dep of clinicalExamDependenciesM1(item)){
      const pending=await db.syncQueue.where('chave').equals(`${dep.table}:${dep.id}`).first();
      if(pending)throw new SyncDependencyDeferredError(`M1 ${item.table} aguarda ${dep.table} sincronizar.`);
    }
    await syncClinicalExamM1(item,data.user.id);
  };

  // CI360 M3 P2: fila offline separada de eventos clínicos. Sem escrita em consulta/dose/estoque.
  const syncNotificationPolicyP2 = async (item: SyncQueueItem) => {
    const client = requireSupabase(), p = item.payload as Record<string,unknown>;
    const id=requirePayloadId(item);
    const uid=requireUserId(typeof p.user_id==='string'?p.user_id:undefined,'Política de aviso',id);
    const pid=requirePersonId(typeof p.person_id==='string'?p.person_id:undefined,'Política de aviso',id);
    if(item.operation==='delete') {
      const {error}=await client.from('notification_policies_p2').delete().eq('id',id).eq('user_id',uid).eq('person_id',pid);
      if(error)throw Error('Política P2 delete: '+error.message);return;
    }
    if(!['consulta','cirurgia','exame','retirada','compra','retorno','checkin'].includes(String(p.event_kind))||
      typeof p.event_id!=='string'||!p.event_id.trim()||p.event_id.length>180||typeof p.enabled!=='boolean'||
      !(p.offsets===null||(Array.isArray(p.offsets)&&p.offsets.length<=4&&p.offsets.every(x=>[10080,2880,1440,180,60,30,15,0].includes(x)))))
      throw Error('Política P2 inválida; a fila será preservada para revisão.');
    const row={id,user_id:uid,person_id:pid,event_kind:p.event_kind,event_id:p.event_id,
      enabled:p.enabled,offsets:p.offsets,custom_at:p.custom_at??null,consent_at:p.consent_at??null,
      checkin_answers:p.checkin_answers??{},created_at:p.created_at,updated_at:p.updated_at};
    const {error}=await client.from('notification_policies_p2').upsert(row,{onConflict:'id'});
    if(error)throw Error('Política P2 upsert: '+error.message);
  };

  const syncHealthReminder = async (item: SyncQueueItem) => {
    const client = requireSupabase();
    const rule = item.payload as Record<string, unknown>;
    if (item.operation === "delete") {
      const id = requirePayloadId(item);
      const userId = requireUserId(typeof rule.user_id === "string" ? rule.user_id : undefined, "Lembrete de saúde", id);
      const { error } = await client.from("health_reminders").delete().eq("id", id).eq("user_id", userId);
      if (error) throw new Error(`Health reminders delete error: ${error.message}`);
      return;
    }
    const id = requirePayloadId(item);
    const personId = requirePersonId(typeof rule.person_id === "string" ? rule.person_id : undefined, "Lembrete de saúde", id);
    const time = typeof rule.time === "string" ? rule.time.slice(0, 5) : "";
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error(`Lembrete ${id} sem horário válido.`);
    const frequency = rule.frequency;
    if (!['daily','weekly','custom'].includes(String(frequency))) throw new Error(`Lembrete ${id} sem frequência válida.`);
    const weekdays = Array.isArray(rule.weekdays) ? [...new Set(rule.weekdays.filter(v => Number.isInteger(v) && Number(v) >= 0 && Number(v) <= 6).map(Number))].sort() : [];
    const { error } = await client.from("health_reminders").upsert({
      id, user_id: rule.user_id, person_id: personId, title: rule.title, body: rule.body || null,
      target_type: rule.target_type, target_route: rule.target_route, time, frequency,
      weekdays, status: rule.status === "paused" ? "paused" : "active",
      careflow_m2: rule.careflow_m2 || null,
      created_at: rule.created_at, updated_at: rule.updated_at,
    }, { onConflict: "id" });
    if (error) throw new Error(`Health reminders upsert error: ${error.message}`);
  };

  const syncHealthSupply = async(item:SyncQueueItem) => {
    const client=requireSupabase(),p=item.payload;
    const id=requirePayloadId(item);
    const uid=requireUserId(typeof p.user_id==="string"?p.user_id:undefined,"Fornecimento",id);
    requirePersonId(typeof p.person_id==="string"?p.person_id:undefined,"Fornecimento",id);
    if(item.operation==="delete") {
      const {error}=await client.from(item.table).delete().eq("id",id).eq("user_id",uid);
      if(error)throw new Error(error.message);return;
    }
    const fields:Record<string,string[]>={
      health_profiles:["birth_date","height_cm","skin_tone"],
      health_devices:["kind","name","color","side","capabilities","active"],
      fornecimentos:["uf","indicacao","catalogo_versao","titulo","origem","status","farmacia_id","medico_id","local_id","protocolo","renovacao_meses","antecedencia_dias","receita_cada_retirada","observacoes"],
      fornecimento_ciclos:["uf_snapshot","indicacao_snapshot","origem_snapshot","motivo","preparar_ate","consulta_id","documentos_pessoais_conferidos","exigencia_local","regra_versao","processo_id","status","inicio","fim","protocolado_em","autorizado_em","observacoes"],
      fornecimento_itens:["catalogo_id","processo_id","ciclo_id","medicamento_id","dosagem","quantidade_mensal"],
      fornecimento_documentos:["processo_id","ciclo_id","document_id","retirada_id","tipo","estado","entregue_em"],
    };
    const payload:Record<string,unknown>={id,user_id:uid,person_id:p.person_id,created_at:p.created_at,updated_at:p.updated_at};
    for(const field of fields[item.table]||[])payload[field]=p[field]??(field==="documentos_pessoais_conferidos"?false:null);
    const {data,error}=await client.from(item.table).upsert(payload,{onConflict:"id"}).select("id,updated_at");
    if(error)throw new Error(error.message);
    if(!data?.some(x=>x.id===id&&Date.parse(x.updated_at)===Date.parse(String(p.updated_at))))throw new Error("Fornecimento não confirmado na versão enviada.");
  };

  const syncHealthGoal = async (item: SyncQueueItem) => {
    const client = requireSupabase();
    const goal = item.payload as Record<string, unknown>;
    if (item.operation === "delete") {
      const id = requirePayloadId(item);
      const userId = requireUserId(typeof goal.user_id === "string" ? goal.user_id : undefined, "Meta de saúde", id);
      const { error } = await client.from("health_goals").delete().eq("id", id).eq("user_id", userId);
      if (error) throw new Error(`Health goals delete error: ${error.message}`);
      return;
    }
    const id = requirePayloadId(item);
    const personId = requirePersonId(typeof goal.person_id === "string" ? goal.person_id : undefined, "Meta de saúde", id);
    const target = Number(goal.target_value);
    if (goal.goal_type !== "hydration_ml" || goal.unit !== "ml" || !Number.isFinite(target) || target <= 0) throw new Error(`Meta de saúde ${id} inválida.`);
    const { error } = await client.from("health_goals").upsert({
      id, user_id: goal.user_id, person_id: personId, goal_type: "hydration_ml",
      target_value: target, unit: "ml", created_at: goal.created_at, updated_at: goal.updated_at,
    }, { onConflict: "id" });
    if (error) throw new Error(`Health goals upsert error: ${error.message}`);
  };

  // ============================================================
  // VAULTS
  // ============================================================

  const syncVault =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const vault =
        item.payload as unknown as Vault;

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          if (
            !vault.person_id
          ) {
            throw new Error(
              `Vault ${vault.id} sem person_id.`
            );
          }

          const {
            error,
          } =
            await client
              .from(
                "vaults"
              )
              .upsert(
                {
                  id:
                    vault.id,

                  user_id:
                    vault.user_id,

                  person_id:
                    vault.person_id,

                  name:
                    vault.name,

                  description:
                    vault.description ||
                    null,

                  icon:
                    vault.icon,

                  color:
                    vault.color,

                  created_at:
                    vault.created_at,

                  updated_at:
                    vault.updated_at,
                },
                {
                  onConflict:
                    "id",
                }
              );

          if (
            error
          ) {
            throw new Error(
              `Vaults upsert error: ${error.message}`
            );
          }

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "vaults"
              )
              .delete()
              .eq(
                "id",
                id
              );

          if (
            error
          ) {
            throw new Error(
              `Vaults delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em vaults: ${item.operation}`
          );
      }
    };

  // ============================================================
  // VAULT MEMBERS
  // ============================================================

  const syncVaultMember =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const member =
        item.payload as unknown as VaultMember;

      const rawStatus =
        String(
          member.status
        );

      const normalizedStatus =
        rawStatus ===
        "rejected"
          ? "declined"
          : rawStatus;

      if (
        normalizedStatus !==
          "pending" &&
        normalizedStatus !==
          "accepted" &&
        normalizedStatus !==
          "declined"
      ) {
        throw new Error(
          `Status inválido em VaultMember ${member.id}: ${normalizedStatus}`
        );
      }

      if (
        normalizedStatus ===
        "accepted"
      ) {
        if (
          !member.user_id
        ) {
          throw new Error(
            `VaultMember ${member.id} aceito sem user_id.`
          );
        }

        if (
          !member.person_id
        ) {
          throw new Error(
            `VaultMember ${member.id} aceito sem person_id.`
          );
        }
      }

      switch (
        item.operation
      ) {
        case "add": {
          if (
            !member.id
          ) {
            throw new Error(
              "VaultMember sem id."
            );
          }

          const {
            data:
              insertedRows,
            error,
          } =
            await client
              .from(
                "vault_members"
              )
              .upsert(
                {
                  id:
                    member.id,

                  vault_id:
                    member.vault_id,

                  user_id:
                    member.user_id ||
                    null,

                  person_id:
                    member.person_id ||
                    null,

                  email:
                    member.email,

                  name:
                    member.name ||
                    null,

                  permission:
                    member.permission,

                  invited_by:
                    member.invited_by,

                  status:
                    normalizedStatus,

                  invited_at:
                    member.invited_at,

                  updated_at:
                    member.updated_at,
                },
                {
                  onConflict:
                    "id",
                }
              )
              .select(
                "id"
              );

          if (
            error
          ) {
            throw new Error(
              `Vault_members insert error: ${error.message}`
            );
          }

          if (
            !insertedRows ||
            insertedRows.length ===
              0
          ) {
            throw new Error(
              `Vault_members add não retornou registro: ${member.id}`
            );
          }

          break;
        }

        case "update": {
          if (
            !member.id
          ) {
            throw new Error(
              "VaultMember sem id."
            );
          }

          const {
            data:
              updatedRows,
            error,
          } =
            await client
              .from(
                "vault_members"
              )
              .update({
                user_id:
                  member.user_id ||
                  null,

                person_id:
                  member.person_id ||
                  null,

                email:
                  member.email,

                name:
                  member.name ||
                  null,

                permission:
                  member.permission,

                status:
                  normalizedStatus,

                updated_at:
                  member.updated_at,
              })
              .eq(
                "id",
                member.id
              )
              .select(
                "id"
              );

          if (
            error
          ) {
            throw new Error(
              `Vault_members update error: ${error.message}`
            );
          }

          if (
            !updatedRows ||
            updatedRows.length ===
              0
          ) {
            throw new Error(
              `Vault_members update não alterou nenhuma linha: ${member.id}`
            );
          }

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "vault_members"
              )
              .delete()
              .eq(
                "id",
                id
              );

          if (
            error
          ) {
            throw new Error(
              `Vault_members delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em vaultMembers: ${item.operation}`
          );
      }
    };

  // ============================================================
  // CREDENTIALS
  // ============================================================

  const syncCredential =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const credential =
        item.payload as unknown as Credential;

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          if (
            !credential.person_id
          ) {
            throw new Error(
              `Credential ${credential.id} sem person_id.`
            );
          }

          const remoteCredential =
                {
                  id:
                    credential.id,

                  user_id:
                    credential.user_id,

                  person_id:
                    credential.person_id,

                  vault_id:
                    credential.vault_id ||
                    null,

                  title:
                    credential.title,

                  username:
                    credential.username ||
                    null,

                  password_encrypted:
                    credential.password_encrypted,

                  url:
                    credential.url ||
                    null,

                  notes:
                    credential.notes ||
                    null,

                  category:
                    credential.category,

                  history:
                    credential.password_history ||
                    [],

                  created_at:
                    credential.created_at,

                  updated_at:
                    credential.updated_at,
                };

          let { error } =
            await client
              .from("credentials")
              .upsert(
                remoteCredential,
                {
                  onConflict:
                    "id",
                }
              );

          if (error && /history.*schema cache|column.*history/i.test(error.message)) {
            const { history: _localHistory, ...compatibleCredential } = remoteCredential;
            const fallback = await client
              .from("credentials")
              .upsert(compatibleCredential, { onConflict: "id" });
            error = fallback.error;
          }

          if (
            error
          ) {
            throw new Error(
              `Credentials upsert error: ${error.message}`
            );
          }

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "credentials"
              )
              .delete()
              .eq(
                "id",
                id
              );

          if (
            error
          ) {
            throw new Error(
              `Credentials delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em credentials: ${item.operation}`
          );
      }
    };

  // ============================================================
  // SETTINGS
  // ============================================================

  const syncSettings =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const settings =
        item.payload as unknown as AppSettings;

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          if (!settings.user_id) {
            throw new Error("Settings sync error: user_id ausente.");
          }

          const updatedAt =
            settings.updated_at || new Date().toISOString();

          const { data: remoteRows, error: lookupError } =
            await client
              .from("settings")
              .select("*")
              .eq("user_id", settings.user_id);

          if (lookupError) {
            throw new Error(`Settings lookup error: ${lookupError.message}`);
          }

          const remoteCandidates=(remoteRows??[]) as AppSettings[];
          if(remoteCandidates.some(row=>row.user_id!==settings.user_id||!row.id))throw Error("Settings lookup scope mismatch.");
          // Normal case is one remote UUID. Legacy duplicates are preserved, not
          // deleted or treated as a separate authority. All clients choose the same write target.
          const remoteSetting=[...remoteCandidates].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)[0];
          const remoteId = remoteSetting?.id || settings.id;

          /* VAULT_BRAIN_V5_SETTINGS_SYNC_R2: campo ausente preserva remoto. */
          const rows = await db.settings.where("user_id").equals(settings.user_id).toArray();
          const remote=remoteSetting;
          const candidates=[...rows,...remoteCandidates];
          const settingsPayload: Record<string, unknown> = { updated_at: updatedAt };

          if (Object.prototype.hasOwnProperty.call(settings, "default_person_id")) {
            const preference=selectDefaultPersonSettings(candidates,settings.user_id)??settings;
            settingsPayload.default_person_id = preference.default_person_id ?? null;
            if(validDefaultPersonRevision(preference.default_person_revision))settingsPayload.default_person_revision=preference.default_person_revision;
          }

          Object.assign(settingsPayload,buildSettingsLedgerPatch(settings,rows,remoteCandidates,remoteSetting));

          // Compare-and-swap the shared row so a concurrent device cannot erase
          // ledger/selection evidence between read and PATCH. A conflict stays queued.
          const write = remoteSetting?.id
            ? client.from("settings").update(settingsPayload).eq("id",remoteSetting.id).eq("user_id",settings.user_id)
            : null;
          const { data: confirmed, error } = write
            ? await (remote?.updated_at ? write.eq("updated_at",remote.updated_at) : write.is("updated_at",null)).select("*")
            : await client.from("settings").insert({id:settings.id,user_id:settings.user_id,...settingsPayload}).select("*");

          if (error) {
            throw new Error(`Settings sync error: ${error.message}`);
          }

          if(!Array.isArray(confirmed)||confirmed.length!==1||confirmed[0].user_id!==settings.user_id||confirmed[0].id!==remoteId)
            throw Error("Settings sync conflict: confirmação ausente; intenção preservada para nova tentativa.");
          if(Array.isArray(settingsPayload.home_context_preferences)){
            const receipt=confirmed[0].home_context_preferences;
            if(!homePreferencesAcknowledged(settingsPayload.home_context_preferences,receipt))
              throw Error("Settings sync conflict: preferência Home não confirmada.");
          }
          if(Array.isArray(settingsPayload.experience_preferences)&&!experiencePreferencesAcknowledged(settingsPayload.experience_preferences,confirmed[0].experience_preferences)) throw Error("Settings sync conflict: preferência de experiência não confirmada.");
          if(Array.isArray(settingsPayload.notification_inbox)&&!inboxReceiptContains(settingsPayload.notification_inbox as InboxCommunication[],confirmed[0].notification_inbox,settings.user_id)) throw Error("Settings sync conflict: comunicação não confirmada.");
          // Adopt the confirmed preference/ledger independently of the generic row clock.
          await db.transaction("rw",[db.settings,db.syncQueue],async()=>{
            const local=await db.settings.get(remoteId);
            const pending=Boolean(local&&local.synced===false);
            const merged=mergeIncomingSettings(local,confirmed[0] as AppSettings,settings.user_id,pending);
            if(JSON.stringify(local)!==JSON.stringify(merged))await db.settings.put(merged);
          });

          // Keep historical aliases intact; the scoped projection reconciles them.

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "settings"
              )
              .delete()
              .eq(
                "id",
                id
              )
              .eq("user_id",requireUserId(settings.user_id,"Settings",id));

          if (
            error
          ) {
            throw new Error(
              `Settings delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em settings: ${item.operation}`
          );
      }
    };

  // ============================================================
  // CARTÕES
  // ============================================================

  const syncCard =
    async (
      item:
        SyncQueueItem
    ) => {
      const client =
        requireSupabase();

      const card =
        item.payload as unknown as BankCard;

      switch (
        item.operation
      ) {
        case "add":
        case "update": {
          if (
            !card.person_id
          ) {
            throw new Error(
              `Card ${card.id} sem person_id.`
            );
          }

          const {
            error,
          } =
            await client
              .from(
                "cards"
              )
              .upsert(
                {
                  id:
                    card.id,

                  user_id:
                    card.user_id,

                  person_id:
                    card.person_id,

                  title:
                    card.title,

                  bank_name:
                    card.bank_name,

                  type:
                    card.type,

                  card_number_encrypted:
                    card.card_number_encrypted ||
                    null,

                  card_holder:
                    card.card_holder ||
                    null,

                  brand:
                    card.brand ||
                    null,

                  expiry_date:
                    card.expiry_date ||
                    null,

                  cvv_encrypted:
                    card.cvv_encrypted ||
                    null,

                  agency:
                    card.agency ||
                    null,

                  account:
                    card.account ||
                    null,

                  notes:
                    card.notes ||
                    null,

                  created_at:
                    card.created_at,

                  updated_at:
                    card.updated_at,
                },
                {
                  onConflict:
                    "id",
                }
              );

          if (
            error
          ) {
            throw new Error(
              `Cards upsert error: ${error.message}`
            );
          }

          break;
        }

        case "delete": {
          const id =
            requirePayloadId(
              item
            );

          const {
            error,
          } =
            await client
              .from(
                "cards"
              )
              .delete()
              .eq(
                "id",
                id
              );

          if (
            error
          ) {
            throw new Error(
              `Cards delete error: ${error.message}`
            );
          }

          break;
        }

        default:
          throw new Error(
            `Operação não suportada em cards: ${item.operation}`
          );
      }
    };

  // ============================================================
  // MARCAR LOCAL COMO SINCRONIZADO
  // ============================================================

  const markLocalAsSynced =
    async (
      item:
        SyncQueueItem
    ) => {
      if (
        item.operation ===
        "delete"
      ) {
        return;
      }

      const payload =
        item.payload as unknown as {
          id?: string;
          updated_at?: string;
        };

      if (
        !payload.id
      ) {
        return;
      }

      const expectedUpdatedAt =
        payload.updated_at;

      switch (
        item.table
      ) {
        case "persons":
          await markRecordSyncedIfCurrent(
            db.persons,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "a1_treatment_phases":
          await markRecordSyncedIfCurrent(db.a1_treatment_phases,payload.id,expectedUpdatedAt);break;
        case "a1_prescription_links":
          await markRecordSyncedIfCurrent(db.a1_prescription_links,payload.id,expectedUpdatedAt);break;
        case "a1_supply_locations":
          await markRecordSyncedIfCurrent(db.a1_supply_locations,payload.id,expectedUpdatedAt);break;
        case "medicos":
          await markRecordSyncedIfCurrent(
            db.medicos,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "farmacias":
          await markRecordSyncedIfCurrent(
            db.farmacias,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "hospitais":
          await markRecordSyncedIfCurrent(
            db.hospitais,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "locais":
          await markRecordSyncedIfCurrent(
            db.locais,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "instituicoes":
          await markRecordSyncedIfCurrent(
            db.instituicoes,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "cids":
          await markRecordSyncedIfCurrent(
            db.cids,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "documents":
          throw Error('Documento exige confirmação específica de conteúdo.');

        case "tratamentos":
          await markRecordSyncedIfCurrent(
            db.tratamentos,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "medicamentos":
          await markRecordSyncedIfCurrent(
            db.medicamentos,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "exames":
          await markRecordSyncedIfCurrent(
            db.exames,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "consultas":
          await markRecordSyncedIfCurrent(
            db.consultas,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "cirurgias":
          await markRecordSyncedIfCurrent(
            db.cirurgias,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "renovacoes":
          await markRecordSyncedIfCurrent(
            db.renovacoes,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "retiradas":
          await markRecordSyncedIfCurrent(
            db.retiradas,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "doseLogs":
          await markRecordSyncedIfCurrent(
            db.doseLogs,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "anexos_clinicos":
          await markRecordSyncedIfCurrent(
            db.anexos_clinicos,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "registros_saude":
          await markRecordSyncedIfCurrent(
            db.registros_saude,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "careflow_events_m2":
          await markRecordSyncedIfCurrent(db.careflow_events_m2, payload.id, expectedUpdatedAt);
          break;

        case "notification_policies_p2":
          await markRecordSyncedIfCurrent(db.notification_policies_p2,payload.id,expectedUpdatedAt);
          break;
        case "exam_orders": await markRecordSyncedIfCurrent(db.exam_orders,payload.id,expectedUpdatedAt); break;
        case "exam_order_items": await markRecordSyncedIfCurrent(db.exam_order_items,payload.id,expectedUpdatedAt); break;
        case "exam_sessions": await markRecordSyncedIfCurrent(db.exam_sessions,payload.id,expectedUpdatedAt); break;
        case "exam_session_items": await markRecordSyncedIfCurrent(db.exam_session_items,payload.id,expectedUpdatedAt); break;
        case "clinical_assets": await markRecordSyncedIfCurrent(db.clinical_assets,payload.id,expectedUpdatedAt); break;
        case "clinical_asset_links": await markRecordSyncedIfCurrent(db.clinical_asset_links,payload.id,expectedUpdatedAt); break;
        case "consultation_exam_order_links": await markRecordSyncedIfCurrent(db.consultation_exam_order_links,payload.id,expectedUpdatedAt); break;
        case "surgery_consultation_links_m4": await markRecordSyncedIfCurrent(db.surgery_consultation_links_m4,payload.id,expectedUpdatedAt); break;
        case "rehab_programs_m5": await markRecordSyncedIfCurrent(db.rehab_programs_m5,payload.id,expectedUpdatedAt); break;
        case "rehab_program_team_m5": await markRecordSyncedIfCurrent(db.rehab_program_team_m5,payload.id,expectedUpdatedAt); break;
        case "rehab_sessions_m5": await markRecordSyncedIfCurrent(db.rehab_sessions_m5,payload.id,expectedUpdatedAt); break;
        case "rehab_session_team_m5": await markRecordSyncedIfCurrent(db.rehab_session_team_m5,payload.id,expectedUpdatedAt); break;
        case "rehab_origin_links_m5": await markRecordSyncedIfCurrent(db.rehab_origin_links_m5,payload.id,expectedUpdatedAt); break;
        case "rehab_session_events_m5": await markRecordSyncedIfCurrent(db.rehab_session_events_m5,payload.id,expectedUpdatedAt); break;
        case "rehab_milestones_m5": await markRecordSyncedIfCurrent(db.rehab_milestones_m5,payload.id,expectedUpdatedAt); break;
        case "hospitalizations_a5": await markRecordSyncedIfCurrent(db.hospitalizations_a5,payload.id,expectedUpdatedAt); break;
        case "hospitalization_stays_a5": await markRecordSyncedIfCurrent(db.hospitalization_stays_a5,payload.id,expectedUpdatedAt); break;
        case "hospitalization_team_a5": await markRecordSyncedIfCurrent(db.hospitalization_team_a5,payload.id,expectedUpdatedAt); break;
        case "hospitalization_events_a5": await markRecordSyncedIfCurrent(db.hospitalization_events_a5,payload.id,expectedUpdatedAt); break;
        case "hospitalization_relations_a5": await markRecordSyncedIfCurrent(db.hospitalization_relations_a5,payload.id,expectedUpdatedAt); break;
        case "hospitalization_discharge_a5": await markRecordSyncedIfCurrent(db.hospitalization_discharge_a5,payload.id,expectedUpdatedAt); break;
        case "surgery_journey_events_a7": await markRecordSyncedIfCurrent(db.surgery_journey_events_a7,payload.id,expectedUpdatedAt); break;
        case "surgery_team_a7": await markRecordSyncedIfCurrent(db.surgery_team_a7,payload.id,expectedUpdatedAt); break;
        case "vaccination_courses_a8": await markRecordSyncedIfCurrent(db.vaccination_courses_a8,payload.id,expectedUpdatedAt); break;
        case "vaccination_events_a8": await markRecordSyncedIfCurrent(db.vaccination_events_a8,payload.id,expectedUpdatedAt); break;
        case "procedure_events_a9": await markRecordSyncedIfCurrent(db.procedure_events_a9,payload.id,expectedUpdatedAt); break;
        case "sensitivity_events_a9": await markRecordSyncedIfCurrent(db.sensitivity_events_a9,payload.id,expectedUpdatedAt); break;
        case "surgical_intents_a7m5": await markRecordSyncedIfCurrent(db.surgical_intents_a7m5,payload.id,expectedUpdatedAt); break;
        case "surgery_evidence_links_a7m5": await markRecordSyncedIfCurrent(db.surgery_evidence_links_a7m5,payload.id,expectedUpdatedAt); break;
        case "health_reminders":
          await markRecordSyncedIfCurrent(db.health_reminders, payload.id, expectedUpdatedAt);
          break;

        case "health_profiles":
          await markRecordSyncedIfCurrent(db.health_profiles,payload.id,expectedUpdatedAt);return;
        case "health_devices":
          await markRecordSyncedIfCurrent(db.health_devices,payload.id,expectedUpdatedAt);return;
        case "fornecimentos":
          await markRecordSyncedIfCurrent(db.fornecimentos, payload.id, expectedUpdatedAt); return;
        case "fornecimento_ciclos":
          await markRecordSyncedIfCurrent(db.fornecimento_ciclos, payload.id, expectedUpdatedAt); return;
        case "fornecimento_itens":
          await markRecordSyncedIfCurrent(db.fornecimento_itens, payload.id, expectedUpdatedAt); return;
        case "fornecimento_documentos":
          await markRecordSyncedIfCurrent(db.fornecimento_documentos, payload.id, expectedUpdatedAt); return;
        case "health_goals":
          await markRecordSyncedIfCurrent(db.health_goals, payload.id, expectedUpdatedAt);
          break;

        case "vaults":
          await markRecordSyncedIfCurrent(
            db.vaults,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "vaultMembers":
          await markRecordSyncedIfCurrent(
            db.vaultMembers,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "credentials":
          await markRecordSyncedIfCurrent(
            db.credentials,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "cards":
          await markRecordSyncedIfCurrent(
            db.bankCards,
            payload.id,
            expectedUpdatedAt
          );
          break;

        case "settings":
          await markRecordSyncedIfCurrent(
            db.settings,
            payload.id,
            expectedUpdatedAt
          );
          break;

        default:
          break;
      }
    };

  // ============================================================
  // FINALIZAÇÃO SEGURA
  // ============================================================

  const finalizeQueueItem =
    async (
      item:
        SyncQueueItem,
      atomicAck?:AtomicAck|void
    ): Promise<boolean> => {
      if(isMacro02Atomic(item)){if(!atomicAck)throw Error('Confirmação acoplada ausente; preserve a fila.');return finalizeMacro02Atomic(item,atomicAck);}
      if(vitalTable(item.table))return finalizeCanonicalVital(item);
      if(item.table==="tratamento_visual_identity")return finalizeTreatmentVisualIntentR03(item);
      if (
        !item.id
      ) {
        return false;
      }

      const atual =
        await db.syncQueue.get(
          item.id
        );

      if (
        !atual
      ) {
        return false;
      }

      if (
        atual.updated_at !==
        item.updated_at
      ) {
        return false;
      }

      if (
        atual.operation !==
        item.operation
      ) {
        return false;
      }

      await db.syncQueue.delete(
        item.id
      );

      const novaOperacao =
        await db.syncQueue
          .where(
            "chave"
          )
          .equals(
            item.chave
          )
          .first();

      if (
        novaOperacao
      ) {
        return false;
      }

      await markLocalAsSynced(
        item
      );

      return true;
    };

  // ============================================================
  // PROCESSAMENTO DE UM ITEM
  // ============================================================

  const syncItem =
    async (
      item:
        SyncQueueItem
    ) => {
      if(item.payload.macro02_compound!==undefined)throw Error('Macro02: envelope composto exige o escritor e recibo integral R6.');
      if(item.payload.macro02_metadata!==undefined)throw Error('Macro02: metadados R3 aguardam escritor certificado.');
      if(isMacro02Atomic(item)&&item.table!=='doseLogs'){const client=requireSupabase();const {data,error}=await client.auth.getUser();if(error||!data.user)throw Error('Macro02: sessão não confirmada.');return sendMacro02Atomic(item,data.user.id);}
      if(vitalTable(item.table)){
        const client=requireSupabase();const {data,error}=await client.auth.getUser();
        if(error||!data.user)throw Error('Vital: autenticação obrigatória.');
        const pending=await pendingCanonicalVitalDependency(item);
        if(pending)throw new SyncDependencyDeferredError('Vital: aguardando dependência '+pending);
        await syncCanonicalVital(item,data.user.id);return;
      }
      switch (
        item.table
      ) {
        case "persons":
          await syncPerson(
            item
          );
          return;

        case "settings":
          await syncSettings(
            item
          );
          return;

        case "a1_treatment_phases": case "a1_prescription_links": case "a1_supply_locations":
          await syncClinicalA1Ledger(item);return;
        case "medicos":
          await syncMedico(
            item
          );
          return;

        case "farmacias":
          await syncFarmacia(
            item
          );
          return;

        case "hospitais":
          await syncHospital(
            item
          );
          return;

        case "locais":
          await syncLocal(
            item
          );
          return;

        case "instituicoes":
          await syncInstituicao(
            item
          );
          return;

        case "cids":
          await syncCid(
            item
          );
          return;

        case "vaults":
          await syncVault(
            item
          );
          return;

        case "vaultMembers":
          await syncVaultMember(
            item
          );
          return;

        case "documents":
          throw Error('Documento exige confirmação específica de conteúdo e sessão.');

        case "tratamento_visual_identity":
          {
          const parent=await db.syncQueue.where('chave').equals(`tratamentos:${item.payload.id}`).first();
          if(parent?.operation==='add')throw new SyncDependencyDeferredError('Identidade visual aguarda criação do tratamento.');
          return syncTreatmentVisualIntentR03(item,requireSupabase());
          }
        case "tratamentos":
          await syncTratamento(
            item
          );
          return;

        case "medicamentos":
          await syncMedicamento(
            item
          );
          return;

        case "exames":
          await syncExame(
            item
          );
          return;

        case "consultas":
          await syncConsulta(
            item
          );
          return;

        case "cirurgias":
          await syncCirurgia(
            item
          );
          return;

        case "renovacoes":
          await syncRenovacao(
            item
          );
          return;

        case "retiradas":
          await syncRetirada(item);
          return;

        case "doseLogs":
          return syncDoseLog(item);

        case "anexos_clinicos":
          await syncAnexoClinico(
            item
          );
          return;

        case "registros_saude":
          await syncRegistroSaude(
            item
          );
          return;

        case 'surgical_intents_a7m5': case 'surgery_evidence_links_a7m5': {
          const client=requireSupabase();const {data,error}=await client.auth.getUser();
          if(error||!data.user)throw Error('A7/M5: sessão autenticada obrigatória');
          const pending=await pendingContinuityDependencyA7M5(item,async(table,id)=>Boolean(await db.syncQueue.where('chave').equals(`${table}:${id}`).first()));
          if(pending)throw new SyncDependencyDeferredError('A7/M5: vínculo pendente '+pending);
          await syncContinuityA7M5(item,data.user.id);return;
        }
        case 'procedure_events_a9': case 'sensitivity_events_a9': {
          const client=requireSupabase();const {data,error}=await client.auth.getUser();
          if(error||!data.user)throw Error('A9: sessão autenticada obrigatória.');
          const pending=await pendingA9Dependency(item,async(table,id)=>Boolean(await db.syncQueue.where('chave').equals(`${table}:${id}`).first()));
          if(pending)throw new SyncDependencyDeferredError('A9: aguardando vínculo '+pending);
          await syncA9(item,data.user.id);return;
        }
        case 'vaccination_courses_a8': case 'vaccination_events_a8': {
          const client=requireSupabase();const {data,error}=await client.auth.getUser();
          if(error||!data.user)throw Error('A8: sessão autenticada obrigatória.');
          const pending=await pendingVaccinationA8Dependency(item,async(table,id)=>Boolean(await db.syncQueue.where('chave').equals(`${table}:${id}`).first()));
          if(pending)throw new SyncDependencyDeferredError('A8: aguardando vínculo pendente '+pending);
          await syncVaccinationA8(item,data.user.id);return;
        }
        case 'surgery_journey_events_a7': case 'surgery_team_a7': {
          const client=requireSupabase();const {data,error}=await client.auth.getUser();
          if(error||!data.user)throw Error('A7: sessão autenticada obrigatória.');
          const pending=await pendingSurgeryA7Dependency(item,async(table,id)=>Boolean(await db.syncQueue.where('chave').equals(`${table}:${id}`).first()));
          if(pending)throw new SyncDependencyDeferredError('A7: aguardando vínculo original '+pending);
          await syncSurgeryA7(item,data.user.id);return;
        }
        case 'hospitalizations_a5': case 'hospitalization_stays_a5': case 'hospitalization_team_a5':
        case 'hospitalization_events_a5': case 'hospitalization_relations_a5': case 'hospitalization_discharge_a5': {
          const client=requireSupabase();const {data,error}=await client.auth.getUser();
          if(error||!data.user)throw Error('A5: conta autenticada obrigatória.');
          const pending=await pendingA5Dependency(item,async(table,id)=>Boolean(await db.syncQueue.where('chave').equals(`${table}:${id}`).first()));
          if(pending)throw new SyncDependencyDeferredError('A5: aguardando vínculo local pendente '+pending);
          await syncHospitalizationA5(item,data.user.id);return;
        }
        case 'rehab_programs_m5': case 'rehab_program_team_m5': case 'rehab_sessions_m5':
        case 'rehab_session_team_m5': case 'rehab_origin_links_m5': case 'rehab_session_events_m5': case 'rehab_milestones_m5': {
          const client=requireSupabase();const {data,error}=await client.auth.getUser();
          if(error||!data.user)throw Error('M5 REAB: sessão autenticada obrigatória.');
          const key=item.table as RehabTableM5;
          if(!REHAB_ALL_TABLES_M5.includes(key))throw Error('M5 REAB: tabela desconhecida.');
          const p=item.payload;
          const deps:keyof typeof db = key==='rehab_program_team_m5'?'rehab_programs_m5':key==='rehab_sessions_m5'?'rehab_programs_m5':
            key==='rehab_session_team_m5'?'rehab_sessions_m5':key==='rehab_origin_links_m5'?'rehab_programs_m5':
            key==='rehab_session_events_m5'?'rehab_sessions_m5':key==='rehab_milestones_m5'?'rehab_programs_m5':'rehab_programs_m5';
          const parent=deps==='rehab_programs_m5'?p.program_id:p.session_id;
          if(parent&&typeof parent==='string'&&await db.syncQueue.where('chave').equals(`${deps}:${parent}`).first())
            throw new SyncDependencyDeferredError('M5 REAB: aguardar origem pendente.');
          if(key==='rehab_session_team_m5'&&typeof p.program_team_id==='string'&&
             await db.syncQueue.where('chave').equals(`rehab_program_team_m5:${p.program_team_id}`).first())
             throw new SyncDependencyDeferredError('M5 REAB: aguardar equipe pendente.');
          if(key==='rehab_milestones_m5'){
            for(const [field,table] of [['session_id','rehab_sessions_m5'],['professional_id','medicos'],
              ['consultation_id','consultas'],['exam_order_id','exam_orders']] as const){
              const ident=p[field];if(typeof ident==='string'&&await db.syncQueue.where('chave').equals(`${table}:${ident}`).first())
                throw new SyncDependencyDeferredError('M5: aguardar vínculo clínico pendente.');
            }
          }
          if(key==='rehab_origin_links_m5'){
            const target=p.origin_type==='consulta'?'consultas':p.origin_type==='cirurgia'?'cirurgias':p.origin_type==='tratamento'?'tratamentos':null;
            if(target&&typeof p.origin_id==='string'&&await db.syncQueue.where('chave').equals(`${target}:${p.origin_id}`).first())
              throw new SyncDependencyDeferredError('M5 REAB: aguardar origem clínica.');
          }
          await syncRehabM5(item,data.user.id);return;
        }
        case 'surgery_consultation_links_m4': {
          const client=requireSupabase();const {data,error}=await client.auth.getUser();
          if(error||!data.user)throw Error('M4 P2 requer sessão autenticada.');
          for(const table of ['cirurgias','consultas'] as const){
            const id=table==='cirurgias'?item.payload.cirurgia_id:item.payload.consulta_id;
            if(typeof id!=='string'||await db.syncQueue.where('chave').equals(`${table}:${id}`).first())
              throw new SyncDependencyDeferredError(`M4 P2 aguarda ${table} ser sincronizada.`);
          }
          await syncSurgeryConsultationLinkM4P2(item,data.user.id);return;
        }
        case "careflow_events_m2":
          await syncCareFlowM2(item);
          return;
        case "exam_orders": case "exam_order_items": case "exam_sessions": case "exam_session_items":
        case "clinical_assets": case "clinical_asset_links": case "consultation_exam_order_links":
          await syncClinicalCanonicalM1(item);
          return;

        case "notification_policies_p2":
          await syncNotificationPolicyP2(item);
          return;
        case "health_reminders":
          await syncHealthReminder(item);
          return;

        case "health_profiles":
        case "health_devices":
        case "fornecimentos":
        case "fornecimento_ciclos":
        case "fornecimento_itens":
        case "fornecimento_documentos":
          await syncHealthSupply(item); return;
        case "health_goals":
          await syncHealthGoal(item);
          return;

        case "credentials":
          await syncCredential(
            item
          );
          return;

        case "cards":
          await syncCard(
            item
          );
          return;

        default:
          throw new Error(
            `Tabela não suportada no sync: ${item.table}`
          );
      }
    };

  // ============================================================
  // PROCESSAMENTO DA FILA
  // ============================================================

  const processQueue =
    useCallback(
      async (options?:{independentOwner:string}): Promise<SyncProcessResult> => {
        const independentOwner=options?.independentOwner;
        if (
          !isOnline ||
          (
            typeof navigator !==
              "undefined" &&
            !navigator.onLine
          )
        ) {
          return emptySyncResult({
            offline:
              true,
          });
        }

        if (
          globalProcessingPromise
        ) {
          // A restricted pass cannot join or claim another pass's receipts.
          if(independentOwner)return emptySyncResult({fatalError:"Envio independente aguardando a fila em andamento."});
          pendingFollowUpPush = true;
          return globalProcessingPromise;
        }

        const execution =
          async (): Promise<SyncProcessResult> => {
            const result =
              emptySyncResult(independentOwner?{fatalError:"Leitura da nuvem incompleta; somente envios independentes conferidos."}:{});

            if (
              typeof window !==
              "undefined"
            ) {
              window.dispatchEvent(
                new Event(
                  "sync:start"
                )
              );
            }

            setIsProcessing(
              true
            );

            try {
              const client =
                requireSupabase();

              const {
                data: {
                  user:
                    authenticatedUser,
                },
                error:
                  authError,
              } =
                await client.auth.getUser();

              if (
                authError
              ) {
                throw new Error(
                  `Falha ao validar sessão antes do sync: ${authError.message}`
                );
              }

              if (
                !authenticatedUser
              ) {
                addLog(
                  "Sincronização aguardando autenticação.",
                  "info"
                );

                return result;
              }

              if(independentOwner&&authenticatedUser.id!==independentOwner)throw Error("Conta alterada durante a sincronização.");

              // A previous client may have exhausted retries after the server
              // contained its obsolete ledger writer. Rearm only that exact
              // receipt for the authenticated account, preserving the payload.
              // LF-P01/LF-S01: Use the `table` index first and only open a write
              // transaction when there is actually an obsolete settings item.
              if(!independentOwner){
                const blocked=await db.syncQueue.where("table").equals("settings").filter(item=>canReplayObsoleteSettingsWriter(item,authenticatedUser.id)).toArray();
                if(blocked.length>0){
                  await db.transaction("rw",db.syncQueue,async()=>{
                    for(const item of blocked) if(item.id) await db.syncQueue.update(item.id,resetSyncFailure(item));
                  });
                }
              }

              // One bounded receipt-only pass for previously blocked/failed
              // protected intentions. Never reset their retry budget.
              const recoveryChecked=new Set<string>();
              if(!independentOwner){
                const blockedAuthority=(await readMacro02AuthorityQueue()).filter(row=>row.payload?.user_id===authenticatedUser.id&&(row.eligibility_block==='authority'||row.failed));
                if(blockedAuthority.length){
                  const {readMacro02EnrollmentR5}=await import('@/lib/sync/macro02-enrollment-r5');
                  const enrollment=await readMacro02EnrollmentR5(authenticatedUser.id).catch(()=>null);
                  if(enrollment?.state==='premium'){
                    const {recoverBlockedReceiptR9}=await import('@/lib/sync/persistent-authority-recovery-r9');
                    for(const row of blockedAuthority.slice(0,8)){
                      if(!row.id)continue;recoveryChecked.add(row.id);
                      if(await recoverBlockedReceiptR9(row,authenticatedUser.id,enrollment)){result.succeeded++;result.processed++;}
                    }
                  }
                }
              }

              const queue =
                await db.syncQueue
                  .toCollection()
                  .filter(
                    (
                      item
                    ) =>
                      getSyncQueueRetryState(item) === "ready" &&
                      (!independentOwner||incompletePullCandidateR5(item,independentOwner))
                  )
                  .toArray();

              if (
                queue.length ===
                0
              ) {
                const deferredItems =
                  await db.syncQueue
                    .toCollection()
                    .filter(
                      (item) =>
                        getSyncQueueRetryState(item) === "deferred"
                    )
                    .toArray();

                result.remaining =
                  deferredItems.length;

                result.permanentlyFailed =
                  await db.syncQueue
                    .toCollection()
                    .filter(
                      (
                        item
                      ) =>
                        getSyncQueueState(item) === "failed"
                    )
                    .count();

                const nextWakeAt =
                  deferredItems
                    .map((item) =>
                      item.next_retry_at
                        ? new Date(item.next_retry_at).getTime()
                        : Number.NaN
                    )
                    .filter(Number.isFinite)
                    .sort((a, b) => a - b)[0];

                if (
                  !independentOwner&&nextWakeAt &&
                  typeof window !== "undefined"
                ) {
                  if (timeoutRef.current) clearTimeout(timeoutRef.current);
                  timeoutRef.current = setTimeout(
                    () => {
                      timeoutRef.current = null;
                      window.dispatchEvent(new Event("sync:process"));
                    },
                    Math.max(250, Math.min(nextWakeAt - Date.now(), MAX_BACKOFF_MS))
                  );
                }

                return result;
              }

              addLog(
                `Iniciando sincronização: ${queue.length} item${queue.length === 1 ? "" : "s"} na fila.`,
                "info"
              );

              const priorityOrder:
                SyncQueueItem["table"][] =
                [
                  "persons",
                  "settings",

                  "medicos",
                  "farmacias",
                  "hospitais",
                  "locais",
                  "instituicoes",

                  "cids",

                  "vaults",
                  "vaultMembers",

                  "documents",

                  "tratamentos",
                  "tratamento_visual_identity",
                  "a1_treatment_phases",
                  "medicamentos",

                  "exames",
                  "consultas",
                  "exam_orders",
                  "exam_order_items",
                  "exam_sessions",
                  "exam_session_items",
                  "clinical_assets",
                  "vaccination_courses_a8",
                  "vaccination_events_a8",
                  "procedure_events_a9",
                  "sensitivity_events_a9",
                  "surgical_intents_a7m5",
                  "surgery_evidence_links_a7m5",
                  "clinical_asset_links",
                  "consultation_exam_order_links",
                  "cirurgias",
                  "surgery_journey_events_a7",
                  "surgery_team_a7",

                  "renovacoes",
                  "a1_prescription_links",
                  "health_profiles",
                  "health_devices",
                  "fornecimentos",
                  "fornecimento_ciclos",
                  "fornecimento_itens",
                  "retiradas",
                  "fornecimento_documentos",
                  "a1_supply_locations",
                  "doseLogs",

                  "anexos_clinicos",
                  "registros_saude",
                  "health_goals",
                  "health_reminders",
                  "notification_policies_p2",
                  ...VITAL_SYNC_PRIORITY,

                  "credentials",
                  "cards",
                ];

              queue.sort(
                (
                  a,
                  b
                ) => {
                  const aDelete = a.operation === "delete";
                  const bDelete = b.operation === "delete";

                  if (aDelete !== bDelete) return aDelete ? 1 : -1;

                  const aIndex =
                    priorityOrder.indexOf(
                      isMacro02Atomic(a)?"doseLogs":a.table
                    );

                  const bIndex =
                    priorityOrder.indexOf(
                      isMacro02Atomic(b)?"doseLogs":b.table
                    );

                  const dependencyOrder = (
                    (
                      aIndex ===
                      -1
                        ? 999
                        : aIndex
                    ) -
                    (
                      bIndex ===
                      -1
                        ? 999
                        : bIndex
                    )
                  );

                  if(dependencyOrder===0&&isMacro02Atomic(a)&&isMacro02Atomic(b)){
                    const aScope=String(a.table==='medicamentos'?a.payload.id:a.payload.medicamento_id),bScope=String(b.table==='medicamentos'?b.payload.id:b.payload.medicamento_id);
                    return aScope.localeCompare(bScope)||Number((a.payload.macro02_atomic as {sequence:number}).sequence)-Number((b.payload.macro02_atomic as {sequence:number}).sequence);
                  }
                  return aDelete ? -dependencyOrder : dependencyOrder;
                }
              );

              let highestRetry =
                0;

              // Dependências que falharam nesta passagem impedem somente os
              // filhos relacionados. O filho permanece intacto e sem consumir
              // tentativa; no próximo reenvio o pai volta a ser processado
              // primeiro pela ordem canônica acima.
              const failedEntities = new Set<SyncEntityKey>();

              // HF01 (R23): reuse a single authenticated enrollment observation
              // and clean authority-queue snapshot within THIS drain cycle only.
              // Destroyed when the loop exits; invalidated immediately on error
              // or queue mutation. Isolated owner recovery stays strictly fresh.
              let cycleEnrollmentPromise: Promise<Awaited<ReturnType<typeof import('@/lib/sync/macro02-device-r5').readMacro02DispatchEnrollmentR5>>> | null = null;
              let cycleAuthorityRowsPromise: ReturnType<typeof readMacro02AuthorityQueue> | null = null;
              const readCycleEnrollment = async () => {
                if (independentOwner) {
                  const { readMacro02DispatchEnrollmentR5 } = await import('@/lib/sync/macro02-device-r5');
                  return readMacro02DispatchEnrollmentR5(authenticatedUser.id);
                }
                if (!cycleEnrollmentPromise) {
                  cycleEnrollmentPromise = (async () => {
                    const { readMacro02DispatchEnrollmentR5 } = await import('@/lib/sync/macro02-device-r5');
                    return readMacro02DispatchEnrollmentR5(authenticatedUser.id);
                  })().catch((err) => {
                    cycleEnrollmentPromise = null;
                    throw err;
                  });
                }
                return cycleEnrollmentPromise;
              };
              const readCycleAuthorityRows = () => {
                if (independentOwner) return readMacro02AuthorityQueue();
                if (!cycleAuthorityRowsPromise) {
                  cycleAuthorityRowsPromise = readMacro02AuthorityQueue().catch((err) => {
                    cycleAuthorityRowsPromise = null;
                    throw err;
                  });
                }
                return cycleAuthorityRowsPromise;
              };

              for (
                const item of queue
              ) {
                if (
                  typeof navigator !==
                    "undefined" &&
                  !navigator.onLine
                ) {
                  result.offline =
                    true;

                  addLog(
                    "Conexão perdida durante a sincronização. A fila foi preservada.",
                    "info"
                  );

                  break;
                }

                result.processed++;

                if(isMacro02AuthorityTable(item.table)&&item.payload.user_id&&item.payload.user_id!==authenticatedUser.id){result.processed--;continue;}
                const blockedBy = blockedSyncDependency(item, failedEntities);
                if (blockedBy) {
                  await markEligibility(item,'dependency');
                  result.processed--;
                  addLog(
                    `${item.table} aguardando a sincronização do registro relacionado (${blockedBy.split(":")[0]}). A fila foi preservada.`,
                    "info"
                  );
                  continue;
                }

                const retryCount =
                  item.retry_count ||
                  0;

                highestRetry =
                  Math.max(
                    highestRetry,
                    retryCount
                  );

                try {
                  if(independentOwner){
                    // Refuse unverified envelopes before dependency parsing.
                    // The final dispatcher rechecks the scoped grant using a
                    // fresh enrollment; an incomplete pull never grants a full push.
                    const {canDispatchIsolatedDoseR5,readMacro02DispatchEnrollmentR5}=await import('@/lib/sync/macro02-device-r5');
                    if(!await canDispatchIsolatedDoseR5(item,independentOwner,await readMacro02DispatchEnrollmentR5(independentOwner),true)){
                      result.processed--;continue;
                    }
                  }
                  // The canonical envelope hides document references from the
                  // ordinary dependency sorter. Wait for exact pending document
                  // operations even when a document is in backoff or failed.
                  if(item.payload.macro02_compound!==undefined||isMacro02Metadata(item)){
                    const compound=compoundFromQueueR6(item);
                    const intents=compound?compound.metadata:[metadataIntentFromQueue(item)].filter(i=>i!==null);
                    const refs=new Set<string>();
                    const parentRefs=new Set<string>();
                    for(const intent of intents)for(const change of intent.changes){
                      if(change.table==="medicamentos"&&Array.isArray(change.after?.tratamento_ids))for(const id of change.after.tratamento_ids)if(typeof id==="string")parentRefs.add("tratamentos:"+id);
                      for(const [field,table] of [["medico_id","medicos"],["farmacia_id","farmacias"],["hospital_id","hospitais"],["local_id","locais"]]){
                        const id=change.after?.[field];if(typeof id==="string")parentRefs.add(table+":"+id);
                      }
                    }
                    let pendingParent=false;
                    for(const key of parentRefs){if(await db.syncQueue.where("chave").equals(key).count()){pendingParent=true;break;}}
                    if(pendingParent){await markEligibility(item,"dependency");result.processed--;continue;}
                    if(typeof compound?.medication_after.document_id==="string")refs.add(compound.medication_after.document_id);
                    for(const intent of intents)for(const change of intent.changes){
                      if(typeof change.after?.document_id==="string")refs.add(change.after.document_id);
                    }
                    let pendingDocument=false;
                    for(const documentId of refs){
                      if(await db.syncQueue.where("chave").equals("documents:"+documentId).count()){pendingDocument=true;break;}
                    }
                    if(pendingDocument){await markEligibility(item,'dependency');result.processed--;continue;}
                  }
                  // Parent deletion may not overtake a protected unlink, even in backoff.
                  if(["tratamentos","medicos","farmacias","hospitais","locais"].includes(item.table)&&item.operation==="delete"){
                    const id=item.payload.id;
                    const field:Record<string,string>={medicos:"medico_id",farmacias:"farmacia_id",hospitais:"hospital_id",locais:"local_id"};
                    const pending=await db.syncQueue.where("table").anyOf(["medicamentos","renovacoes","retiradas"]).toArray();
                    if(pending.some(q=>q.payload.user_id===authenticatedUser.id&&q.payload.macro02_metadata!==undefined&&metadataIntentFromQueue(q)?.changes.some(c=>[c.before,c.after].some(row=>row&&(item.table==="tratamentos"?Array.isArray(row.tratamento_ids)&&row.tratamento_ids.includes(id):row[field[item.table]]===id))))){await markEligibility(item,"dependency");result.processed--;continue;}
                  }
                  if(item.table==='edge_attachment_lab' && item.payload.user_id!==authenticatedUser.id){
                    result.processed--;
                    continue;
                  }

                  if (
                    item.operation !==
                      "delete" &&
                    item.table !==
                      "vaultMembers"
                  ) {
                    const payload =
                      item.payload as {
                        user_id?: unknown;
                      };

                    if (
                      typeof payload.user_id ===
                        "string" &&
                      payload.user_id &&
                      payload.user_id !==
                        authenticatedUser.id
                    ) {
                      throw new Error(
                        `Item ${item.table} pertence a outro usuário autenticado.`
                      );
                    }
                  }

                  // The actual dispatch shares the same eligibility gate as the
                  // diagnostic. Canonical transport and exact finalizers stay intact.
                  const outcome=await runQueueDispatchR5(item,authenticatedUser.id,{
                    readEnrollment:readCycleEnrollment,
                    readAuthorityRows:readCycleAuthorityRows,
                    requireIsolated:!!independentOwner,
                    allowIsolatedDose:async enrollment=>{
                      const {canDispatchIsolatedDoseR5}=await import('@/lib/sync/macro02-device-r5');
                      return canDispatchIsolatedDoseR5(item,authenticatedUser.id,enrollment,!!independentOwner);
                    },
                    recoverCommitted:async enrollment=>{
                      const {recoverCommittedAuthorityIntentR5}=await import('@/lib/sync/macro02-authority-recovery-r5');
                      return recoverCommittedAuthorityIntentR5(item,authenticatedUser.id,enrollment);
                    },
                    recoverBlocked:async enrollment=>{
                      if(!item.id||recoveryChecked.has(item.id)||recoveryChecked.size>=8)return false;
                      recoveryChecked.add(item.id);
                      const {recoverBlockedReceiptR9}=await import('@/lib/sync/persistent-authority-recovery-r9');
                      return recoverBlockedReceiptR9(item,authenticatedUser.id,enrollment);
                    },
                    pendingPredecessor:async()=>isMacro02Atomic(item)&&await pendingAtomicPredecessor(item),
                    dispatch:async()=>{
                    if(item.table==='edge_attachment_lab'){
                      const [{processEdgeFixture},{edgeCanaryConfig}]=await Promise.all([
                        import('../lib/sync/edge-attachment-lab.mjs'),
                        import('../lib/sync/edge-attachment-canary'),
                      ]);
                      return processEdgeFixture(db,item,authenticatedUser.id,edgeCanaryConfig,async()=>{
                        const {data,error}=await supabase.auth.getSession();
                        return error ? null : data.session;
                      });
                    }
                    if(item.payload.macro02_compound!==undefined){const ack=await sendCompoundR6(item,authenticatedUser.id);return finalizeCompoundR6(item,ack);}
                    if(isMacro02Metadata(item)){
                      const ack=await sendMacro02MetadataR5(item,authenticatedUser.id);
                      return finalizeMacro02MetadataR5(item,ack);
                    }
                    if(isMacro02Atomic(item)){
                      return sendAndFinalizeMacro02AtomicR5(item,authenticatedUser.id);
                    }
                    if(item.table==='registros_saude'&&item.payload.hc_canonical!==undefined){
                      const {processCanonicalHealthQueue}=await import('../lib/repositories/healthCanonicalWrite');
                      return processCanonicalHealthQueue(db,item,authenticatedUser.id,canonicalLab);
                    }
                    if(item.table==='documents')return syncDocument(item,authenticatedUser.id);
                    if(item.table==='anexos_clinicos'&&item.operation==='add')return syncClinicalAttachmentAdd(item,authenticatedUser.id);
                    const sendResult=await syncItem(item);
                    const atomicAck=typeof sendResult==='boolean'?undefined:sendResult;
                    if(item.table==='doseLogs'&&typeof sendResult==='boolean')return sendResult;
                    return (item.table==='tratamento_visual_identity'&&sendResult===true)||await finalizeQueueItem(item,atomicAck);
                    }
                  });
                  if(outcome.kind==='attempted'){cycleAuthorityRowsPromise=null;}
                  if(outcome.kind!=='attempted'){result.processed--;continue;}
                  const finalized=outcome.finalized;

                  if (
                    finalized
                  ) {
                    result.succeeded++;

                    addLog(
                      `${item.table} sincronizado.`,
                      "success"
                    );
                  } else {
                    addLog(
                      `${item.table} mudou durante o envio; a versão mais recente foi preservada na fila.`,
                      "info"
                    );
                  }
                } catch (
                  error:
                    unknown
                ) {
                  if(error instanceof TreatmentVisualConflictR03){
                    result.failed++;
                    const recorded=await recordQueueFailureR5(item,buildSyncFailureUpdate(MAX_RETRIES,error.message));
                    if(recorded)addLog(presentSyncError(error.message).title,"error");
                    continue;
                  }
                  if (error instanceof SyncDependencyDeferredError) {
                    result.processed--;
                    addLog("Envio aguarda a confirmação de um registro relacionado.", "info");

                    await markEligibility(item,'dependency');

                    continue;
                  }

                  result.failed++;

                  const nextRetryCount =
                    retryCount +
                    1;

                  const errorMessage =
                    error instanceof
                    Error
                      ? error.message
                      : String(
                          error
                        );

                  const failureUpdate = buildSyncFailureUpdate(nextRetryCount, errorMessage);
                  const failed = failureUpdate.failed === true;
                  if(!await recordQueueFailureR5(item,failureUpdate)){
                    addLog(`${item.table} mudou durante uma tentativa com erro; a versão mais recente foi preservada.`,"info");
                    continue;
                  }
                  const failedKey = syncEntityKey(item);
                  if (failedKey) failedEntities.add(failedKey);

                  if (
                    failed
                  ) {
                    addLog(
                      `Envio requer revisão (${item.table}): ${presentSyncError(errorMessage).title}`,
                      "error"
                    );
                  } else {
                    addLog(
                      `Envio em ${item.table} — tentativa ${nextRetryCount}/${MAX_RETRIES}: ${presentSyncError(errorMessage).title}`,
                      "error"
                    );
                  }
                }
              }

              if (
                result.succeeded >
                0
              ) {
                addLog(
                  `${result.succeeded} item${result.succeeded === 1 ? "" : "s"} sincronizado${result.succeeded === 1 ? "" : "s"} com sucesso.`,
                  "success"
                );
              }

              result.remaining =
                await db.syncQueue
                  .toCollection()
                  .filter(
                    (
                      item
                    ) =>
                      getSyncQueueState(item) !== "failed"
                  )
                  .count();

              result.permanentlyFailed =
                await db.syncQueue
                  .toCollection()
                  .filter(
                    (
                      item
                    ) =>
                        getSyncQueueState(item) === "failed"
                  )
                  .count();

              // A new lifecycle event re-evaluates blocked intents; a
              // transport retry or successful predecessor uses the existing timer.
              const retryable=await db.syncQueue.filter(row=>
                (!isMacro02AuthorityTable(row.table)||row.payload.user_id===authenticatedUser.id)&&getSyncQueueRetryState(row)!=="failed"&&
                (!row.eligibility_block||row.eligibility_block==="transport"||
                 row.eligibility_block==="dependency"&&result.succeeded>0)).count();
              if (
                !independentOwner&&result.remaining >
                  0 && retryable>0 &&
                !result.offline &&
                typeof navigator !==
                  "undefined" &&
                navigator.onLine
              ) {
                if (
                  timeoutRef.current
                ) {
                  clearTimeout(
                    timeoutRef.current
                  );
                }

                const delay = getSyncRetryDelayMs(highestRetry + 1);

                timeoutRef.current =
                  setTimeout(
                    () => {
                      timeoutRef.current =
                        null;

                      if (
                        typeof window !==
                        "undefined"
                      ) {
                        window.dispatchEvent(
                          new Event(
                            "sync:process"
                          )
                        );
                      }
                    },
                    delay
                  );
              }

              return result;
            } catch (
              error:
                unknown
            ) {
              const errorMessage =
                error instanceof
                Error
                  ? error.message
                  : String(
                      error
                    );

              addLog(
                "Não foi possível concluir a conferência da fila. Abra o diagnóstico.",
                "error"
              );

              // VAULT_SYNC_TERMINAL_STATE_V50_1_1
              // "failed" conta tentativas falhas nesta execução.
              // fatalError representa falha global do processador.
              result.failed++;
              result.fatalError =
                errorMessage;

              result.remaining =
                await db.syncQueue.count();

              result.permanentlyFailed =
                await db.syncQueue
                  .toCollection()
                  .filter(
                    (
                      item
                    ) =>
                      getSyncQueueState(item) === "failed"
                  )
                  .count();

              return result;
            } finally {
              setIsProcessing(
                false
              );

              if (
                typeof window !==
                "undefined"
              ) {
                window.dispatchEvent(
                  new Event(
                    "sync:end"
                  )
                );
                void flushPendingHabitualUnitSync().catch(() => {
                  console.warn("[unit-memory] Falha transitória ao consolidar unidade habitual; será reavaliada no próximo ciclo.");
                });
              }
            }
          };

        globalProcessingPromise =
          execution();

        try {
          return await globalProcessingPromise;
        } finally {
          globalProcessingPromise =
            null;
          if (
            pendingFollowUpPush &&
            !independentOwner &&
            typeof window !== "undefined" &&
            typeof navigator !== "undefined" &&
            navigator.onLine
          ) {
            pendingFollowUpPush = false;
            void db.syncQueue.count().then((remainingCount) => {
              if (remainingCount > 0 && navigator.onLine) {
                window.dispatchEvent(new Event("sync:process"));
              }
            }).catch(() => {});
          }
        }
      },
      [
        isOnline,
        addLog,
        canonicalLab,
      ]
    );

  // ============================================================
  // RESET DE FALHAS
  // ============================================================

  const resetFailedItems =
    useCallback(
      async () => {
        const auth=await supabase.auth.getUser().catch(()=>null);
        const owner=auth?.error?undefined:auth?.data.user?.id;
        if(!owner)return;
        const failedItems =
          await db.syncQueue
            .toCollection()
            .filter(
              (
                item
              ) =>
                getSyncQueueState(item) === "failed" &&
                (item.payload.macro02_compound === undefined || item.payload.user_id === owner)
            )
            .toArray();

        if (
          failedItems.length ===
          0
        ) {
          return;
        }

        for (
          const item of failedItems
        ) {
          if (
            !item.id
          ) {
            continue;
          }

          await db.syncQueue.update(
            item.id,
            resetSyncFailure(item)
          );
        }

        addLog(
          `${failedItems.length} item${failedItems.length === 1 ? "" : "s"} redefinido${failedItems.length === 1 ? "" : "s"} para reenvio.`,
          "success"
        );
        setVaultSyncRuntime({ phase: "pushing", error: null });
        try {
          const result = await processQueue();
          if (result.fatalError || result.permanentlyFailed > 0) {
            setVaultSyncRuntime({ phase: "error", error: result.fatalError || "Há itens que ainda precisam de revisão na sincronização." });
          } else if (result.offline || result.remaining > 0) {
            setVaultSyncRuntime({ phase: "idle", error: null });
          } else {
            const pullIssue = getPullFailureMessage();
            if (pullIssue) {
              setVaultSyncRuntime({ phase: "error", error: pullIssue });
            } else {
              setVaultSyncRuntime({ phase: "synced", error: null });
            }
          }
          return result;
        } catch (error) {
          const message = error instanceof Error ? error.message : "Não foi possível repetir a sincronização.";
          setVaultSyncRuntime({ phase: "error", error: message });
          throw error;
        }
      },
      [
        processQueue,
        addLog,
      ]
    );

  // ============================================================
  // EVENTO GLOBAL
  // ============================================================

  useEffect(
    () => {
      const handleProcess =
        (event: Event) => {
          if (handledSyncProcessEvents.has(event)) {
            return;
          }
          handledSyncProcessEvents.add(event);
          if (
            isOnline
          ) {
            void processQueue().then((result) => {
              // LF-S02 / P0 B2439: Keep runtime sync truth aligned after automatic background push.
              if (result.offline) {
                setVaultSyncRuntime({ phase: "idle", error: null });
                return;
              }
              if (result.fatalError || result.permanentlyFailed > 0) {
                setVaultSyncRuntime({
                  phase: "error",
                  error: result.fatalError || "Há itens que precisam de revisão na sincronização.",
                });
                return;
              }
              if (result.remaining > 0) {
                setVaultSyncRuntime({ phase: "idle", error: null });
                return;
              }
              if (!getPullFailureMessage()) {
                setVaultSyncRuntime({ phase: "synced", error: null });
              }
            }).catch((error: unknown) => {
              const message = error instanceof Error ? error.message : "Não foi possível concluir a sincronização.";
              setVaultSyncRuntime({ phase: "error", error: message });
            });
          }
        };

      window.addEventListener(
        "sync:process",
        handleProcess
      );

      const handleVisible = () => {
        if (document.visibilityState === "visible" && isOnline) {
          if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
          }
          void processQueue();
        }
      };

      document.addEventListener(
        "visibilitychange",
        handleVisible
      );

      return () => {
        window.removeEventListener(
          "sync:process",
          handleProcess
        );
        document.removeEventListener(
          "visibilitychange",
          handleVisible
        );
      };
    },
    [
      isOnline,
      processQueue,
    ]
  );

  // ============================================================
  // PROCESSA AO VOLTAR ONLINE / MONTAR
  // ============================================================

  useEffect(
    () => {
      if (
        isOnline
      ) {
        void processQueue();
      }
    },
    [
      isOnline,
      processQueue,
    ]
  );

  // ============================================================
  // API
  // ============================================================

  return {
    processQueue,

    isProcessing,

    isOnline,

    resetFailedItems,

    syncLogs,

    clearLogs,
  };
}
