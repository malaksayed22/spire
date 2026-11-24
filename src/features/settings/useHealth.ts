import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';

import { apiRequest } from '@/api/client';

const healthSchema = z.object({
  status: z.literal('ok'),
  adapter: z.enum(['mock', 'bedrock']),
  version: z.string(),
});

export type Health = z.output<typeof healthSchema>;

export type HealthState =
  | { status: 'loading' }
  | { status: 'ready'; health: Health }
  | { status: 'error' };

/** `GET /api/health`: which agent adapter the server runs and its version. Unauthenticated. */
export const useHealth = (): { state: HealthState; retry: () => void } => {
  const [state, setState] = useState<HealthState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(healthSchema, '/health', { signal: controller.signal })
      .then((health) => setState({ status: 'ready', health }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'error' });
      });
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((count) => count + 1);
  }, []);
  return { state, retry };
};
