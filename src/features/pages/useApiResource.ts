import { useCallback, useEffect, useState } from 'react';

import { ApiError, isApiError, newClientCorrelationId } from '@/api/errors';
import { useSessionInfo } from '@/state/hooks';

export type ResourceState<Data> = { status: 'loading' } | { status: 'ready'; data: Data } | { status: 'error'; error: ApiError };

const toApiError = (error: unknown): ApiError =>
  isApiError(error) ? error : new ApiError('internal_error', 'Something went wrong on our side.', newClientCorrelationId());

/**
 * Loads one page's data from the API. The request starts only while `enabled` is true (a gated route never asks),
 * restarts when a different persona signs in, and can be retried. `replace` lets an action update the list in place.
 */
export const useApiResource = <Data>(load: (signal: AbortSignal) => Promise<Data>, enabled = true) => {
  const userId = useSessionInfo()?.userId ?? null;
  const [state, setState] = useState<ResourceState<Data>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  // A new request (different loader, persona or retry) starts from loading. Adjusted during render, not in the effect.
  const requestInputs = [load, enabled, userId, attempt] as const;
  const [previousInputs, setPreviousInputs] = useState(requestInputs);
  if (requestInputs.some((value, index) => value !== previousInputs[index])) {
    setPreviousInputs(requestInputs);
    setState({ status: 'loading' });
  }

  useEffect(() => {
    if (!enabled || userId === null) return;
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ status: 'ready', data });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setState({ status: 'error', error: toApiError(error) });
      },
    );
    return () => controller.abort();
  }, [load, enabled, userId, attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  const replace = useCallback((update: (current: Data) => Data) => {
    setState((current) => (current.status === 'ready' ? { status: 'ready', data: update(current.data) } : current));
  }, []);

  return { state, retry, replace };
};
