/** Minimal router and request helpers on top of node:http. No framework. */
import type { IncomingMessage, ServerResponse } from 'node:http';

import type { z } from 'zod';

import type { AuthContext } from './auth';
import type { AppContext } from './context';
import type { Role } from './db';
import { ApiError } from './errors';

export const DEFAULT_BODY_LIMIT = 256 * 1024;

export type RouteRequest = {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  params: Readonly<Record<string, string>>;
  correlationId: string;
  app: AppContext;
  /** Present on every route that is not public. */
  auth: AuthContext;
  /** Reads and validates the JSON body. Throws 400 invalid_request on malformed JSON or a failed schema. */
  body: <S extends z.ZodType>(schema: S, options?: { limit?: number }) => Promise<z.output<S>>;
};

export type RouteHandler = (request: RouteRequest) => Promise<void> | void;

export type RouteOptions = {
  /** Default true. */
  auth?: boolean;
  /** When set, the caller's role must be one of these, else 403 forbidden_role. */
  roles?: readonly Role[];
};

type Route = {
  method: string;
  pattern: RegExp;
  keys: readonly string[];
  options: RouteOptions;
  handler: RouteHandler;
};

export type Router = {
  add: (method: string, path: string, options: RouteOptions, handler: RouteHandler) => void;
  get: (path: string, options: RouteOptions, handler: RouteHandler) => void;
  post: (path: string, options: RouteOptions, handler: RouteHandler) => void;
  put: (path: string, options: RouteOptions, handler: RouteHandler) => void;
  delete: (path: string, options: RouteOptions, handler: RouteHandler) => void;
  find: (method: string, pathname: string) => { route: Route; params: Record<string, string> } | null;
};

const compile = (path: string): { pattern: RegExp; keys: string[] } => {
  const keys: string[] = [];
  const source = path.replace(/:([A-Za-z]+)/g, (_match, key: string) => {
    keys.push(key);
    return '([^/]+)';
  });
  return { pattern: new RegExp(`^${source}/?$`), keys };
};

export const createRouter = (): Router => {
  const routes: Route[] = [];
  const add: Router['add'] = (method, path, options, handler) => {
    const { pattern, keys } = compile(path);
    routes.push({ method, pattern, keys, options, handler });
  };
  return {
    add,
    get: (path, options, handler) => add('GET', path, options, handler),
    post: (path, options, handler) => add('POST', path, options, handler),
    put: (path, options, handler) => add('PUT', path, options, handler),
    delete: (path, options, handler) => add('DELETE', path, options, handler),
    find: (method, pathname) => {
      for (const route of routes) {
        if (route.method !== method) continue;
        const match = route.pattern.exec(pathname);
        if (!match) continue;
        const params: Record<string, string> = {};
        route.keys.forEach((key, index) => {
          params[key] = decodeURIComponent(match[index + 1] ?? '');
        });
        return { route, params };
      }
      return null;
    },
  };
};

export const readBody = async (req: IncomingMessage, limit: number): Promise<string> => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer: Buffer = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    size += buffer.length;
    if (size > limit) throw new ApiError(413, 'invalid_request', 'The request body is too large.');
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
};

const describeIssues = (error: z.ZodError): string => {
  const fields = [...new Set(error.issues.map((issue) => issue.path.join('.') || 'body'))];
  return `The request is invalid. Check: ${fields.join(', ')}.`;
};

export const parseJsonBody = async <S extends z.ZodType>(
  req: IncomingMessage,
  schema: S,
  limit: number,
): Promise<z.output<S>> => {
  const raw = await readBody(req, limit);
  let value: unknown;
  if (raw.trim() !== '') {
    try {
      value = JSON.parse(raw);
    } catch {
      throw new ApiError(400, 'invalid_request', 'The request body is not valid JSON.');
    }
  }
  const result = schema.safeParse(value);
  if (!result.success) throw new ApiError(400, 'invalid_request', describeIssues(result.error));
  return result.data;
};

export const sendJson = (
  res: ServerResponse,
  status: number,
  body: unknown,
  headers: Readonly<Record<string, string>> = {},
): void => {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(payload);
};
