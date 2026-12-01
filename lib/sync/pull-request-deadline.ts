export class PullReadDeadlineError extends Error {
  constructor(cause?: unknown) {
    super("Tempo limite de leitura da sincronização atingido.", { cause });
  }
}

/** Scope cancellation to one read. Never race an in-flight local transaction. */
export async function runPullReadWithDeadline<T>(
  read: (signal: AbortSignal) => PromiseLike<T>,
  timeoutMs = 15_000
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const result = await read(controller.signal);
    if (controller.signal.aborted) throw new PullReadDeadlineError();
    return result;
  } catch (error) {
    if (controller.signal.aborted) throw new PullReadDeadlineError(error);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
