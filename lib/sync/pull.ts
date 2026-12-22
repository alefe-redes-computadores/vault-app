import { PullReadDeadlineError, VerifiedPullIncompleteError, runPullReadWithDeadline } from './pull-request-deadline';
// lib/sync/pull.ts

import {
  beginPullDiagnostics,
  finishPullDiagnostics,
  recordPullTable,
  recordOperationEvidence,
} from "@/lib/sync/diagnostics";

import { supabase } from "@/lib/supabase/client";
import { db } from "@/lib/db";
import {canonicalHealthPullDecision} from '@/lib/repositories/healthCanonicalWrite';
import { mergeIncomingSettings } from "@/lib/repositories/settings";
import {metadataPendingProtection} from "@/lib/dose-premium/cutover-metadata-pending";
import {RESIDUAL_TABLES} from "@/lib/dose-premium/cutover-metadata-batch";
import type {MetadataTable} from "@/lib/dose-premium/cutover-metadata-intent";
import {readMacro02DoseReceipts} from "@/lib/sync/macro02-dose-receipts";
import { checkDoseIngress, acceptDosePage, verifyRemoteDoseReceipt } from "@/lib/dose-premium/ingress-guard";
import { equalVersionCatalogAdoption } from "@/lib/medication-catalog/legacy-recovery";
import { equalVersionStockCycleAdoption, preserveMedicationTreatmentLinks } from "@/lib/sync/medication-pull-links";
import {mergeTreatmentRemoteR03} from "@/lib/sync/treatment-visual-transport-r03";
import { preserveA0Cirurgia, preserveA0Tratamento, preserveA0Hospital } from "@/lib/sync/a0-preserve-local-parity";
import {documentPullResultP6P3B} from "@/lib/sync/document-pull-guard-p6p3b";
import { planMedicationTreatmentReconciliationM105 } from "@/lib/sync/medication-treatment-reconciliation-m105";

import type { Table } from "dexie";
import type { SyncQueueItem, AppSettings } from "@/lib/types";
import { CLINICAL_EXAM_TABLES_M1, isClinicalExamTableM1, type ClinicalExamTableM1, type ClinicalExamRowM1 } from "@/lib/clinical-exams-m1/types";

// ============================================================
// TRAVA GLOBAL DE MÓDULO
// ============================================================

let pullInFlight: Promise<void> | null = null;
let pullInFlightUser: string | null = null;

// ============================================================
// TIPOS INTERNOS
// ============================================================

type RemoteRow =
  Record<string, unknown> & {
    id?: string;
  };

interface QueryResult {
  data: RemoteRow[] | null;

  error: {
    message?: string;
  } | null;
}

interface ProcessTableOptions<T extends object> {
  remoteTable: string;

  queueTable:
    SyncQueueItem["table"];

  localTable:
    Table<T, string>;

  query:
    () => Promise<QueryResult>;

  mapRemote?: (
    row: RemoteRow,
    local?: Record<string, unknown>
  ) => Record<string, unknown>;
}

// ============================================================
// HELPERS
// ============================================================

function getPayloadId(
  item: SyncQueueItem
): string | null {
  if (
    !item.payload ||
    typeof item.payload !==
      "object"
  ) {
    return null;
  }

  const payload =
    item.payload as {
      id?: unknown;
    };

  return typeof payload.id ===
    "string"
    ? payload.id
    : null;
}

function uniqueById(
  rows: RemoteRow[]
): RemoteRow[] {
  const map =
    new Map<
      string,
      RemoteRow
    >();

  for (
    const row of rows
  ) {
    if (!row.id) {
      continue;
    }

    map.set(
      row.id,
      row
    );
  }

  return Array.from(
    map.values()
  );
}

function normalizeEmail(
  email: string
): string {
  return email
    .trim()
    .toLowerCase();
}

// VAULT_SYNC_PIPELINE_V91
type PullTask = () => Promise<void>;

async function runPullTasks(
  tasks: PullTask[],
  concurrency = 8
): Promise<void> {
  if (tasks.length === 0) return;

  let cursor = 0;
  const workerCount = Math.min(concurrency, tasks.length);

  const worker = async (): Promise<void> => {
    while (cursor < tasks.length) {
      const taskIndex = cursor;
      cursor += 1;
      const task = tasks[taskIndex];
      if (!task) return;
      await task();
    }
  };

  await Promise.all(
    Array.from({ length: workerCount }, () => worker())
  );
}

// ============================================================
// PULL
// ============================================================

import {pullCanonicalVital} from '@/lib/vital-runtime/canonical';
export function pullAllData(userId: string): Promise<void> {
  if (pullInFlight) {
    if (pullInFlightUser !== userId) {
      return Promise.reject(new Error("Outra conta possui um pull em andamento."));
    }
    return pullInFlight;
  }
  pullInFlightUser = userId;
  pullInFlight = performPullAllData(userId).finally(() => {
    pullInFlight = null;
    pullInFlightUser = null;
  });
  return pullInFlight;
}

async function performPullAllData(userId: string): Promise<void> {
  let readTimedOut = false;
  // A session change permanently invalidates this attempt, even if the
  // original account signs in again before an outstanding read completes.
  let invalidated = false;
  let unsubscribe: (() => void) | undefined;
  const assertCurrent = () => {
    if (invalidated) throw new Error("Conta alterada durante a sincronização.");
  };
  let pullFailure: {cause:unknown;result:'failed'|'unknown'}|undefined;
  const notePartialFailure=(cause:unknown)=>{ if(!pullFailure)pullFailure={cause,result:'unknown'}; };
  // Only settled, transient gateway READ failures are eligible. Never retry a
  // writer, auth refusal, rate limit, or expired request. Global bounded budget.
  let gatewayRetryBudget = 2;
  const readPostgrest = async <T,>(query: { abortSignal(signal: AbortSignal): PromiseLike<T> }): Promise<T> => {
    try {
      assertCurrent();
      const response = await runPullReadWithDeadline(async signal => {
        const first = await query.abortSignal(signal);
        assertCurrent();
        if (gatewayRetryBudget > 0 && !signal.aborted && first && typeof first === "object" &&
            "status" in first && (first.status === 502 || first.status === 504) &&
            "error" in first && first.error) {
          gatewayRetryBudget--;
          recordOperationEvidence(userId, "pull", "pull", "unknown", "timeout");
          await new Promise<void>(resolve => setTimeout(resolve, 250));
          assertCurrent();
          if (signal.aborted) throw new PullReadDeadlineError();
          return await query.abortSignal(signal);
        }
        return first;
      });
      assertCurrent();
      return response;
    } catch (error) {
      if (error instanceof PullReadDeadlineError) readTimedOut = true;
      throw error;
    }
  };

  try {
    console.log(
      "🔄 [Pull] Iniciando sincronização da nuvem para o dispositivo..."
    );
    beginPullDiagnostics();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "INITIAL_SESSION" && (event === "SIGNED_OUT" || session?.user.id !== userId)) invalidated = true;
    });
    unsubscribe = () => subscription.unsubscribe();
    // V234: falha no pull de doses não deve virar falso sucesso global.
    const criticalPullErrors: string[] = [];
    const clinicalM1PullErrors: string[] = [];

    const {
      data:
        authData,
      error:
        authError,
    } =
      await supabase.auth.getUser();
    assertCurrent();

    if (authError) {
      throw new Error(
        `Não foi possível obter usuário autenticado: ${authError.message}`
      );
    }

    const authenticatedUser =
      authData.user;

    if (
      !authenticatedUser
    ) {
      throw new Error(
        "Usuário autenticado não encontrado durante o pull"
      );
    }

    if (
      authenticatedUser.id !==
      userId
    ) {
      throw new Error(
        "O userId solicitado para o pull não corresponde ao usuário autenticado"
      );
    }

    const authenticatedEmail =
      authenticatedUser.email
        ? normalizeEmail(
            authenticatedUser.email
          )
        : null;

    // ==========================================================
    // OPERAÇÕES LOCAIS PENDENTES
    // ==========================================================

    const pendingItems =
      await db.syncQueue
        .toCollection()
        .toArray();

    const pendingTables =
      new Map<
        SyncQueueItem["table"],
        Set<string>
      >();

    for (
      const item of pendingItems
    ) {
      const id =
        getPayloadId(item);

      if (!id) {
        continue;
      }

      let tableIds =
        pendingTables.get(
          item.table
        );

      if (!tableIds) {
        tableIds =
          new Set<string>();

        pendingTables.set(
          item.table,
          tableIds
        );
      }

      tableIds.add(id);
    }

    console.log(
      `📌 [Pull] ${pendingItems.length} operações locais serão protegidas contra sobrescrita`
    );

    const hasPendingOperation = (
      table:
        SyncQueueItem["table"],
      id: string
    ): boolean => {
      return (
        pendingTables
          .get(table)
          ?.has(id) ??
        false
      );
    };

    // ==========================================================
    // PROCESSADOR GENÉRICO
    // ==========================================================

    const processTable =
      async <
        T extends object
      >({
        remoteTable,
        queueTable,
        localTable,
        query,
        mapRemote,
      }: ProcessTableOptions<T>): Promise<void> => {
        const tableStartedAt = performance.now();
        let tableOk = true;
        try {
          const {
            data,
            error,
          } =
            await query();
          assertCurrent();

          if (error) {
            // VAULT_FINAL_RELEASE_V69_QUERY_ERROR
            // Erro retornado pela consulta também é falha da tabela,
            // mesmo quando não lança exception.
            tableOk = false;
            notePartialFailure(error);
            if (remoteTable === "persons") criticalPullErrors.push("Não foi possível conferir os perfis da conta.");
            if (remoteTable === "dose_logs") criticalPullErrors.push(error.message || "Consulta de doses falhou");
            if (remoteTable === "tratamentos") criticalPullErrors.push("Tratamentos: consulta indisponível");
            if (remoteTable === "surgery_consultation_links_m4") criticalPullErrors.push(error.message || "M4 P2: vínculos de cirurgia indisponíveis");
            if (remoteTable.endsWith("_m5") && remoteTable.startsWith("rehab_")) criticalPullErrors.push(`${remoteTable}: ${error.message || "Reabilitação indisponível"}`);
            if (isClinicalExamTableM1(remoteTable)) clinicalM1PullErrors.push(`${remoteTable}: ${error.message || 'Erro de rede'}`);
            console.error(
              `❌ [Pull] Erro ao buscar ${remoteTable}:`,
              error
            );

            return;
          }

          // A failed or malformed owner lookup is not evidence of an empty account.
          if (remoteTable === "persons" && (!Array.isArray(data) || data.some(row => !row || typeof row.id !== "string" || !row.id || row.user_id !== userId))) {
            throw new Error("Não foi possível conferir os perfis da conta.");
          }
          if (
            !data ||
            data.length === 0
          ) {
            console.log(
              `ℹ️ [Pull] ${remoteTable}: nenhum registro remoto`
            );

            return;
          }

          const rows =
            uniqueById(data);

          if(remoteTable==="settings"){
            await db.transaction("rw",[db.settings,db.syncQueue],async()=>{
              assertCurrent();
              const pending=new Set((await db.syncQueue.filter(item=>item.table==="settings"&&item.payload.user_id===userId).toArray()).map(getPayloadId));
              for(const row of rows){
                if(row.user_id!==userId||!row.id)throw Error("Settings pull scope mismatch.");
                const local=await db.settings.get(row.id);
                const merged=mergeIncomingSettings(local,row as unknown as AppSettings,userId,pending.has(row.id));
                assertCurrent();
                if(JSON.stringify(local)!==JSON.stringify(merged))await db.settings.put(merged);
                assertCurrent();
              }
            });
            return;
          }
          if(remoteTable==="tratamentos"){
            for(const row of rows){assertCurrent();await mergeTreatmentRemoteR03(row,userId,assertCurrent);}
            return;
          }
          const proofIds:string[]=[];
          if(remoteTable==="dose_logs"){const local=await localTable.bulkGet(rows.map(row=>row.id as string));for(let i=0;i<rows.length;i++)if(checkDoseIngress(userId,local[i] as Record<string,unknown>|undefined,rows[i])==="review"&&local[i])proofIds.push(rows[i].id as string);}
          assertCurrent();
          const proofs=await readMacro02DoseReceipts(userId,proofIds);
          assertCurrent();
          const mergeRows = async () => {
          assertCurrent();
          // Dose reads, current queue protection and bulk write are one local transaction.
          const freshDosePending = remoteTable === "dose_logs" ? new Set((await db.syncQueue.filter(item=>item.table==="doseLogs").toArray()).map(getPayloadId).filter((id): id is string => !!id)) : null;
          const freshMedicationPending=remoteTable==='medicamentos'?new Set((await db.syncQueue.filter(item=>item.payload.user_id===userId&&(item.table==='medicamentos'||item.payload.macro02_atomic!==undefined)).toArray()).map(item=>item.table==='medicamentos'?item.payload.id:item.payload.medicamento_id).filter((id):id is string=>typeof id==='string')):null;

          const freshWithdrawalPending=remoteTable==='retiradas'?new Set((await db.syncQueue.filter(item=>item.payload.user_id===userId&&item.payload.macro02_atomic!==undefined).toArray()).map(item=>(item.payload.macro02_atomic as {withdrawalId?:string})?.withdrawalId).filter((id):id is string=>typeof id==='string')):null;
          const residualTable=queueTable==='a1_prescription_links'?queueTable:RESIDUAL_TABLES.includes(queueTable as MetadataTable)?queueTable as MetadataTable:null;
          const metadataPending=residualTable?metadataPendingProtection(await db.syncQueue.toArray(),userId):null;
          if(metadataPending?.ambiguous){tableOk=false;criticalPullErrors.push('Intenção clínica R3 não classificada; revisão necessária.');}
          const rowIds = rows.map(
            (row) => row.id as string
          );
          const localItems =
            await localTable.bulkGet(rowIds);
          const pendingWrites: T[] = [];

          let ignoredPending = 0;
          let ignoredUnsynced = 0;
          let ignoredNewerLocal = 0;
          let ignoredUnchanged = 0;
          let imported = 0;

          for (let index = 0; index < rows.length; index += 1) {
            const remoteItem = rows[index];
            const remoteId = remoteItem.id as string;

            if (hasPendingOperation(queueTable, remoteId) || freshDosePending?.has(remoteId) || freshMedicationPending?.has(remoteId) || freshWithdrawalPending?.has(remoteId) || (residualTable&&metadataPending?.has(residualTable,remoteId))) {
              ignoredPending += 1;
              continue;
            }

            if(remoteTable==='registros_saude'){
              const decision=await canonicalHealthPullDecision(db,userId,remoteItem);
              if(decision==='pending'){ignoredPending++;continue;}
              if(decision==='review'){
                tableOk=false;
                const message='Fato clínico HC exige reconciliação canônica; intenção preservada.';
                if(!criticalPullErrors.includes(message))criticalPullErrors.push(message);
                continue;
              }
            }
            const localItem = localItems[index];
            if (remoteTable === "dose_logs" && checkDoseIngress(userId, localItem as Record<string,unknown> | undefined, remoteItem) === "review" && !verifyRemoteDoseReceipt(userId,localItem as Record<string,unknown>|undefined,remoteItem,proofs.get(remoteId))) {
              tableOk = false;
              if (!criticalPullErrors.includes("Evidência de dose divergente; revisão necessária.")) criticalPullErrors.push("Evidência de dose divergente; revisão necessária.");
              continue;
            }

            if (localItem) {
              const localRecord = localItem as Record<string, unknown>;

              if (localRecord.synced === false) {
                ignoredUnsynced += 1;
                continue;
              }

              const localUpdatedAt =
                typeof localRecord.updated_at === "string"
                  ? Date.parse(localRecord.updated_at)
                  : Number.NaN;
              const remoteUpdatedAt =
                typeof remoteItem.updated_at === "string"
                  ? Date.parse(remoteItem.updated_at)
                  : Number.NaN;

              if (
                Number.isFinite(localUpdatedAt) &&
                Number.isFinite(remoteUpdatedAt) &&
                localUpdatedAt > remoteUpdatedAt
              ) {
                ignoredNewerLocal += 1;
                continue;
              }

              // V247: a leitura remota pode ser completa, mas não precisa
              // invalidar dezenas de consultas Dexie quando a versão é igual.
              // Mantemos o pull restaurável e reduzimos somente escrita/render.
              if (
                Number.isFinite(localUpdatedAt) &&
                Number.isFinite(remoteUpdatedAt) &&
                localUpdatedAt === remoteUpdatedAt
              ) {
                if(remoteTable==='medicamentos'){
                  const recovered=equalVersionCatalogAdoption(localRecord,remoteItem);
                  const stock=equalVersionStockCycleAdoption(localRecord,remoteItem);
                  if(recovered||stock){pendingWrites.push({...localRecord,...(recovered?{catalog_snapshot:recovered}:{}),...stock} as unknown as T);imported++;continue;}
                }
                ignoredUnchanged += 1;
                continue;
              }
            }

            const mapped = mapRemote
              ? mapRemote(remoteItem, localItem as Record<string, unknown> | undefined)
              : { ...remoteItem };

            pendingWrites.push({
              ...mapped,
              synced: true,
            } as unknown as T);
            imported += 1;
          }

          assertCurrent();
          if (pendingWrites.length > 0) {
            await localTable.bulkPut(pendingWrites);
            assertCurrent();
          }

          const ignored =
            ignoredPending + ignoredUnsynced + ignoredNewerLocal + ignoredUnchanged;

          console.log(
            `✅ [Pull] ${remoteTable}: ${imported} importados/atualizados em lote, ${ignored} preservados (${ignoredPending} com fila pendente, ${ignoredUnsynced} não sincronizados, ${ignoredNewerLocal} locais mais recentes, ${ignoredUnchanged} sem alteração)`
          );
          };
          if (remoteTable === "dose_logs") await db.transaction("rw", [db.doseLogs, db.syncQueue], mergeRows);
          else if(remoteTable==='registros_saude')await db.transaction('rw',[db.registros_saude,db.syncQueue,db.health_connect_imports],mergeRows);
          else if(remoteTable==='medicamentos')await db.transaction("rw",[db.medicamentos,db.syncQueue],mergeRows);
          else if(remoteTable==='retiradas')await db.transaction('rw',[db.retiradas,db.syncQueue],mergeRows);
          else if(remoteTable==='renovacoes')await db.transaction('rw',[db.renovacoes,db.syncQueue],mergeRows);
          else if(remoteTable==='a1_prescription_links')await db.transaction('rw',[db.a1_prescription_links,db.syncQueue],mergeRows);
          else await db.transaction("rw", localTable, mergeRows);
        } catch (
          error: unknown
        ) {
          const message =
            error instanceof
            Error
              ? error.message
              : String(
                  error
                );

          tableOk = false;
          notePartialFailure(error);
          if (remoteTable === "persons") criticalPullErrors.push("Não foi possível conferir os perfis da conta.");
          if (remoteTable === "dose_logs" || remoteTable === 'registros_saude') criticalPullErrors.push(message);
          if (remoteTable === "tratamentos") criticalPullErrors.push("Tratamentos: revisão ou persistência requer conferência");
          if (isClinicalExamTableM1(remoteTable)) clinicalM1PullErrors.push(`${remoteTable}: ${message}`);
          console.error(
            `❌ [Pull] Erro ao processar ${remoteTable}: ${message}`
          );
        } finally {
          recordPullTable(remoteTable, performance.now() - tableStartedAt, tableOk);
        }
      };

    // M1: full paginated scoped pull; existing unsynced/pending rows win over cloud.
    const pullClinicalExamM1=async (table:ClinicalExamTableM1):Promise<QueryResult>=>{
      const rows:RemoteRow[]=[];
      const page=400;
      for(let offset=0;offset<100000;offset+=page){
        const r=await readPostgrest(supabase.from(table).select('*').eq('user_id',userId)
          .order('id',{ascending:true}).range(offset,offset+page-1));
        if(r.error)return {data:null,error:r.error};
        const batch=(r.data||[]) as RemoteRow[];rows.push(...batch);
        if(batch.length<page)return {data:rows,error:null};
      }
      return {data:null,error:{message:`M1 ${table}: limite seguro de paginação atingido.`}};
    };

    // ==========================================================
    // HEALTH GOALS (person-scoped, sincronizados)
    // ==========================================================

    await runPullTasks([
    // AUTH360: existing owner-scoped profile task first; no second query.
    // ==========================================================
    // PERSONS
    // ==========================================================

      () => processTable({
      remoteTable:
        "persons",

      queueTable:
        "persons",

      localTable:
        db.persons,

      query:
        async () => {
          return await readPostgrest(supabase
            .from(
              "persons"
            )
            .select("*")
            .eq(
              "user_id",
              userId
            ));
        },

      mapRemote:
        (row) => {
          const {
            is_default,
            ...rest
          } = row;

          return {
            ...rest,

            isDefault:
              is_default ===
              true,
          };
        },
      }),

      () => processTable({remoteTable:"health_profiles",queueTable:"health_profiles",localTable:db.health_profiles,query:async()=>await readPostgrest(supabase.from("health_profiles").select("*").eq("user_id",userId))}),
      () => processTable({remoteTable:"health_devices",queueTable:"health_devices",localTable:db.health_devices,query:async()=>await readPostgrest(supabase.from("health_devices").select("*").eq("user_id",userId))}),
      () => processTable({remoteTable:"fornecimentos",queueTable:"fornecimentos",localTable:db.fornecimentos,query:async()=>await readPostgrest(supabase.from("fornecimentos").select("*").eq("user_id",userId))}),
      () => processTable({remoteTable:"fornecimento_ciclos",queueTable:"fornecimento_ciclos",localTable:db.fornecimento_ciclos,query:async()=>await readPostgrest(supabase.from("fornecimento_ciclos").select("*").eq("user_id",userId))}),
      () => processTable({remoteTable:"fornecimento_itens",queueTable:"fornecimento_itens",localTable:db.fornecimento_itens,query:async()=>await readPostgrest(supabase.from("fornecimento_itens").select("*").eq("user_id",userId))}),
      () => processTable({remoteTable:"fornecimento_documentos",queueTable:"fornecimento_documentos",localTable:db.fornecimento_documentos,query:async()=>await readPostgrest(supabase.from("fornecimento_documentos").select("*").eq("user_id",userId))}),
      () => processTable({ remoteTable: "health_goals", queueTable: "health_goals", localTable: db.health_goals, query: async () => await readPostgrest(supabase.from("health_goals").select("*").eq("user_id", userId))  }),

    // ==========================================================
    // CI360 M3 P2: estado sincronizado individual de compromissos; não cria alarmes na nuvem.
    // Uma falha remota NÃO pode apagar a política local nem anular a fila pendente.
    // O processTable já protege registros locais não sincronizados ou mais novos.
      () => processTable({remoteTable:"notification_policies_p2",queueTable:"notification_policies_p2",localTable:db.notification_policies_p2,
        query:async()=>await readPostgrest(supabase.from("notification_policies_p2").select("*").eq("user_id",userId))}),

    // HEALTH REMINDERS (person-scoped, sincronizados)
    // ==========================================================

      () => processTable({
      remoteTable: "health_reminders",
      queueTable: "health_reminders",
      localTable: db.health_reminders,
      query: async () => await readPostgrest(supabase.from("health_reminders").select("*").eq("user_id", userId)),
      mapRemote: (row) => ({ ...row, time: typeof row.time === "string" ? row.time.slice(0, 5) : row.time, weekdays: Array.isArray(row.weekdays) ? row.weekdays : [] }),
      }),

    // ==========================================================
    // SETTINGS
    // ==========================================================

      () => processTable({
      remoteTable:
        "settings",

      queueTable:
        "settings",

      localTable:
        db.settings,

      query:
        async () => {
          return await readPostgrest(supabase
            .from(
              "settings"
            )
            .select("*")
            .eq(
              "user_id",
              userId
            ));
        },
      }),

    // ==========================================================
    // ENTIDADES GLOBAIS
    // ==========================================================

      () => processTable({
      remoteTable:
        "medicos",
      queueTable:
        "medicos",
      localTable:
        db.medicos,
      query:
        async () =>
          await readPostgrest(supabase
            .from("medicos")
            .select("*")
            .eq(
              "user_id",
              userId
            )),
      }),

      () => processTable({
      remoteTable:
        "farmacias",
      queueTable:
        "farmacias",
      localTable:
        db.farmacias,
      query:
        async () =>
          await readPostgrest(supabase
            .from("farmacias")
            .select("*")
            .eq(
              "user_id",
              userId
            )),
      }),

      () => processTable({
      remoteTable:
        "hospitais",
      queueTable:
        "hospitais",
      localTable:
        db.hospitais,
      mapRemote: preserveA0Hospital,
      query:
        async () =>
          await readPostgrest(supabase
            .from("hospitais")
            .select("*")
            .eq(
              "user_id",
              userId
            )),
      }),

      () => processTable({
      remoteTable:
        "locais",
      queueTable:
        "locais",
      localTable:
        db.locais,
      query:
        async () =>
          await readPostgrest(supabase
            .from("locais")
            .select("*")
            .eq(
              "user_id",
              userId
            )),
      }),

      () => processTable({
      remoteTable:
        "instituicoes",
      queueTable:
        "instituicoes",
      localTable:
        db.instituicoes,
      query:
        async () =>
          await readPostgrest(supabase
            .from("instituicoes")
            .select("*")
            .eq(
              "user_id",
              userId
            )),
      }),

    // ==========================================================
    // CIDS
    // ==========================================================

      () => processTable({
      remoteTable:
        "cids",

      queueTable:
        "cids",

      localTable:
        db.cids,

      query:
        async () =>
          await readPostgrest(supabase
            .from("cids")
            .select("*")
            .eq(
              "user_id",
              userId
            )),
      }),

    ]);

    // ==========================================================
    // VAULT MEMBERS VISÍVEIS
    // ==========================================================

    const {
      data:
        membershipsByUser,

      error:
        membershipsByUserError,
    } =
      await readPostgrest(supabase
        .from(
          "vault_members"
        )
        .select("*")
        .eq(
          "user_id",
          userId
        ));

    if (
      membershipsByUserError
    ) {
      console.error(
        "❌ [Pull] Erro ao buscar memberships do usuário:",
        membershipsByUserError
      );
    }

    let pendingInvitations:
      | RemoteRow[]
      | null = [];

    if (
      authenticatedEmail
    ) {
      const {
        data,
        error,
      } =
        await readPostgrest(supabase
          .from(
            "vault_members"
          )
          .select("*")
          .eq(
            "status",
            "pending"
          )
          .ilike(
            "email",
            authenticatedEmail
          ));

      if (error) {
        console.error(
          "❌ [Pull] Erro ao buscar convites pendentes:",
          error
        );
      } else {
        pendingInvitations =
          data as
            | RemoteRow[]
            | null;
      }
    }

    const visibleMemberships =
      uniqueById([
        ...(
          (
            membershipsByUser ??
            []
          ) as RemoteRow[]
        ),

        ...(
          (
            pendingInvitations ??
            []
          ) as RemoteRow[]
        ),
      ]);

    // ==========================================================
    // VAULTS
    // ==========================================================

    const {
      data:
        ownedVaults,

      error:
        ownedVaultsError,
    } =
      await readPostgrest(supabase
        .from("vaults")
        .select("*")
        .eq(
          "user_id",
          userId
        ));

    if (
      ownedVaultsError
    ) {
      console.error(
        "❌ [Pull] Erro ao buscar Vaults próprios:",
        ownedVaultsError
      );
    }

    const sharedVaultIds =
      Array.from(
        new Set(
          visibleMemberships
            .map(
              (member) =>
                typeof member.vault_id ===
                "string"
                  ? member.vault_id
                  : null
            )
            .filter(
              (
                id
              ): id is string =>
                Boolean(id)
            )
        )
      );

    let sharedVaults:
      RemoteRow[] = [];

    if (
      sharedVaultIds.length >
      0
    ) {
      const {
        data,
        error,
      } =
        await readPostgrest(supabase
          .from("vaults")
          .select("*")
          .in(
            "id",
            sharedVaultIds
          ));

      if (error) {
        console.error(
          "❌ [Pull] Erro ao buscar Vaults compartilhados:",
          error
        );
      } else {
        sharedVaults =
          (
            data ?? []
          ) as RemoteRow[];
      }
    }

    const visibleVaults =
      uniqueById([
        ...(
          (
            ownedVaults ??
            []
          ) as RemoteRow[]
        ),

        ...sharedVaults,
      ]);

    await processTable({
      remoteTable:
        "vaults",

      queueTable:
        "vaults",

      localTable:
        db.vaults,

      query:
        async () => ({
          data:
            visibleVaults,

          error:
            null,
        }),
    });

    const visibleVaultIds =
      visibleVaults
        .map(
          (vault) =>
            typeof vault.id ===
            "string"
              ? vault.id
              : null
        )
        .filter(
          (
            id
          ): id is string =>
            Boolean(id)
        );

    let managedVaultMembers:
      RemoteRow[] = [];

    if (
      visibleVaultIds.length >
      0
    ) {
      const {
        data,
        error,
      } =
        await readPostgrest(supabase
          .from(
            "vault_members"
          )
          .select("*")
          .in(
            "vault_id",
            visibleVaultIds
          ));

      if (error) {
        console.error(
          "❌ [Pull] Não foi possível listar todos os membros dos Vaults visíveis:",
          error
        );
      } else {
        managedVaultMembers =
          (
            data ?? []
          ) as RemoteRow[];
      }
    }

    const allVisibleMemberships =
      uniqueById([
        ...visibleMemberships,
        ...managedVaultMembers,
      ]);

    await processTable({
      remoteTable:
        "vault_members",

      queueTable:
        "vaultMembers",

      localTable:
        db.vaultMembers,

      query:
        async () => ({
          data:
            allVisibleMemberships,

          error:
            null,
        }),
    });

    // ==========================================================
    // DOCUMENTOS
    // ==========================================================

    const {
      data:
        ownDocuments,

      error:
        ownDocumentsError,
    } =
      await readPostgrest(supabase
        .from(
          "documents"
        )
        .select("*")
        .eq(
          "user_id",
          userId
        ));

    if (
      ownDocumentsError
    ) {
      console.error(
        "❌ [Pull] Erro ao buscar documentos próprios:",
        ownDocumentsError
      );
    }

    let sharedDocuments:
      RemoteRow[] = [];
    let sharedDocumentsError: {message?:string} | null = null;

    if (
      visibleVaultIds.length >
      0
    ) {
      const {
        data,
        error,
      } =
        await readPostgrest(supabase
          .from(
            "documents"
          )
          .select("*")
          .in(
            "vault_id",
            visibleVaultIds
          ));

      if (error) {
        sharedDocumentsError=error;
        console.error(
          "❌ [Pull] Erro ao buscar documentos compartilhados:",
          error
        );
      } else {
        sharedDocuments =
          (
            data ?? []
          ) as RemoteRow[];
      }
    }

    // Falha parcial, erro RLS/rede ou resposta ausente nao podem virar error:null.
    // Nao apaga registros, nao infere ausencia e nao registra sucesso de tabela incompleta.
    const documentDecisionP6P3B = documentPullResultP6P3B<RemoteRow>({
      own: ownDocuments as RemoteRow[] | null,
      shared: sharedDocuments,
      ownError: ownDocumentsError,
      sharedError: sharedDocumentsError,
      sharedRequired: visibleVaultIds.length > 0,
    });
    const visibleDocuments = uniqueById(documentDecisionP6P3B.data ?? []);

    await processTable({
      remoteTable:
        "documents",

      queueTable:
        "documents",

      localTable:
        db.documents,

      query:
        async () => ({
          data: documentDecisionP6P3B.error ? null : visibleDocuments,
          error: documentDecisionP6P3B.error,
        }),
    });

    // ==========================================================
    // SAÚDE
    // ==========================================================

    await runPullTasks([
      () => processTable({
      remoteTable:
        "tratamentos",
      queueTable:
        "tratamentos",
      localTable:
        db.tratamentos,
      mapRemote: preserveA0Tratamento,
      query:
        async () =>
          await readPostgrest(supabase
            .from("tratamentos")
            .select("*")
            .eq(
              "user_id",
              userId
            )),
      }),

      () => processTable({
      remoteTable:
        "medicamentos",
      queueTable:
        "medicamentos",
      localTable:
        db.medicamentos,
      // Links are hydrated by the separate medicamento_tratamentos query.
      mapRemote: preserveMedicationTreatmentLinks,
      query:
        async () =>
          await readPostgrest(supabase
            .from("medicamentos")
            .select("*")
            .eq(
              "user_id",
              userId
            )),
      }),

      () => processTable({
      remoteTable:
        "exames",
      queueTable:
        "exames",
      localTable:
        db.exames,
      query:
        async () =>
          await readPostgrest(supabase
            .from("exames")
            .select("*")
            .eq(
              "user_id",
              userId
            )),
      }),

      // M1: separate physical tables, no conversion or mutation of legacy exams.
      ...CLINICAL_EXAM_TABLES_M1.map(table=>()=>processTable({
        remoteTable:table,queueTable:table,localTable:db[table] as unknown as Table<ClinicalExamRowM1,string>,
        query:()=>pullClinicalExamM1(table),
      })),

      // CI360 M2 — append-only clinical events from cloud to Dexie (fully paginated).
      () => processTable({
        remoteTable: 'careflow_events_m2', queueTable: 'careflow_events_m2',localTable: db.careflow_events_m2,
        query: async () => {
          const all: RemoteRow[] = [];
          const batchSize=400;
          for(let offset=0;offset<100000;offset+=batchSize){
            const response=await readPostgrest(supabase.from('careflow_events_m2').select('*').eq('user_id',userId)
              .order('id',{ascending:true}).range(offset,offset+batchSize-1));
            if(response.error)return {data:null,error:response.error};
            const batch=(response.data||[]) as RemoteRow[];all.push(...batch);
            if(batch.length<batchSize)return {data:all,error:null};
          }
          return {data:null,error:{message:'Excedido limite seguro de histórico CareFlow.'}};
        },
      }),

      () => processTable({
      remoteTable:
        "consultas",
      queueTable:
        "consultas",
      localTable:
        db.consultas,
      query:
        async () =>
          await readPostgrest(supabase
            .from("consultas")
            .select("*")
            .eq(
              "user_id",
              userId
            )),
      }),

      () => processTable({
      remoteTable:
        "cirurgias",
      queueTable:
        "cirurgias",
      localTable:
        db.cirurgias,
      mapRemote: preserveA0Cirurgia,
      query:
        async () =>
          await readPostgrest(supabase
            .from("cirurgias")
            .select("*")
            .eq(
              "user_id",
              userId
            )),
      }),

      () => processTable({
      remoteTable:
        "renovacoes",
      queueTable:
        "renovacoes",
      localTable:
        db.renovacoes,
      query:
        async () =>
          await readPostgrest(supabase
            .from("renovacoes")
            .select("*")
            .eq(
              "user_id",
              userId
            )),
      }),

      () => processTable({
      remoteTable:
        "retiradas",
      queueTable:
        "retiradas",
      localTable:
        db.retiradas,
      query:
        async () =>
          await readPostgrest(supabase
            .from("retiradas")
            .select("*")
            .eq(
              "user_id",
              userId
            )),
      }),

      () => processTable({
      remoteTable:
        "dose_logs",
      queueTable:
        "doseLogs",
      localTable:
        db.doseLogs,
      // V234: completa todas as páginas; nenhuma dose pode sumir no limite REST.
      query: async () => {
        const rows: RemoteRow[] = [];
        const seenDoseIds = new Set<string>();
        const size = 400;
        for (let offset = 0; offset < 100000; offset += size) {
          const result = await readPostgrest(supabase.from("dose_logs").select("*")
            .eq("user_id", userId).order("id", { ascending: true })
            .range(offset, offset + size - 1));
          if (result.error) return { data: null, error: result.error };
          acceptDosePage(userId, result.data, seenDoseIds);
          const batch = result.data as RemoteRow[];
          rows.push(...batch);
          if (batch.length < size) return { data: rows, error: null };
        }
        return { data: null, error: { message: "Histórico de doses excedeu o limite seguro de leitura." } };
      },
      }),

      () => processTable({
      remoteTable:
        "registros_saude",
      queueTable:
        "registros_saude",
      localTable:
        db.registros_saude,
      query:
        async () =>
          await readPostgrest(supabase
            .from(
              "registros_saude"
            )
            .select("*")
            .eq(
              "user_id",
              userId
            )),
      }),

      () => processTable({
      remoteTable:
        "anexos_clinicos",

      queueTable:
        "anexos_clinicos",

      localTable:
        db.anexos_clinicos,

      query:
        async () =>
          await readPostgrest(supabase
            .from(
              "anexos_clinicos"
            )
            .select("*")
            .eq(
              "user_id",
              userId
            )),

      mapRemote:
        (row) => {
          const {
            titulo,
            thumbnail,
            ...rest
          } = row;

          return {
            ...rest,

            nome:
              typeof titulo ===
              "string"
                ? titulo
                : undefined,

            thumbnail_url:
              typeof thumbnail ===
              "string"
                ? thumbnail
                : undefined,
          };
        },
      }),

    // ==========================================================
    // CREDENTIALS
    // ==========================================================

      () => processTable({
      remoteTable:
        "credentials",

      queueTable:
        "credentials",

      localTable:
        db.credentials,

      query:
        async () =>
          await readPostgrest(supabase
            .from("credentials")
            .select("*")
            .eq(
              "user_id",
              userId
            )),

      mapRemote:
        (row) => {
          const {
            history,
            ...rest
          } = row;

          return {
            ...rest,

            password_history:
              Array.isArray(
                history
              )
                ? history
                : [],
          };
        },
      }),

    // ==========================================================
    // CARDS
    // ==========================================================

      () => processTable({
      remoteTable:
        "cards",
      queueTable:
        "cards",
      localTable:
        db.bankCards,
      query:
        async () =>
          await readPostgrest(supabase
            .from("cards")
            .select("*")
            .eq(
              "user_id",
              userId
            )),
      }),

    ]);

    // ==========================================================
    // RELAÇÕES N:N
    // ==========================================================

    // ----------------------------------------------------------
    // MEDICAMENTO <-> TRATAMENTO
    // ----------------------------------------------------------

    // M105: duas observacoes para zero vinculos; resposta vazia isolada nao
    // e autoridade suficiente durante um delete+insert de outro aparelho.
    // A positive subset is not authority to replace an entire relation list.
    // PostgREST may cap results below the requested range. Require its exact
    // count and validate every returned edge before applying any projection.
    const requireCompleteRelations = <T extends object>(
      data: T[] | null, count: number | null, parentKey: keyof T, targetKey: keyof T,
    ): T[] => {
      if (!Array.isArray(data) || count === null || !Number.isSafeInteger(count) || count !== data.length) {
        throw new Error("Leitura incompleta de relações históricas; vínculos preservados.");
      }
      const identities = new Set<string>();
      for (const row of data) {
        const parent = row?.[parentKey], target = row?.[targetKey];
        if (typeof parent !== "string" || !parent.trim() || typeof target !== "string" || !target.trim()) {
          throw new Error("Identidade de relação histórica inválida; vínculos preservados.");
        }
        const edge = JSON.stringify([parent, target]);
        if (identities.has(edge)) throw new Error("Relação histórica duplicada; vínculos preservados.");
        identities.add(edge);
      }
      return data;
    };
    type RelationRow = {id?: string;user_id?: string;person_id?: string;synced?: boolean;updated_at?: string;tratamento_ids?: string[];cid_ids?: string[]};
    const relationFingerprint = (row: RelationRow, field: "tratamento_ids" | "cid_ids") =>
      JSON.stringify([row.user_id, row.person_id, row.updated_at, row.synced, row[field] ?? []]);
    const captureRelationBaseline = async (parentName: "exames" | "tratamentos", field: "tratamento_ids" | "cid_ids") => {
      const table = db[parentName] as unknown as Table<RelationRow, string>;
      assertCurrent();
      const rows = await table.where("user_id").equals(userId).toArray();
      assertCurrent();
      return new Map(rows.flatMap(row => row.id ? [[row.id, relationFingerprint(row, field)] as const] : []));
    };
    const relationStartedAt = performance.now();
    try {
      const ownedMedications = await db.medicamentos.where("user_id").equals(userId).toArray();
      const medicationBaseline = new Map(ownedMedications.flatMap(row => row.id ? [[row.id, relationFingerprint(row, "tratamento_ids")] as const] : []));
      assertCurrent();
      const { data, error, count } = await readPostgrest(supabase
        .from("medicamento_tratamentos")
        .select("medicamento_id, tratamento_id", { count: "exact" }));
      if (error) throw new Error(error.message || "Falha ao consultar relacoes");

      const pendingIds = new Set<string>();
      for (const medication of ownedMedications) {
        if (medication.id && hasPendingOperation("medicamentos", medication.id)) pendingIds.add(medication.id);
      }
      const firstRows = requireCompleteRelations(data, count, "medicamento_id", "tratamento_id");
      // A PostgREST query truncated by server cap is NOT authoritative.
      if (firstRows.length >= 900) throw new Error("Relacoes extensas: paginacao segura necessaria antes de reconciliar");
      const initial = planMedicationTreatmentReconciliationM105({
        ownerId: userId,
        medications: ownedMedications,
        remoteRelations: firstRows,
        pendingIds,
      });
      const confirmedEmptyIds = new Set<string>();
      const confirmedRows = [...firstRows];
      // Consultas grandes podem sofrer limite/paginacao na API; nesse caso
      // nunca inferimos uma remocao pela ausencia de uma linha.
      if (initial.needConfirmation.length && firstRows.length < 900) {
        await new Promise<void>(resolve => setTimeout(resolve, 800));
        for (let index = 0; index < initial.needConfirmation.length; index += 75) {
          const batch = initial.needConfirmation.slice(index, index + 75);
          const followUp = await readPostgrest(supabase.from("medicamento_tratamentos")
            .select("medicamento_id, tratamento_id", { count: "exact" })
            .in("medicamento_id", batch));
          if (followUp.error) {
            throw new Error(followUp.error.message || "Falha na segunda leitura de relacoes");
          }
          const seen = new Set<string>();
          for (const row of requireCompleteRelations(followUp.data, followUp.count, "medicamento_id", "tratamento_id")) {
            if (typeof row.medicamento_id !== "string" ||
                typeof row.tratamento_id !== "string" || !row.tratamento_id) continue;
            seen.add(row.medicamento_id);
            confirmedRows.push(row);
          }
          for (const id of batch) if (!seen.has(id)) confirmedEmptyIds.add(id);
        }
      }
      const plan = planMedicationTreatmentReconciliationM105({
        ownerId: userId,
        medications: ownedMedications,
        remoteRelations: confirmedRows,
        pendingIds,
        confirmedEmptyIds,
      });
      // A fila e o registro sao revistos na mesma transacao: uma alteracao
      // local feita enquanto o pull aguardava rede nunca sera sobrescrita.
      let relationConflict = false;
      await db.transaction("rw", [db.medicamentos, db.syncQueue, db.tratamentos], async () => {
        assertCurrent();
        const queued = await db.syncQueue.toArray();
        const pendingMetadata=metadataPendingProtection(queued,userId);
        if(pendingMetadata.ambiguous)throw Error("Intenção clínica R3 não classificada; relações preservadas.");
        const latestPendingIds = new Set(queued.filter(item => item.table === "medicamentos")
          .map(getPayloadId).filter((id): id is string => Boolean(id)));
        const targetIds = [...new Set(plan.updates.flatMap(update => update.tratamentoIds))];
        const targetRows = await db.tratamentos.bulkGet(targetIds);
        const targetById = new Map(targetIds.map((id, index) => [id, targetRows[index]]));
        const targetPending = new Set<string>();
        for (const item of queued) {
          if (item.table !== "tratamentos") continue;
          const id = getPayloadId(item);
          if (!id) { relationConflict = true; return; }
          targetPending.add(id);
        }
        for (const update of plan.updates) {
          const current = await db.medicamentos.get(update.id);
          if (!current || current.user_id !== userId || current.person_id !== update.personId ||
              current.synced === false || pendingIds.has(update.id) || latestPendingIds.has(update.id) || pendingMetadata.has("medicamentos",update.id)) continue;
          if (medicationBaseline.get(update.id) !== relationFingerprint(current, "tratamento_ids") ||
              update.tratamentoIds.some(id => {
                const target = targetById.get(id);
                return !target || target.user_id !== userId || target.person_id !== current.person_id ||
                  target.synced === false || targetPending.has(id) || hasPendingOperation("tratamentos", id);
              })) { relationConflict = true; continue; }
          const oldIds = [...new Set(current.tratamento_ids ?? [])].sort();
          if (JSON.stringify(oldIds) === JSON.stringify(update.tratamentoIds)) continue;
          assertCurrent();
          await db.medicamentos.update(update.id, { tratamento_ids: update.tratamentoIds });
          assertCurrent();
        }
      });
      if (relationConflict) throw new Error("Relações de medicamentos alteradas ou sem dependência confirmada; vínculos preservados.");
      recordPullTable("medicamento_tratamentos", performance.now() - relationStartedAt, true);
    } catch (error) {
      notePartialFailure(error);
      recordPullTable("medicamento_tratamentos", performance.now() - relationStartedAt, false);
      console.error("[Pull M105] Relacoes de tratamentos nao reconciliadas:", error);
    }

    // Positive historical links only: never infer a removal from an absent row.
    // Recheck actual account, person, pending intent and target in one Dexie
    // transaction. An ambiguous target preserves the entire parent projection.
    const reconcilePositiveRelations = async (
      parentName: "exames" | "tratamentos",
      targetName: "tratamentos" | "cids",
      field: "tratamento_ids" | "cid_ids",
      relations: ReadonlyMap<string, string[]>,
      baseline: ReadonlyMap<string, string>,
    ) => {
      const parents = db[parentName] as unknown as Table<RelationRow, string>;
      const targets = db[targetName] as unknown as Table<RelationRow, string>;
      let ambiguous = false;
      await db.transaction("rw", [parents, targets, db.syncQueue], async () => {
        assertCurrent();
        const queued = await db.syncQueue.toArray();
        const pending = new Set<string>();
        for (const row of queued) {
          if (row.table !== parentName && row.table !== targetName) continue;
          const id = getPayloadId(row);
          // A missing payload identity cannot prove that a relation is safe.
          if (!id) { ambiguous = true; return; }
          pending.add(row.table + ":" + id);
        }
        const parentIds = [...relations.keys()];
        const localParents = await parents.bulkGet(parentIds);
        const targetIds = [...new Set([...relations.values()].flat())];
        const observedTargets = await targets.bulkGet(targetIds);
        const localTargets = new Map(targetIds.map((id, index) => [id, observedTargets[index]]));
        for (let index = 0; index < parentIds.length; index++) {
          const id = parentIds[index], current = localParents[index];
          if (hasPendingOperation(parentName, id) || pending.has(parentName + ":" + id) || current?.synced === false) continue;
          if (!current || current.user_id !== userId || !current.person_id ||
              baseline.get(id) !== relationFingerprint(current, field)) { ambiguous = true; continue; }
          const ids = [...new Set(relations.get(id)!)];
          if (ids.some(targetId => {
            const target = localTargets.get(targetId);
            return !target || target.user_id !== userId || target.person_id !== current.person_id ||
              target.synced === false || hasPendingOperation(targetName, targetId) || pending.has(targetName + ":" + targetId);
          })) { ambiguous = true; continue; }
          if (JSON.stringify(current[field] ?? []) === JSON.stringify(ids)) continue;
          assertCurrent();
          await parents.update(id, field === "tratamento_ids" ? { tratamento_ids: ids } : { cid_ids: ids });
          assertCurrent();
        }
        assertCurrent();
      });
      if (ambiguous) throw new Error("Relações históricas exigem conferência de conta, pessoa ou dependência.");
    };

    // ----------------------------------------------------------
    // EXAME <-> TRATAMENTO
    // ----------------------------------------------------------

    try {
      const baseline = await captureRelationBaseline("exames", "tratamento_ids");
      const {
        data,
        error,
        count,
      } =
        await readPostgrest(supabase
          .from(
            "exame_tratamentos"
          )
          .select(
            "exame_id, tratamento_id", { count: "exact" }
          ));

      if (error) {
        notePartialFailure(error);
        console.error(
          "❌ [Pull] Erro em exame_tratamentos:",
          error
        );
      } else {
        const relations =
          new Map<
            string,
            string[]
          >();

        for (
          const row of
            requireCompleteRelations(data, count, "exame_id", "tratamento_id")
        ) {
          if (
            typeof row.exame_id !==
              "string" ||
            typeof row.tratamento_id !==
              "string"
          ) {
            continue;
          }

          const ids =
            relations.get(
              row.exame_id
            ) ?? [];

          ids.push(
            row.tratamento_id
          );

          relations.set(
            row.exame_id,
            ids
          );
        }

        await reconcilePositiveRelations("exames", "tratamentos", "tratamento_ids", relations, baseline);
      }
    } catch (error) {
      notePartialFailure(error);
      console.error(
        "❌ [Pull] Falha ao reconstruir exame_tratamentos:",
        error
      );
    }

    // ----------------------------------------------------------
    // EXAME <-> CID
    // ----------------------------------------------------------

    try {
      const baseline = await captureRelationBaseline("exames", "cid_ids");
      const {
        data,
        error,
        count,
      } =
        await readPostgrest(supabase
          .from(
            "exame_cids"
          )
          .select(
            "exame_id, cid_id", { count: "exact" }
          ));

      if (error) {
        notePartialFailure(error);
        console.error(
          "❌ [Pull] Erro em exame_cids:",
          error
        );
      } else {
        const relations =
          new Map<
            string,
            string[]
          >();

        for (
          const row of
            requireCompleteRelations(data, count, "exame_id", "cid_id")
        ) {
          if (
            typeof row.exame_id !==
              "string" ||
            typeof row.cid_id !==
              "string"
          ) {
            continue;
          }

          const ids =
            relations.get(
              row.exame_id
            ) ?? [];

          ids.push(
            row.cid_id
          );

          relations.set(
            row.exame_id,
            ids
          );
        }

        await reconcilePositiveRelations("exames", "cids", "cid_ids", relations, baseline);
        console.log(
          `✅ [Pull] exame_cids: relações reconstruídas para ${relations.size} exames`
        );
      }
    } catch (error) {
      notePartialFailure(error);
      console.error(
        "❌ [Pull] Falha ao reconstruir exame_cids:",
        error
      );
    }

    // ----------------------------------------------------------
    // TRATAMENTO <-> CID
    // ----------------------------------------------------------

    try {
      const baseline = await captureRelationBaseline("tratamentos", "cid_ids");
      const {
        data,
        error,
        count,
      } =
        await readPostgrest(supabase
          .from(
            "tratamento_cids"
          )
          .select(
            "tratamento_id, cid_id", { count: "exact" }
          ));

      if (error) {
        notePartialFailure(error);
        console.error(
          "❌ [Pull] Erro em tratamento_cids:",
          error
        );
      } else {
        const relations =
          new Map<
            string,
            string[]
          >();

        for (
          const row of
            requireCompleteRelations(data, count, "tratamento_id", "cid_id")
        ) {
          if (
            typeof row.tratamento_id !==
              "string" ||
            typeof row.cid_id !==
              "string"
          ) {
            continue;
          }

          const ids =
            relations.get(
              row.tratamento_id
            ) ?? [];

          ids.push(
            row.cid_id
          );

          relations.set(
            row.tratamento_id,
            ids
          );
        }

        await reconcilePositiveRelations("tratamentos", "cids", "cid_ids", relations, baseline);
      }
    } catch (error) {
      notePartialFailure(error);
      console.error(
        "❌ [Pull] Falha ao reconstruir tratamento_cids:",
        error
      );
    }

    // ==========================================================
    // VERSÍCULOS
    // ==========================================================

    // HF03: Execute independent root/parent tables in bounded parallel wave (max 8),
    // then child tables after their parents are hydrated to preserve all invariants.
    await runPullTasks([
      () => processTable({
        remoteTable: "versiculos",
        queueTable: "versiculos",
        localTable: db.versiculos,
        query: async () => await readPostgrest(supabase.from("versiculos").select("*").eq("user_id", userId)),
      }),
      // M4 P2: pull owner-scoped, respeita fila local e tombstones; falha entra no gate crítico.
      () => processTable({
        remoteTable: 'surgery_consultation_links_m4',
        queueTable: 'surgery_consultation_links_m4',
        localTable: db.surgery_consultation_links_m4,
        query: async () => await readPostgrest(supabase.from('surgery_consultation_links_m4').select('*').eq('user_id', userId)),
      }),
      // M5 REAB parent
      () => processTable({
        remoteTable: 'rehab_programs_m5',
        queueTable: 'rehab_programs_m5',
        localTable: db.rehab_programs_m5,
        query: async () => await readPostgrest(supabase.from('rehab_programs_m5').select('*').eq('user_id', userId)),
      }),
      // A5 parent
      () => processTable({
        remoteTable: 'hospitalizations_a5',
        queueTable: 'hospitalizations_a5',
        localTable: db.hospitalizations_a5,
        query: async () => await readPostgrest(supabase.from('hospitalizations_a5').select('*').eq('user_id', userId)),
      }),
      // A7: additive surgical facts, owner-scoped and respecting offline outbox/tombstones.
      () => processTable({
        remoteTable: 'surgery_journey_events_a7',
        queueTable: 'surgery_journey_events_a7',
        localTable: db.surgery_journey_events_a7,
        query: async () => await readPostgrest(supabase.from('surgery_journey_events_a7').select('*').eq('user_id', userId)),
      }),
      () => processTable({
        remoteTable: 'surgery_team_a7',
        queueTable: 'surgery_team_a7',
        localTable: db.surgery_team_a7,
        query: async () => await readPostgrest(supabase.from('surgery_team_a7').select('*').eq('user_id', userId)),
      }),
      // A8 parent: courses hydrate before immutable events.
      () => processTable({
        remoteTable: 'vaccination_courses_a8',
        queueTable: 'vaccination_courses_a8',
        localTable: db.vaccination_courses_a8,
        query: async () => await readPostgrest(supabase.from('vaccination_courses_a8').select('*').eq('user_id', userId)),
      }),
      // A9: immutable facts hydrate after A7/A8/M5 parents.
      () => processTable({
        remoteTable: 'procedure_events_a9',
        queueTable: 'procedure_events_a9',
        localTable: db.procedure_events_a9,
        query: async () => await readPostgrest(supabase.from('procedure_events_a9').select('*').eq('user_id', userId)),
      }),
      () => processTable({
        remoteTable: 'sensitivity_events_a9',
        queueTable: 'sensitivity_events_a9',
        localTable: db.sensitivity_events_a9,
        query: async () => await readPostgrest(supabase.from('sensitivity_events_a9').select('*').eq('user_id', userId)),
      }),
      // A7/M5 continuity parent
      () => processTable({
        remoteTable: 'surgical_intents_a7m5',
        queueTable: 'surgical_intents_a7m5',
        localTable: db.surgical_intents_a7m5,
        query: async () => await readPostgrest(supabase.from('surgical_intents_a7m5').select('*').eq('user_id', userId)),
      }),
      // A1: after legacy providers, prescriptions and treatments are hydrated.
      () => processTable({
        remoteTable: "a1_treatment_phases",
        queueTable: "a1_treatment_phases",
        localTable: db.a1_treatment_phases,
        query: async () => await readPostgrest(supabase.from("a1_treatment_phases").select("*").eq("user_id", userId)),
      }),
      () => processTable({
        remoteTable: "a1_prescription_links",
        queueTable: "a1_prescription_links",
        localTable: db.a1_prescription_links,
        query: async () => await readPostgrest(supabase.from("a1_prescription_links").select("*").eq("user_id", userId)),
      }),
      () => processTable({
        remoteTable: "a1_supply_locations",
        queueTable: "a1_supply_locations",
        localTable: db.a1_supply_locations,
        query: async () => await readPostgrest(supabase.from("a1_supply_locations").select("*").eq("user_id", userId)),
      }),
    ], 8);

    await runPullTasks([
      // M5 REAB children
      () => processTable({
        remoteTable: 'rehab_program_team_m5',
        queueTable: 'rehab_program_team_m5',
        localTable: db.rehab_program_team_m5,
        query: async () => await readPostgrest(supabase.from('rehab_program_team_m5').select('*').eq('user_id', userId)),
      }),
      () => processTable({
        remoteTable: 'rehab_sessions_m5',
        queueTable: 'rehab_sessions_m5',
        localTable: db.rehab_sessions_m5,
        query: async () => await readPostgrest(supabase.from('rehab_sessions_m5').select('*').eq('user_id', userId)),
      }),
      () => processTable({
        remoteTable: 'rehab_session_team_m5',
        queueTable: 'rehab_session_team_m5',
        localTable: db.rehab_session_team_m5,
        query: async () => await readPostgrest(supabase.from('rehab_session_team_m5').select('*').eq('user_id', userId)),
      }),
      () => processTable({
        remoteTable: 'rehab_origin_links_m5',
        queueTable: 'rehab_origin_links_m5',
        localTable: db.rehab_origin_links_m5,
        query: async () => await readPostgrest(supabase.from('rehab_origin_links_m5').select('*').eq('user_id', userId)),
      }),
      () => processTable({
        remoteTable: 'rehab_session_events_m5',
        queueTable: 'rehab_session_events_m5',
        localTable: db.rehab_session_events_m5,
        query: async () => await readPostgrest(supabase.from('rehab_session_events_m5').select('*').eq('user_id', userId)),
      }),
      () => processTable({
        remoteTable: 'rehab_milestones_m5',
        queueTable: 'rehab_milestones_m5',
        localTable: db.rehab_milestones_m5,
        query: async () => await readPostgrest(supabase.from('rehab_milestones_m5').select('*').eq('user_id', userId)),
      }),
      // A5 children
      () => processTable({
        remoteTable: 'hospitalization_stays_a5',
        queueTable: 'hospitalization_stays_a5',
        localTable: db.hospitalization_stays_a5,
        query: async () => await readPostgrest(supabase.from('hospitalization_stays_a5').select('*').eq('user_id', userId)),
      }),
      () => processTable({
        remoteTable: 'hospitalization_team_a5',
        queueTable: 'hospitalization_team_a5',
        localTable: db.hospitalization_team_a5,
        query: async () => await readPostgrest(supabase.from('hospitalization_team_a5').select('*').eq('user_id', userId)),
      }),
      () => processTable({
        remoteTable: 'hospitalization_events_a5',
        queueTable: 'hospitalization_events_a5',
        localTable: db.hospitalization_events_a5,
        query: async () => await readPostgrest(supabase.from('hospitalization_events_a5').select('*').eq('user_id', userId)),
      }),
      () => processTable({
        remoteTable: 'hospitalization_relations_a5',
        queueTable: 'hospitalization_relations_a5',
        localTable: db.hospitalization_relations_a5,
        query: async () => await readPostgrest(supabase.from('hospitalization_relations_a5').select('*').eq('user_id', userId)),
      }),
      () => processTable({
        remoteTable: 'hospitalization_discharge_a5',
        queueTable: 'hospitalization_discharge_a5',
        localTable: db.hospitalization_discharge_a5,
        query: async () => await readPostgrest(supabase.from('hospitalization_discharge_a5').select('*').eq('user_id', userId)),
      }),
      // A8 child
      () => processTable({
        remoteTable: 'vaccination_events_a8',
        queueTable: 'vaccination_events_a8',
        localTable: db.vaccination_events_a8,
        query: async () => await readPostgrest(supabase.from('vaccination_events_a8').select('*').eq('user_id', userId)),
      }),
      // A7/M5 child
      () => processTable({
        remoteTable: 'surgery_evidence_links_a7m5',
        queueTable: 'surgery_evidence_links_a7m5',
        localTable: db.surgery_evidence_links_a7m5,
        query: async () => await readPostgrest(supabase.from('surgery_evidence_links_a7m5').select('*').eq('user_id', userId)),
      }),
    ], 8);

    // ==========================================================
    // FINALIZAÇÃO
    // ==========================================================
    let vitalPullFailed=false;
    assertCurrent();
    try{await pullCanonicalVital(userId,assertCurrent);}catch{vitalPullFailed=true;}
    assertCurrent();
    // Only terminal authenticated outcomes, not auth/session exceptions.
    if (readTimedOut) throw new VerifiedPullIncompleteError('deadline');
    if (clinicalM1PullErrors.length>0||criticalPullErrors.length>0)throw new VerifiedPullIncompleteError('tables');
    if(vitalPullFailed)throw new VerifiedPullIncompleteError('vital');
    if (
      typeof window !==
      "undefined"
    ) {
      window.dispatchEvent(
        new Event(
          "sync:end"
        )
      );
    }

    console.log(
      "✅ [Pull] Sincronização concluída!"
    );
  } catch (error) {
    pullFailure={cause:readTimedOut?new PullReadDeadlineError():(pullFailure?.cause??error),result:'failed'};
    console.error(
      "❌ [Pull] Erro fatal:",
      error
    );

    throw error;
  } finally {
    unsubscribe?.();
    finishPullDiagnostics(userId,pullFailure);
  }
}
