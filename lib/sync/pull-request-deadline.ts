export class PullReadDeadlineError extends Error {
  constructor(cause?: unknown) {
    super("Tempo limite de leitura da sincronização atingido.", { cause });
  }
}

export class SyncWriteDeadlineError extends Error {
  constructor(cause?: unknown) {
    super("A confirmação da escrita remota está pendente.", { cause });
  }
}

/** Bound only the network request, never a local transaction or the queue lifecycle. */
async function runRequestWithDeadline<T>(
  request: (signal: AbortSignal) => PromiseLike<T>,
  timeoutMs: number,
  deadlineError: (cause?: unknown) => Error
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const result = await request(controller.signal);
    if (controller.signal.aborted) throw deadlineError();
    return result;
  } catch (error) {
    if (controller.signal.aborted) throw deadlineError(error);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/** Scope cancellation to one read. Never race an in-flight local transaction. */
export function runPullReadWithDeadline<T>(read: (signal: AbortSignal) => PromiseLike<T>, timeoutMs = 15_000): Promise<T> {
  return runRequestWithDeadline(read, timeoutMs, cause => new PullReadDeadlineError(cause));
}

/** Aborting the response cannot prove that a remote commit did not happen.
 * The caller must retain the immutable intention until its exact receipt is validated.
 */
export function runSyncWriteWithDeadline<T>(write: (signal: AbortSignal) => PromiseLike<T>, timeoutMs = 30_000): Promise<T> {
  return runRequestWithDeadline(write, timeoutMs, cause => new SyncWriteDeadlineError(cause));
}

/** Only emitted at the settled end of an authenticated pull, after its
 * session guard. Not a grant to send arbitrary pending changes. */
export class VerifiedPullIncompleteError extends Error {
 constructor(readonly reason:'tables'|'deadline'|'vital'){
  super(reason==='deadline'?'Tempo limite de leitura da sincronização atingido.':'Leitura da nuvem incompleta; registros locais preservados.');
 }
}
