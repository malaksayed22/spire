import type { ApiErrorCode } from '@/contract/api';

export type ClientErrorCode = ApiErrorCode | 'network_error' | 'invalid_payload' | 'connection_lost';

/** A failed API call, already reduced to the safe fields the server (or the client) exposes. */
export class ApiError extends Error {
  readonly code: ClientErrorCode;
  readonly correlationId: string;
  readonly status: number;

  constructor(code: ClientErrorCode, message: string, correlationId: string, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.correlationId = correlationId;
    this.status = status;
  }
}

const HEX = '0123456789ABCDEF';

/** Client-side reference in the same shape as the server's (`COR-` + 8 upper-case hex). Used when no server id exists. */
export const newClientCorrelationId = (): string => {
  let suffix = '';
  for (let index = 0; index < 8; index += 1) suffix += HEX[Math.floor(Math.random() * 16)];
  return `COR-${suffix}`;
};

export const isApiError = (value: unknown): value is ApiError => value instanceof ApiError;
