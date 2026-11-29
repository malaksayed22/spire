import type { ApiErrorBody, ApiErrorCode } from '@/contract';

import { randomHexString } from './ids';

export const INTERNAL_ERROR_MESSAGE = 'Something went wrong on our side. Quote this reference if you contact support.';

/** `COR-` plus 8 upper-case hex characters. */
export const newCorrelationId = (): string => `COR-${randomHexString(4).toUpperCase()}`;

/** An error whose message is safe to show to the caller. Anything else becomes a masked 500. */
export class LocalApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;

  constructor(status: number, code: ApiErrorCode, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const errorBody = (code: ApiErrorCode, message: string, correlationId: string): ApiErrorBody => ({
  error: { code, message, correlationId },
});
