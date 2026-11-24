// Waiting helper shared by the run route and the adapters. Simulated latency is scaled by SPIRE_STEP_DELAY_SCALE.
import { setTimeout as delay } from 'node:timers/promises';

/** Waits `ms * scale`. A zero wait still yields to the event loop so disconnects are noticed. */
export const sleepScaled = async (ms: number, scale: number, signal?: AbortSignal): Promise<void> => {
  const scaled = Math.max(0, ms * scale);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  await delay(scaled, undefined, signal ? { signal } : undefined);
};
