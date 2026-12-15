import { setVaultSyncRuntime, type VaultSyncRuntimeState } from "./runtime-status";
import { classifyOperationReason, recordOperationEvidence } from "./diagnostics";

// A second manual action for the same account joins the in-flight operation.
// A different account must not inherit the first account's result.
const activeManualSyncs = new Map<string, Promise<ManualSyncResult<ManualSyncQueueResult>>>();

export interface ManualSyncQueueResult {
  remaining: number;
  permanentlyFailed: number;
  offline?: boolean;
  fatalError?: string | null;
}

export interface ManualSyncResult<T extends ManualSyncQueueResult = ManualSyncQueueResult> {
  queue: T;
  phase: VaultSyncRuntimeState["phase"];
  error: string | null;
}

/**
 * Single visual authority for user-triggered pull + push operations.
 * It does not delete, reconcile or mutate clinical payloads; the supplied
 * pull and queue processor remain the data authorities.
 */
export async function runManualVaultSync<T extends ManualSyncQueueResult>({
  pull,
  push,
  pullIssue,
  ownerId,
  coordinatePull,
  pushAfterIncompletePull,
}: {
  pull: () => Promise<void>;
  push: () => Promise<T>;
  pullIssue?: () => string | null;
  ownerId?: string;
  coordinatePull?: (task: () => Promise<void>) => Promise<void>;
  /** Caller must validate the settled pull category and restrict authority. */
  pushAfterIncompletePull?: (cause:unknown)=>Promise<T>;
}): Promise<ManualSyncResult<T>> {
  const owner = typeof ownerId === "string" ? ownerId.trim() : "";
  if (owner) {
    const current = activeManualSyncs.get(owner);
    if (current) return current as Promise<ManualSyncResult<T>>;
    if (activeManualSyncs.size) {
      recordOperationEvidence(owner,"manual-sync","validation","failed","concurrent");
      return Promise.reject(new Error("Outra conta possui sincronização manual em andamento."));
    }
  }
  const execute = async (): Promise<ManualSyncResult<T>> => {
  setVaultSyncRuntime({ phase: "pulling", error: null }, owner || undefined);
  let stage: "pull"|"push" = "pull";
  try {
    let rejectedPull=false,pullCause:unknown;
    try{await (coordinatePull ? coordinatePull(pull) : pull());}
    catch(cause){
      if(!pushAfterIncompletePull)throw cause;
      rejectedPull=true;pullCause=cause;
      recordOperationEvidence(owner,"manual-sync","pull","failed",classifyOperationReason(cause));
    }
    const detectedPullIssue = rejectedPull?"Leitura da nuvem não concluída.":pullIssue?.() || null;
    setVaultSyncRuntime({ phase: "pushing", error: null }, owner || undefined);
    stage = "push";
    const queue = rejectedPull?await pushAfterIncompletePull!(pullCause):await push();
    const error = detectedPullIssue || queue.fatalError ||
      (queue.permanentlyFailed > 0 ? "Há itens que precisam de revisão na sincronização." : null);
    const phase: VaultSyncRuntimeState["phase"] = error
      ? "error"
      : queue.offline || queue.remaining > 0
        ? "idle"
        : "synced";
    setVaultSyncRuntime({ phase, error }, owner || undefined);
    recordOperationEvidence(owner,"manual-sync",detectedPullIssue?"pull":error?"push":phase==="synced"?"complete":"confirmation",phase==="synced"?"confirmed":error?"unknown":"pending",error?classifyOperationReason(error):phase==="synced"?"none":"pending");
    return { queue, phase, error };
  } catch (cause) {
    const error = cause instanceof Error ? cause.message : "Não foi possível concluir a sincronização.";
    setVaultSyncRuntime({ phase: "error", error }, owner || undefined);
    recordOperationEvidence(owner,"manual-sync",stage,"unknown",classifyOperationReason(cause));
    throw cause;
  }
  };
  // Install the joinable promise before execute publishes synchronous runtime changes.
  // Preserve the established synchronous start of the first manual pull.
  let start: (() => void) | undefined;
  const operation = owner ? new Promise<ManualSyncResult<T>>((resolve, reject) => {
    start = () => { void execute().then(resolve, reject); };
  }) : execute();
  if (owner) {
    const stored = operation as Promise<ManualSyncResult<ManualSyncQueueResult>>;
    activeManualSyncs.set(owner, stored);
    void operation.then(
      () => { if (activeManualSyncs.get(owner) === stored) activeManualSyncs.delete(owner); },
      () => { if (activeManualSyncs.get(owner) === stored) activeManualSyncs.delete(owner); },
    );
    start?.();
  }
  return operation;
}
