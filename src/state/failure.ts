import { newClientCorrelationId } from '@/api/errors';
import type { StreamEvent } from '@/contract/api';
import type { AgentRequest, FailureBlock } from '@/domain/types';

type ErrorEvent = Extract<StreamEvent, { type: 'error' }>;

const titleFor = (code: string): string => {
  switch (code) {
    case 'connection_lost':
      return 'The connection was lost';
    case 'network_error':
      return 'The server could not be reached';
    case 'invalid_payload':
      return 'The answer could not be read';
    case 'unauthenticated':
      return 'Your session has ended';
    default:
      return 'The request could not be completed';
  }
};

/** The one failure block a failed run shows. Built from the server's (or the client's) structured error only. */
export const failureFromError = (messageId: string, event: ErrorEvent, retry: AgentRequest | null): FailureBlock => ({
  id: failureBlockId(messageId),
  kind: 'failure',
  title: titleFor(event.code),
  detail: event.message,
  step: event.step,
  advice: event.advice,
  correlationId: event.correlationId,
  retry: event.retryable ? retry : null,
});

export const failureBlockId = (messageId: string): string => `${messageId}-failure`;

/** A failure for a block that arrived malformed, standing in for it under the same id. */
export const failureForInvalidBlock = (blockId: string, kind: string): FailureBlock => ({
  id: blockId,
  kind: 'failure',
  title: 'Part of the answer could not be shown',
  detail: `The server sent a "${kind}" block this app could not read. The rest of the answer is unaffected.`,
  step: null,
  advice: 'Retry the request. If it keeps happening, quote the reference to support.',
  correlationId: newClientCorrelationId(),
  retry: null,
});

/** A run found still "running" after a reload has no live stream behind it: it can only have been interrupted. */
export const failureForInterruptedRun = (messageId: string): FailureBlock => ({
  id: failureBlockId(messageId),
  kind: 'failure',
  title: 'This run was interrupted',
  detail: 'The app closed or reloaded before the answer finished.',
  step: null,
  advice: 'Ask again to rerun it. Nothing was changed unless you approved an action.',
  correlationId: newClientCorrelationId(),
  retry: null,
});
