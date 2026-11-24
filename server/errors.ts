import { randomBytes } from 'node:crypto';

import type { ApiErrorBody, ApiErrorCode } from '@/contract';

export const INTERNAL_ERROR_MESSAGE = 'Something went wrong on our side. Quote this reference if you contact support.';

/** `COR-` plus 8 upper-case hex characters. Quoted to support; ties a response to a stderr log line. */
export const newCorrelationId = (): string => `COR-${randomBytes(4).toString('hex').toUpperCase()}`;

/** An error whose message is safe to show to the caller. Anything else becomes a masked 500. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly headers: Readonly<Record<string, string>>;

  constructor(status: number, code: ApiErrorCode, message: string, headers: Readonly<Record<string, string>> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

export const errorBody = (code: ApiErrorCode, message: string, correlationId: string): ApiErrorBody => ({
  error: { code, message, correlationId },
});

/** Logs the real failure to stderr only, tagged with the correlation id. Never reaches a response body. */
export const logInternalError = (correlationId: string, error: unknown, where: string): void => {
  const detail = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.stderr.write(`[spire] ${correlationId} internal error in ${where}\n${detail}\n`);
};
