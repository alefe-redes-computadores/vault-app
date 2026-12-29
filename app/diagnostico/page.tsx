"use client";
import {operationFeedback} from "@/lib/user-operation-feedback";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Database,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  ListChecks,
  TriangleAlert,
  WifiOff,
} from "lucide-react";
import { PageTransition } from "@/components/PageTransition";
import { useToast } from "@/components/ToastProvider";
import { useAuth } from "@/hooks/useAuth";
import { useHapticFeedback } from "@/lib/haptics";
import { useSyncQueue } from "@/hooks/useSyncQueue";
import { db } from "@/lib/db";
import { pullAllData } from "@/lib/sync/pull";
import { enfileirarOperacao } from "@/lib/sync/enfileirarOperacao";
import { supabase } from "@/lib/supabase/client";
import type { DoseLog } from "@/lib/types";
import { getSyncQueueState, summarizeSyncQueue, queueEligibilityText } from "@/lib/sync/queue-health";
import { runManualVaultSync } from "@/lib/sync/manual-sync";
import { runVaultPullSingleFlight } from "@/lib/sync/coordinator";
import { readOperationEvidence, type OperationEvidence, getPullFailureMessage } from "@/lib/sync/diagnostics";
import { describeSyncAuthority } from "@/lib/sync/presentation-m103";
import { useVaultSyncRuntime } from "@/lib/sync/runtime-status";
import { SyncDoseRefreshSummary } from "@/components/SyncDoseRefreshSummary";
import { Macro02ActiveDeviceVerificationR5 } from "@/components/saude/Macro02ActiveDeviceVerificationR5";
import { compareDoseAuditContent } from "@/lib/sync/dose-audit-content";
import { presentSyncError } from "@/lib/sync/error-presentation";

interface TableCheck {
  key: string;
  label: string;
  local: number | null;
  remote: number | null;
  error?: string;
}

interface DoseAudit {
  localOnly: DoseLog[];
  remoteOnly: string[];
  divergent: string[];
  invalidLocal: DoseLog[];
  checkedAt: string;
}

const TABLES = [
  ["persons", "persons", "Pessoas"],
  ["medicamentos", "medicamentos", "Medicamentos"],
  ["tratamentos", "tratamentos", "Tratamentos"],
  ["doseLogs", "dose_logs", "Doses"],
  ["registros_saude", "registros_saude", "Registros de saúde"],
  ["health_reminders", "health_reminders", "Lembretes"],
  ["health_goals", "health_goals", "Metas"],
  ["documents", "documents", "Documentos"],
  ["vaults", "vaults", "Cofres"],
  ["vaultMembers", "vault_members", "Compartilhamentos"],
  ["credentials", "credentials", "Senhas"],
  ["bankCards", "cards", "Contas e cartões"],
  ["medicos", "medicos", "Médicos"],
  ["farmacias", "farmacias", "Farmácias"],
  ["hospitais", "hospitais", "Hospitais"],
  ["locais", "locais", "Locais de saúde"],
  ["exames", "exames", "Exames"],
  ["consultas", "consultas", "Consultas"],
  ["cirurgias", "cirurgias", "Cirurgias"],
  ["cids", "cids", "CIDs"],
  ["instituicoes", "instituicoes", "Instituições"],
  ["renovacoes", "renovacoes", "Renovações"],
  ["retiradas", "retiradas", "Retiradas"],
  ["fornecimentos", "fornecimentos", "Fornecimentos"],
  ["fornecimento_ciclos", "fornecimento_ciclos", "Ciclos de fornecimento"],
  ["fornecimento_itens", "fornecimento_itens", "Itens fornecidos"],
  ["fornecimento_documentos", "fornecimento_documentos", "Documentos do fornecimento"],
  ["anexos_clinicos", "anexos_clinicos", "Anexos clínicos (exames/consultas)"],
  ["health_devices", "health_devices", "Dispositivos"],
] as const;

const DOSE_FIELDS =
  "id,user_id,person_id,medicamento_id,data,horario,tomado_em,ignorado_em,quantidade,dose_kind,motivo,created_at,updated_at";

function ageLabel(value?: string) {
  if (!value) return "idade desconhecida";
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  return minutes < 1 ? "agora" : minutes < 60 ? `há ${minutes} min` : `há ${Math.floor(minutes / 60)} h`;
}

function validLocalDose(log: DoseLog, userId: string) {
  return Boolean(
    log.id &&
      log.user_id === userId &&
      log.person_id &&
      log.medicamento_id &&
      log.data &&
      log.horario
  );
}

const operationNames:Record<OperationEvidence["operation"],string>={"medication-create":"Cadastro de medicamento","medication-edit":"Edição de medicamento",form:"Formulário","manual-sync":"Sincronização manual",pull:"Leitura da nuvem"};
const stageNames:Record<OperationEvidence["stage"],string>={validation:"Validação",catalog:"Referência farmacêutica",local:"Gravação local",relation:"Vínculo",rollback:"Reversão",pull:"Leitura da nuvem",push:"Envio",confirmation:"Confirmação",complete:"Conclusão",unknown:"Etapa não confirmada"};
const reasonNames:Record<OperationEvidence["reason"],string>={validation:"Confira os campos informados.",catalog:"Confira a referência escolhida.","local-rejection":"O aparelho rejeitou a gravação. Confira o cadastro antes de tentar novamente.",authorization:"Confira a sessão e a autorização do aparelho.",timeout:"A resposta não foi confirmada. Confira a conexão e a lista antes de repetir.","remote-rejection":"O servidor rejeitou a operação. Confira a sincronização.",conflict:"Os dados mudaram. Confira a versão atual.",concurrent:"Outra operação estava em andamento.",pending:"Aguardando confirmação.",unknown:"Resultado não comprovado. Confira os registros antes de repetir.",none:"Tentativa concluída."};
function OperationEvidenceRow({entry,lastSyncedAt}:{entry:OperationEvidence;lastSyncedAt?:string|null}){
  const recovered = entry.result === "failed" && Boolean(lastSyncedAt) && new Date(lastSyncedAt as string).getTime() > new Date(entry.at).getTime();
  return <div className="min-w-0 rounded-xl border border-surface-border/60 bg-void p-3">
    <div className="flex items-start justify-between gap-2"><strong className="min-w-0 text-sm">{operationNames[entry.operation]}</strong><span className={entry.result==="confirmed"?"shrink-0 text-xs text-emerald-300":recovered?"shrink-0 text-xs text-ink-muted":"shrink-0 text-xs text-amber-300"}>{entry.result==="confirmed"?"Concluída":recovered?"Recuperada depois":entry.result==="failed"?"Rejeitada":entry.result==="pending"?"Pendente":"Não confirmada"}</span></div>
    <p className="mt-1 text-xs text-ink-muted">{stageNames[entry.stage]} · {new Date(entry.at).toLocaleString("pt-BR")}</p>
    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{recovered?"Falha histórica superada por sincronização posterior.":reasonNames[entry.reason]}</p>
    <p className="mt-1 text-[11px] text-ink-muted">Referência: {entry.id.slice(0,8)}</p>
  </div>;
}

export default function DiagnosticoPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { trigger } = useHapticFeedback();
  const { showToast } = useToast();
  const { processQueue, resetFailedItems, isProcessing, isOnline } = useSyncQueue();
  const syncRuntime = useVaultSyncRuntime();
  const queueRows = useLiveQuery(() => db.syncQueue.orderBy("created_at").toArray(), []);
  const queue = useMemo(() => user?.id
    ? (queueRows ?? []).filter(item => item.payload.user_id === user.id)
    : [], [queueRows,user?.id]);
  const unknownOwnerQueue = user?.id ? (queueRows ?? []).filter(item=>typeof item.payload.user_id!=="string"||!item.payload.user_id).length : 0;
  const queueKnown=queueRows!==undefined;
  const [authorityEvidence,setAuthorityEvidence]=useState<{owner:string;report:unknown}|null>(null);
  const [authorityReading,setAuthorityReading]=useState(false);
  const readAuthorityEvidence=async()=>{
    if(!user?.id||authorityReading)return;
    const owner=user.id;setAuthorityReading(true);setAuthorityEvidence(null);
    try{const {inspectPersistentAuthorityR9}=await import('@/lib/sync/persistent-authority-recovery-r9');setAuthorityEvidence({owner,report:await inspectPersistentAuthorityR9(owner)});}catch{showToast('Evidência indisponível. Os registros permanecem preservados.','error');}finally{setAuthorityReading(false);}
  };
  const [operationHistory,setOperationHistory]=useState<{owner?:string;entries:OperationEvidence[]}>({entries:[]});
  useEffect(()=>{
    const refresh=()=>setOperationHistory({owner:user?.id,entries:readOperationEvidence(user?.id)});
    refresh();window.addEventListener("vault:sync-diagnostics",refresh);
    return()=>window.removeEventListener("vault:sync-diagnostics",refresh);
  },[user?.id]);
  const recentOperations=operationHistory.owner===user?.id?operationHistory.entries:[];
  const [checks, setChecks] = useState<TableCheck[]>([]);
  const [checking, setChecking] = useState(false);
  const [lastCoverageCheck, setLastCoverageCheck] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [doseAudit, setDoseAudit] = useState<DoseAudit | null>(null);
  const [auditingDoses, setAuditingDoses] = useState(false);
  const [repairingDoses, setRepairingDoses] = useState(false);
  const [repairArmed, setRepairArmed] = useState(false);

  const queueHealth = useMemo(() => summarizeSyncQueue(queue), [queue]);
  const failed = queueHealth.failed;
  const deferred = queueHealth.deferred;
  const failedItems = useMemo(
    () => queue.filter((item) => getSyncQueueState(item) === "failed"),
    [queue]
  );
  const byTable = useMemo(
    () =>
      queue.reduce<Record<string, { total: number; failed: number }>>((result, item) => {
        const current = result[item.table] || { total: 0, failed: 0 };
        current.total += 1;
        if (getSyncQueueState(item) === "failed") current.failed += 1;
        result[item.table] = current;
        return result;
      }, {}),
    [queue]
  );
  const syncAuthority = describeSyncAuthority({
    online: isOnline,
    queueKnown,
    phase: syncRuntime.phase,
    pending: queueHealth.total - failed,
    failed,
    pullIssue: getPullFailureMessage(),
    runtimeError: syncRuntime.error,
    lastSyncedAt: syncRuntime.lastSyncedAt,
    isProcessing: syncing || isProcessing,
  });
  const syncBusy = syncAuthority.state === "syncing" || syncRuntime.phase === "background";
  const syncWarning = syncAuthority.hasIssue || unknownOwnerQueue > 0;
  const syncVerified = syncAuthority.verified && unknownOwnerQueue === 0;
  const syncHeadline = unknownOwnerQueue > 0 && isOnline && !syncBusy && !syncAuthority.hasIssue
    ? "Há envios sem vínculo confirmado"
    : syncAuthority.headline;
  const syncDescription = unknownOwnerQueue > 0 && isOnline && !syncBusy && !syncAuthority.hasIssue
    ? "Alguns itens não têm conta identificada. Confira as ferramentas de recuperação antes de alterar qualquer dado."
    : `${syncAuthority.detail} ${syncAuthority.localNote}`;

  const runDoseAudit = useCallback(async (): Promise<DoseAudit | null> => {
    if (!user?.id || !isOnline) return null;
    setAuditingDoses(true);
    try {
      const local = await db.doseLogs
        .where("user_id")
        .equals(user.id)
        .toArray();
      const { data, error } = await supabase
        .from("dose_logs")
        .select(DOSE_FIELDS)
        .eq("user_id", user.id)
        .range(0, 9999);
      if (error) throw error;
      const remote = (data ?? []) as unknown as Array<Record<string, unknown>>;
      const remoteById = new Map(remote.map((row) => [String(row.id), row]));
      const localById = new Map(local.filter((row) => row.id).map((row) => [String(row.id), row]));
      const invalidLocal = local.filter((row) => !validLocalDose(row, user.id));
      const localOnly = local.filter(
        (row) => validLocalDose(row, user.id) && row.id && !remoteById.has(row.id)
      );
      const remoteOnly = remote
        .map((row) => String(row.id))
        .filter((id) => !localById.has(id));
      const divergent = local
        .filter((row) => row.id && remoteById.has(row.id))
        .filter(
          (row) =>
            !compareDoseAuditContent(row as unknown as Record<string, unknown>, remoteById.get(String(row.id))!)
        )
        .map((row) => String(row.id));
      const report = {
        localOnly,
        remoteOnly,
        divergent,
        invalidLocal,
        checkedAt: new Date().toISOString(),
      };
      setDoseAudit(report);
      setRepairArmed(false);
      return report;
    } catch (error) {
      showToast(operationFeedback(error, "Não foi possível reconciliar as doses"), "error");
      return null;
    } finally {
      setAuditingDoses(false);
    }
  }, [user?.id, isOnline, showToast]);

  const syncNow = useCallback(async () => {
    if (!user?.id || !isOnline || syncBusy) return false;
    setSyncing(true);
    trigger("vibrate");
    try {
      let recoveryNotice='';
      const operation = await runManualVaultSync({
        ownerId: user.id,
        pull: () => pullAllData(user.id),
        coordinatePull: task => runVaultPullSingleFlight(user.id, task, true),
        push: async()=>{
          // Equivalent-copy recovery uses the existing archive and new CAS;
          // a refused recovery must never prevent independent queue dispatch.
          try{
            const api=await import("@/lib/sync/macro02-legacy-update-recovery-r5");
            const recovery=await api.stageEquivalentLegacyMedicationR5(user.id,message=>{recoveryNotice=message;});
            if(recovery==='review')recoveryNotice='Confira a alteração preservada em Proteção e recuperação.';
          }catch{recoveryNotice='A recuperação do envio não pôde ser conferida.';/* independent sends continue */}
          return processQueue();
        },
        pullIssue: () => getPullFailureMessage(),
        pushAfterIncompletePull: async cause=>{
          const {VerifiedPullIncompleteError}=await import("@/lib/sync/pull-request-deadline");
          if(!(cause instanceof VerifiedPullIncompleteError))throw cause;
          return processQueue({independentOwner:user.id});
        },
      });
      const result = operation.queue;
      if (operation.phase === "error") {
        const summary=result.succeeded>0?`${result.succeeded} confirmado(s) nesta passagem · outros itens ainda precisam de revisão`:operationFeedback(operation.error, "Há itens que precisam de revisão");
        showToast(summary+(recoveryNotice?' · '+recoveryNotice:''), "error");
      } else {
        showToast(
          operation.phase === "synced" ? "Sincronização concluída" : result.offline ? "Sem conexão; alterações locais preservadas" : `${result.succeeded} confirmado(s) nesta passagem · ${result.remaining} pendente(s)${recoveryNotice?' · '+recoveryNotice:''}`,
          operation.phase === "synced" ? "success" : "info"
        );
      }
      return operation.phase==="synced";
    } catch (error) {
      showToast(operationFeedback(error, "Não foi possível sincronizar"), "error");
      return false;
    } finally {
      setSyncing(false);
    }
  }, [user?.id, isOnline, syncBusy, trigger, processQueue, showToast]);

  // V201: auditoria é EXPLICITAMENTE manual e limita concorrência a quatro consultas.
  // Sem observadores ou polling sobre contagens remotas: não criar query storm.
  const runCheck = useCallback(async () => {
    if (!user?.id || !isOnline || checking) return;
    setChecking(true);
    setChecks([]);
    setLastCoverageCheck(null);
    try {
      const checkOne = async ([localKey, remoteKey, label]: (typeof TABLES)[number]): Promise<TableCheck> => {
        let local: number | null = null;
        let remote: number | null = null;
        const problems: string[] = [];
        try {
          // Todas as leituras permanecem restritas ao usuário autenticado.
          const table = (db as unknown as Record<string, any>)[localKey];
          if (!table) throw new Error("Tabela local não disponível");
          local = table.schema.indexes.some((index: {name: string}) => index.name === "user_id")
            ? await table.where("user_id").equals(user.id).count()
            : await table.toCollection().filter((row: {user_id?: string}) => row.user_id === user.id).count();
        } catch (error) {
          problems.push(operationFeedback(error, "Não foi possível conferir o aparelho"));
        }
        try {
          const response = await supabase.from(remoteKey).select("id", {count: "exact", head: true}).eq("user_id", user.id);
          if (response.error) throw response.error;
          remote = response.count ?? 0;
        } catch (error) {
          problems.push(operationFeedback(error, "Não foi possível conferir a nuvem"));
        }
        return {key: localKey, label, local, remote, error: problems.join(" · ") || undefined};
      };
      const results: TableCheck[] = [];
      for (let index = 0; index < TABLES.length; index += 4) {
        const batch = await Promise.all(TABLES.slice(index,index+4).map(checkOne));
        results.push(...batch);
        setChecks([...results]);
      }
      setLastCoverageCheck(new Date().toISOString());
    } finally {
      setChecking(false);
    }
  }, [user?.id, isOnline, checking]);

  const repairLocalDoses = useCallback(async () => {
    if (!user?.id || !doseAudit?.localOnly.length || repairingDoses) return;
    if (!repairArmed) {
      setRepairArmed(true);
      trigger("vibrate");
      return;
    }
    setRepairingDoses(true);
    setRepairArmed(false);
    try {
      let queued = 0;
      for (const original of doseAudit.localOnly) {
        if (!original.id || !validLocalDose(original, user.id)) continue;
        const current = await db.doseLogs.get(original.id);
        if (!current || !validLocalDose(current, user.id)) continue;
        // Protected clinical facts can only be recovered by their original atomic intent/receipt.
        if (current.tomado_em!=null || current.ignorado_em!=null || current.estoque_movimento!=null || current.unidade_dose!=null || current.fonte_unidade!=null || current.unidade_dose_rotulo!=null || current.farmaco_snapshot!=null) continue;
        const person = await db.persons.get(current.person_id!);
        const medication = await db.medicamentos.get(current.medicamento_id);
        if (
          !person ||
          person.user_id !== user.id ||
          !medication ||
          medication.user_id !== user.id ||
          medication.person_id !== current.person_id
        ) {
          continue;
        }
        const repaired = await db.transaction('rw',[db.doseLogs,db.syncQueue],async()=>{
          const fresh=await db.doseLogs.get(current.id!);
          if(!fresh||fresh.updated_at!==current.updated_at||fresh.user_id!==user.id||fresh.tomado_em!=null||fresh.ignorado_em!=null||fresh.farmaco_snapshot!=null)return false;
          if((await db.syncQueue.toArray()).some(q=>q.table==='doseLogs'&&q.payload.id===fresh.id))return false;
          await db.doseLogs.update(fresh.id!,{synced:false});
          await enfileirarOperacao('doseLogs','add',{...fresh,synced:false},{dispatchSync:false});
          const pending=await db.syncQueue.where('chave').equals(`doseLogs:${fresh.id}`).first();
          if(!pending||pending.payload.user_id!==user.id||pending.payload.id!==fresh.id)throw Error('Reparo sem confirmação na fila local.');
          return true;
        });
        if(repaired)queued += 1;
      }
      if (queued === 0) {
        showToast("Nenhuma dose válida foi liberada para reparo", "info");
        return;
      }
      const result = await processQueue();
      const nextReport = await runDoseAudit();
      await runCheck();
      const repaired = Math.max(0,queued - (nextReport?.localOnly.length ?? queued));
      showToast(
        result.remaining === 0
          ? `${repaired} dose(s) histórica(s) recuperada(s)`
          : `${result.remaining} item(ns) permanecem na fila`,
        result.remaining === 0 ? "success" : "info"
      );
      trigger("vibrate");
    } catch (error) {
      showToast(operationFeedback(error, "Não foi possível concluir a reparação das doses"), "error");
    } finally {
      setRepairingDoses(false);
    }
  }, [user?.id, doseAudit, repairingDoses, repairArmed, processQueue, runDoseAudit, runCheck, showToast, trigger]);

  return (
    <PageTransition>
      <main className="min-h-[100dvh] bg-void px-4 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] text-ink-primary">
        <header className="sticky top-0 z-20 -mx-4 flex items-center gap-3 border-b border-surface-border/40 bg-void/90 px-4 header-safe-top pb-3 backdrop-blur-xl">
          <button onClick={() => router.replace("/mais")} aria-label="Voltar para Mais" className="rounded-xl border border-surface-border p-3">
            <ArrowLeft size={18} />
          </button>
          <div><p className="font-mono text-[11px] uppercase tracking-[.25em] text-ice">ONE VAULT</p><h1 className="text-xl font-semibold">Central de Diagnóstico</h1></div>
        </header>

        {!isOnline && <div className="mt-5 flex gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4"><WifiOff className="shrink-0 text-amber-400" /><p className="text-sm text-ink-muted">Sem rede. Seus dados permanecem no aparelho e a fila será retomada quando a conexão voltar.</p></div>}

        <h2 className="mt-4 text-xs font-semibold uppercase tracking-wide text-ink-muted">Saúde da sincronização</h2>
        <section aria-live="polite" className={`mt-4 overflow-hidden rounded-[20px] border bg-gradient-to-br from-surface to-void ${syncWarning?'border-amber-400/25':syncVerified?'border-emerald-300/20':'border-surface-border/60'}`}>
          <div className="flex items-start gap-3 p-4">
            <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${syncWarning?'bg-amber-400/10 text-amber-300':syncVerified?'bg-emerald-300/10 text-emerald-300':'bg-surface-raised text-ink-muted'}`}>{syncBusy?<Loader2 className="motion-safe:animate-spin" size={20}/>:syncWarning?<TriangleAlert size={20}/>:syncVerified?<ShieldCheck size={20}/>:<Cloud size={20}/>}</span>
            <div className="min-w-0 flex-1"><h2 className="text-sm font-semibold">{syncHeadline}</h2><p className="mt-1 text-[11px] leading-relaxed text-ink-muted">{syncDescription}</p>{queue[0]?<p className="mt-1 text-[11px] text-ink-faint">Item mais antigo {ageLabel(queue[0].created_at)}.</p>:null}</div>
          </div>
          {syncRuntime.lastSyncedAt&&<p className="px-4 pb-3 text-xs text-ink-muted">Última sincronização confirmada: {new Date(syncRuntime.lastSyncedAt).toLocaleString("pt-BR")}</p>}
          <div className="grid grid-cols-3 border-y border-surface-border/60 bg-black/10">
            {([ ["A avaliar / enviar", queueHealth.ready], ["Em espera", deferred], ["Revisar", failed] ] as const).map(([label,value])=><div key={label} className="border-r border-surface-border/60 px-2 py-2.5 text-center last:border-r-0"><strong className={label==='Revisar'&&value>0?'text-amber-300':'text-ink-primary'}>{queueKnown?value:"—"}</strong><p className="mt-0.5 text-[11px] text-ink-muted">{label}</p></div>)}
          </div>
          <div className="p-3">
            {(["dependency","authority","transport","ambiguous"] as const).map(reason=>{
              const count=queue.filter(item=>item.eligibility_block===reason&&getSyncQueueState(item)!=="failed").length;
              return count>0?<p key={reason} className="mb-2 text-xs text-ink-muted">{count} · {queueEligibilityText[reason]}</p>:null;
            })}
            {failed>0?<button disabled={!isOnline||syncBusy} onClick={()=>void resetFailedItems()} className="mb-2 min-h-12 w-full rounded-xl bg-amber-400 px-3 text-sm font-bold text-void disabled:opacity-40">Liberar {failed} {failed===1?'falha':'falhas'} para nova tentativa</button>:null}
            <button disabled={!isOnline||syncBusy} onClick={()=>void syncNow()} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-ice/30 bg-ice/10 px-4 text-sm font-semibold text-ice disabled:opacity-40">{syncBusy?<Loader2 className="motion-safe:animate-spin" size={17}/>:<RefreshCw size={17}/>} {syncBusy?'Sincronizando…':'Conferir e sincronizar'}</button>
          </div>
        </section>
        <p className="mt-2 px-1 text-[11px] leading-relaxed text-ink-muted">Esta tela nunca descarta itens. Toda nova tentativa passa pela fila oficial e mantém o funcionamento offline.</p>
        <SyncDoseRefreshSummary userId={user?.id} />
        {user?.id&&queue.some(item=>item.eligibility_block==="authority")&&<Macro02ActiveDeviceVerificationR5 uid={user.id} synchronize={syncNow} syncBusy={syncBusy}/>}
        {(unknownOwnerQueue>0||queue.some(item=>item.eligibility_block==='authority'||item.eligibility_block==='ambiguous'||item.failed))&&<section className="mt-4 rounded-[20px] border border-surface-border bg-surface p-3.5"><h2 className="font-semibold">Pendências de acesso</h2><p className="mt-1 text-xs text-ink-muted">A confirmação do registro e a autorização do aparelho são verificações distintas. A fila permanece preservada quando a prova não é suficiente.</p><button type="button" disabled={authorityReading||!isOnline} onClick={()=>void readAuthorityEvidence()} className="mt-3 rounded-xl border border-surface-border px-3 py-2 text-sm">{authorityReading?'Consultando evidências…':'Ver evidências da pendência'}</button>{authorityEvidence&&authorityEvidence.owner===user?.id&&<details className="mt-3" open><summary className="text-xs text-ink-secondary">Diagnóstico sem dados pessoais</summary><pre className="mt-2 whitespace-pre-wrap break-all text-[11px] text-ink-muted">{JSON.stringify(authorityEvidence.report,null,2)}</pre></details>}</section>}

        <section className="mt-4 rounded-[20px] border border-surface-border bg-surface p-4" aria-label="Operações recentes">
          <h2 className="font-semibold">Operações recentes e falhas</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">O histórico deste aparelho não é apagado por uma sincronização posterior. Uma fila vazia não comprova que todas as operações foram concluídas.</p>
          {recentOperations.length===0?<p className="mt-3 text-sm text-ink-muted">Nenhuma evidência operacional registrada neste aparelho.</p>:<div className="mt-3 grid gap-2">
            {recentOperations.slice(0,8).map(entry=><OperationEvidenceRow key={entry.id} entry={entry} lastSyncedAt={syncRuntime.lastSyncedAt}/>)}
            {recentOperations.length>8&&<details className="rounded-xl border border-surface-border p-2"><summary className="cursor-pointer py-2 text-xs font-semibold text-ice">Ver operações anteriores ({recentOperations.length-8})</summary><div className="grid gap-2">{recentOperations.slice(8).map(entry=><OperationEvidenceRow key={entry.id} entry={entry} lastSyncedAt={syncRuntime.lastSyncedAt}/>)}</div></details>}
          </div>}
        </section>

        {failedItems.length > 0 && (
          <section className="vault-deferred mt-4 rounded-[20px] border border-coral/25 bg-coral/[0.05] p-3.5">
            <div className="flex items-center gap-2 text-coral">
              <TriangleAlert size={16} />
              <h2 className="text-sm font-semibold">Motivo da falha</h2>
            </div>
            <div className="mt-2 space-y-2">
              {failedItems.map((item) => {
                const failure = presentSyncError(item.error);
                return <div key={item.id} className="rounded-xl bg-void/70 px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold text-ink-primary">{failure.title}</p><span className="rounded-full border border-surface-border px-2 py-0.5 font-mono text-[11px] uppercase text-ink-muted">{item.table}</span></div>
                  <p className="mt-1 break-words text-[11px] leading-relaxed text-ink-muted">{failure.explanation}</p>
                  <details className="mt-2"><summary className="cursor-pointer text-[11px] font-semibold text-ice">Ver diagnóstico técnico</summary><p className="mt-2 break-words rounded-lg border border-surface-border bg-surface p-2 font-mono text-[11px] leading-relaxed text-ink-faint">{failure.technical}</p></details>
                </div>;
              })}
            </div>
          </section>
        )}

        <details className="vault-deferred group mt-4 rounded-[20px] border border-surface-border bg-surface p-3.5">
          <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2">
            <span className="font-semibold">Fila por área</span>
            <span className="text-xs text-ink-muted">{Object.keys(byTable).length === 0 ? "Vazia" : `${queue.length} pendente${queue.length === 1 ? "" : "s"}`}</span>
          </summary>
          {Object.keys(byTable).length === 0 ? <div className="mt-3 flex items-center gap-2 text-sm text-ink-muted">{queueKnown?(unknownOwnerQueue?"Há itens sem vínculo de conta.":"Nenhum envio pendente desta conta."):"Consultando fila…"}</div> : <div className="mt-3 grid gap-2">{Object.entries(byTable).map(([table, state]) => <div key={table} className="flex items-center justify-between rounded-xl bg-void p-3 text-sm"><span>{table === "settings" ? "Preferências" : table}</span><div className="flex items-center gap-2">{state.failed > 0 && <span className="rounded-full bg-coral/10 px-2 py-0.5 text-[11px] text-coral">{state.failed} falha</span>}<strong>{state.total}</strong></div></div>)}</div>}
        </details>

        <details className="vault-deferred group mt-3 rounded-[20px] border border-surface-border bg-surface p-3.5">
          <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2">
            <span><span className="block font-semibold">Integridade dos dados</span><span className="block text-[11px] text-ink-muted">Cobertura local × nuvem · {lastCoverageCheck ? `${checks.length} áreas verificadas` : `${TABLES.length} áreas sob demanda`}</span></span>
            <Database size={17} className="shrink-0 text-ink-muted" />
          </summary>
          <div className="mt-3 flex items-center justify-between gap-2"><p className="text-xs text-ink-muted">Comparação manual de todas as áreas do Cofre e da saúde. Contagens iguais não comprovam igualdade de conteúdo nem integridade integral. Nada é alterado.</p><button disabled={!isOnline || checking} onClick={() => void runCheck()} aria-label="Comparar todas as áreas locais e da nuvem" className="shrink-0 rounded-xl border border-surface-border p-3">{checking ? <Loader2 className="motion-safe:animate-spin" size={17} /> : <Database size={17} />}</button></div>
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-300/20 bg-emerald-300/[0.045] px-3 py-2 text-[11px] text-ink-muted">
            <span>{checking ? `Conferindo ${checks.length} de ${TABLES.length} áreas…` : lastCoverageCheck ? `${checks.length} áreas verificadas · leitura pontual` : `${TABLES.length} áreas · toque no ícone para comparar`}</span>
            <span className="shrink-0 text-emerald-300">{checking ? "Verificando" : "Sob demanda"}</span>
          </div>
          <div className="mt-3 grid gap-2">{checks.map((check) => <div key={check.key} className="rounded-xl bg-void p-3"><div className="flex items-center gap-2"><Smartphone size={14} /><span className="min-w-0 flex-1 text-sm">{check.label}</span><span className="font-mono text-sm">{check.local ?? "—"}</span><Cloud size={14} /><span className="font-mono text-sm">{check.remote ?? "—"}</span></div>{check.error && <p className="mt-1 flex gap-1 text-xs text-coral"><TriangleAlert size={13} />{check.error}</p>}</div>)}</div>
        </details>

        <details className="vault-deferred group mt-3 rounded-[20px] border border-ice/20 bg-surface p-3.5">
          <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2">
            <span className="flex items-center gap-2.5"><span className="rounded-xl bg-ice/10 p-2 text-ice"><ShieldCheck size={17} /></span><span><span className="block font-semibold">Reconciliação de doses</span><span className="block text-[11px] text-ink-muted">Compara IDs e conteúdo · nada é apagado</span></span></span>
            <span className="text-xs text-ice">{doseAudit ? `${doseAudit.localOnly.length} só local` : "Conferir"}</span>
          </summary>
          <button disabled={!isOnline || auditingDoses || repairingDoses} onClick={() => void runDoseAudit()} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-ice/30 p-3 text-sm font-semibold text-ice disabled:opacity-40">{auditingDoses ? <Loader2 className="motion-safe:animate-spin" size={17} /> : <RefreshCw size={17} />}Comparar registros</button>
          {doseAudit && <div className="mt-4"><div className="grid grid-cols-2 gap-2">{([ ["Só no aparelho", doseAudit.localOnly.length, "text-amber-300"], ["Só na nuvem", doseAudit.remoteOnly.length, "text-ice"], ["Divergentes", doseAudit.divergent.length, "text-coral"], ["Locais inválidos", doseAudit.invalidLocal.length, "text-coral"] ] as const).map(([label, value, tone]) => <div key={label} className="rounded-2xl bg-void p-3"><strong className={`text-xl ${tone}`}>{value}</strong><p className="mt-1 text-[11px] text-ink-muted">{label}</p></div>)}</div>
            {doseAudit.divergent.length > 0 && <p className="mt-3 text-xs text-ink-muted">Há registros com o mesmo identificador e conteúdo diferente. Compare o histórico antes de alterar qualquer tomada.</p>}
            {doseAudit.localOnly.length > 0 && <><p className="mt-3 text-xs leading-relaxed text-ink-muted">Somente doses válidas, pertencentes ao usuário, à pessoa e ao medicamento relacionados serão reenfileiradas.</p>{repairArmed?<div role="alert" className="mt-3 rounded-2xl border border-amber-400/30 bg-amber-400/[0.07] p-3"><div className="flex items-start gap-2"><ListChecks size={17} className="mt-0.5 shrink-0 text-amber-300"/><div><p className="text-xs font-semibold text-amber-200">Confirmar reparo seguro?</p><p className="mt-1 text-[11px] leading-relaxed text-ink-muted">{doseAudit.localOnly.length} {doseAudit.localOnly.length===1?'dose será reenfileirada':'doses serão reenfileiradas'}. Nada será apagado e o estoque não será movimentado novamente.</p></div></div><div className="mt-3 grid grid-cols-2 gap-2"><button type="button" disabled={repairingDoses} onClick={()=>setRepairArmed(false)} className="min-h-11 rounded-xl border border-surface-border text-xs text-ink-muted">Cancelar</button><button type="button" disabled={repairingDoses||isProcessing} onClick={()=>void repairLocalDoses()} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-amber-400 px-2 text-xs font-bold text-void disabled:opacity-40">{repairingDoses?<Loader2 className="motion-safe:animate-spin" size={16}/>:<CloudUpload size={16}/>}Confirmar envio</button></div></div>:<button disabled={repairingDoses||isProcessing} onClick={()=>void repairLocalDoses()} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-ice px-3 text-sm font-semibold text-void disabled:opacity-40"><CloudUpload size={17}/>Preparar envio das ausentes</button>}</>}
            {doseAudit.localOnly.length === 0 && doseAudit.divergent.length === 0 && doseAudit.invalidLocal.length === 0 && <p className="mt-3 flex items-center gap-2 text-sm text-emerald-400"><CheckCircle2 size={17} />Nenhuma dose local válida está faltando na nuvem. Esta conferência não certifica outras áreas.</p>}
          </div>}
        </details>
      </main>
    </PageTransition>
  );
}
