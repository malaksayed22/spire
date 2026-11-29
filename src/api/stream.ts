import type { AgentRunRequest, StreamEvent } from '@/contract';
import { parseStreamLine } from '@/contract/schemas';
import { LocalApiError, newCorrelationId } from '@/local/errors';
import { startAgentRun } from '@/local/service';

import { getAuthToken, notifyUnauthorized } from './client';
import { newClientCorrelationId } from './errors';

type ErrorEvent = Extract<StreamEvent, { type: 'error' }>;

const RETRY_ADVICE = 'Try again in a moment. If it keeps happening, quote the reference to support.';

const clientError = (code: string, message: string, advice: string, retryable: boolean): ErrorEvent => ({
  type: 'error',
  code,
  message,
  step: null,
  advice,
  correlationId: newClientCorrelationId(),
  retryable,
  ts: new Date().toISOString(),
});

const connectionLost = (): ErrorEvent =>
  clientError(
    'connection_lost',
    'The run stopped before the answer finished.',
    'Retry the request. Nothing was changed unless you approved an action.',
    true,
  );

const invalidPayload = (): ErrorEvent =>
  clientError(
    'invalid_payload',
    'The agent sent a message this app could not understand.',
    'Retry the request. If it keeps happening, quote the reference to support.',
    true,
  );

const isAbort = (signal: AbortSignal | undefined): boolean => signal?.aborted === true;

/**
 * Runs the agent and yields each stream event the moment it is produced, so the UI can update
 * before the run ends. Every failure (rejected request, bad event, stopped run) becomes a synthesized
 * `error` event; the generator itself never throws. Aborting the signal ends the stream silently.
 */
export async function* streamAgentRun(request: AgentRunRequest, signal?: AbortSignal): AsyncGenerator<StreamEvent> {
  let events: AsyncGenerator<StreamEvent>;
  try {
    events = await startAgentRun(getAuthToken(), request, signal);
  } catch (error) {
    if (isAbort(signal)) return;
    if (error instanceof LocalApiError) {
      if (error.status === 401) notifyUnauthorized();
      yield {
        type: 'error',
        code: error.code,
        message: error.message,
        step: null,
        advice: RETRY_ADVICE,
        correlationId: newCorrelationId(),
        retryable: error.status >= 500,
        ts: new Date().toISOString(),
      };
      return;
    }
    yield connectionLost();
    return;
  }

  let finished = false;

  try {
    for await (const raw of events) {
      const parsed = parseStreamLine(JSON.stringify(raw));
      if (!parsed.ok) {
        yield invalidPayload();
        return;
      }
      if (parsed.event.type === 'run.finished' || parsed.event.type === 'error') finished = true;
      yield parsed.event;
    }
  } catch {
    if (!isAbort(signal)) yield connectionLost();
    return;
  }

  if (!finished && !isAbort(signal)) yield connectionLost();
}
