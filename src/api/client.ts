import { z } from 'zod';

import { apiUrl } from './config';
import { ApiError, newClientCorrelationId } from './errors';
import type { ClientErrorCode } from './errors';

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

type RequestOptions = {
  method?: HttpMethod;
  body?: unknown;
  signal?: AbortSignal;
};

const errorBodySchema = z.object({
  error: z.object({ code: z.string(), message: z.string(), correlationId: z.string() }),
});

const NETWORK_MESSAGE = 'The server could not be reached. Check your connection and try again.';
const UNREADABLE_MESSAGE = 'Something went wrong on our side. Quote the reference if you contact support.';

const KNOWN_CODES: readonly ClientErrorCode[] = [
  'unauthenticated',
  'invalid_credentials',
  'forbidden_role',
  'not_found',
  'invalid_request',
  'read_only_mode',
  'confirmation_required',
  'confirmation_invalid',
  'confirmation_used',
  'already_decided',
  'audit_immutable',
  'internal_error',
];

const isKnownCode = (code: string): code is ClientErrorCode => KNOWN_CODES.some((known) => known === code);

let authToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export const setAuthToken = (token: string | null): void => {
  authToken = token;
};

export const getAuthToken = (): string | null => authToken;

/** Called when an authenticated request comes back 401, so the app can drop the stale session. */
export const setUnauthorizedHandler = (handler: (() => void) | null): void => {
  unauthorizedHandler = handler;
};

export const notifyUnauthorized = (): void => unauthorizedHandler?.();

export const authHeaders = (): Record<string, string> => (authToken ? { Authorization: `Bearer ${authToken}` } : {});

/** Reads an error response into an ApiError. Anything that is not the contract's error shape becomes `internal_error`. */
export const errorFromResponse = async (response: Pick<Response, 'status' | 'json'>): Promise<ApiError> => {
  let raw: unknown = null;
  try {
    raw = await response.json();
  } catch {
    raw = null;
  }
  const parsed = errorBodySchema.safeParse(raw);
  if (parsed.success) {
    const { code, message, correlationId } = parsed.data.error;
    return new ApiError(isKnownCode(code) ? code : 'internal_error', message, correlationId, response.status);
  }
  return new ApiError('internal_error', UNREADABLE_MESSAGE, newClientCorrelationId(), response.status);
};

export const networkError = (): ApiError => new ApiError('network_error', NETWORK_MESSAGE, newClientCorrelationId());

/** JSON request to the Spire API. Throws ApiError for every non-2xx response and every transport failure. */
export const apiFetch = async (path: string, { method = 'GET', body, signal }: RequestOptions = {}): Promise<unknown> => {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      method,
      signal,
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...authHeaders(),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw networkError();
  }

  if (!response.ok) {
    const error = await errorFromResponse(response);
    if (response.status === 401 && authToken !== null && path !== '/auth/login') notifyUnauthorized();
    throw error;
  }

  if (response.status === 204) return null;
  try {
    return await response.json();
  } catch {
    throw new ApiError('internal_error', UNREADABLE_MESSAGE, newClientCorrelationId(), response.status);
  }
};

/** Like apiFetch, but validates the body against a schema; a mismatch is an `invalid_payload` error. */
export const apiRequest = async <Output>(
  schema: z.ZodType<Output>,
  path: string,
  options: RequestOptions = {},
): Promise<Output> => {
  const raw = await apiFetch(path, options);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError('invalid_payload', 'The server sent data in an unexpected shape.', newClientCorrelationId());
  }
  return parsed.data;
};
