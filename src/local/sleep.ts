// Waiting helper shared by the run handler and the adapters. Simulated latency is scaled by a multiplier.

const abortError = (): Error => {
  const error = new Error('Aborted');
  error.name = 'AbortError';
  return error;
};

/** Waits `ms * scale`. Rejects with an AbortError when the signal aborts. */
export const sleepScaled = (ms: number, scale: number, signal?: AbortSignal): Promise<void> =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, Math.max(0, ms * scale));
    signal?.addEventListener('abort', onAbort, { once: true });
  });
