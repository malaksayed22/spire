/** Builds the HTTP server: CORS, routing, authentication, error masking and optional static hosting. */
import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import type { AgentAdapter } from './adapters/AgentAdapter';
import { createMockAdapter } from './adapters/mock';
import { authenticate, createFailureLimiter, seedAccounts } from './auth';
import type { ServerConfig } from './config';
import type { AppContext } from './context';
import { createStore, openDb } from './db';
import { ApiError, errorBody, INTERNAL_ERROR_MESSAGE, logInternalError, newCorrelationId } from './errors';
import { createRouter, DEFAULT_BODY_LIMIT, parseJsonBody, sendJson } from './http';
import type { RouteRequest } from './http';
import { nowIso } from './ids';
import { registerActionRoutes, PASSWORD_FAILURES_PER_MINUTE } from './routes/actions';
import { registerAgentRoutes } from './routes/agent';
import { registerAuditRoutes } from './routes/audit';
import { registerAuthRoutes } from './routes/auth';
import { registerConversationRoutes } from './routes/conversations';
import { registerPageRoutes } from './routes/pages';

const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

const MIME_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

export type SpireApp = {
  server: Server;
  context: AppContext;
  /** Starts listening and resolves with the bound port (use port 0 for an ephemeral one). */
  listen: (port?: number) => Promise<number>;
  close: () => Promise<void>;
};

const applyCors = (req: IncomingMessage, res: ServerResponse): void => {
  const origin = req.headers.origin;
  if (origin && LOCAL_ORIGIN.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Max-Age', '600');
  }
  res.setHeader('Vary', 'Origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
};

const sendError = (res: ServerResponse, error: unknown, correlationId: string, where: string): void => {
  if (res.headersSent) {
    if (!res.writableEnded) res.end();
    return;
  }
  if (error instanceof ApiError) {
    sendJson(res, error.status, errorBody(error.code, error.message, correlationId), error.headers);
    return;
  }
  logInternalError(correlationId, error, where);
  sendJson(res, 500, errorBody('internal_error', INTERNAL_ERROR_MESSAGE, correlationId));
};

const isAuditPath = (pathname: string): boolean => pathname === '/api/audit' || pathname.startsWith('/api/audit/');

const serveStatic = async (staticDir: string, pathname: string, res: ServerResponse, method: string): Promise<boolean> => {
  const root = path.resolve(staticDir);
  let relative: string;
  try {
    relative = decodeURIComponent(pathname);
  } catch {
    return false;
  }
  const candidate = path.resolve(root, `.${path.sep}${relative}`);
  const insideRoot = candidate === root || candidate.startsWith(root + path.sep);
  const file = insideRoot && existsSync(candidate) && statSync(candidate).isFile() ? candidate : path.join(root, 'index.html');
  if (!existsSync(file)) return false;
  const content = await readFile(file);
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': content.length,
    'Cache-Control': file.endsWith('index.html') ? 'no-cache' : 'public, max-age=3600',
  });
  res.end(method === 'HEAD' ? undefined : content);
  return true;
};

export const createSpireApp = (config: ServerConfig, adapter: AgentAdapter = createMockAdapter()): SpireApp => {
  const db = openDb(config.dbPath);
  const store = createStore(db);
  seedAccounts(store);
  store.actions.recoverInterrupted();
  store.sessions.deleteExpired(nowIso());

  const context: AppContext = {
    config,
    db,
    store,
    adapter,
    passwordLimiter: createFailureLimiter(PASSWORD_FAILURES_PER_MINUTE, 60_000),
    loginLimiter: createFailureLimiter(10, 60_000),
  };

  const router = createRouter();
  registerPageRoutes(router);
  registerAuthRoutes(router);
  registerConversationRoutes(router);
  registerAgentRoutes(router);
  registerActionRoutes(router);
  registerAuditRoutes(router);
  if (config.enableDebugRoutes) {
    router.get('/api/_debug/throw', { auth: false }, () => {
      throw new Error('debug failure: SELECT secret FROM users at C:\\srv\\spire\\server\\db.ts:42');
    });
  }

  const handleApi = async (req: IncomingMessage, res: ServerResponse, url: URL, correlationId: string): Promise<void> => {
    const method = req.method ?? 'GET';
    // The audit tables never change, so even an unauthenticated probe gets the same answer.
    if (isAuditPath(url.pathname) && (method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      throw new ApiError(405, 'audit_immutable', 'The audit trail is append-only and cannot be changed or removed.', {
        Allow: 'GET, POST',
      });
    }

    const found = router.find(method, url.pathname);
    if (!found) throw new ApiError(404, 'not_found', 'That endpoint does not exist.');
    const { route, params } = found;

    const auth = route.options.auth === false ? null : authenticate(store, req.headers.authorization);
    if (auth && route.options.roles && !route.options.roles.includes(auth.user.role)) {
      throw new ApiError(403, 'forbidden_role', 'Your role does not have access to this resource.');
    }

    const request: RouteRequest = {
      req,
      res,
      url,
      params,
      correlationId,
      app: context,
      // Public routes never read `auth`; a handler that does gets a 401 instead of a null.
      get auth() {
        if (!auth) throw new ApiError(401, 'unauthenticated', 'Sign in to continue.');
        return auth;
      },
      body: (schema, options) => parseJsonBody(req, schema, options?.limit ?? DEFAULT_BODY_LIMIT),
    };
    await route.handler(request);
  };

  const server = createServer((req, res) => {
    const correlationId = newCorrelationId();
    void (async () => {
      try {
        applyCors(req, res);
        if (req.method === 'OPTIONS') {
          res.writeHead(204);
          res.end();
          return;
        }
        const url = new URL(req.url ?? '/', 'http://localhost');
        if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
          await handleApi(req, res, url, correlationId);
          return;
        }
        const method = req.method ?? 'GET';
        if (config.staticDir && (method === 'GET' || method === 'HEAD')) {
          if (await serveStatic(config.staticDir, url.pathname, res, method)) return;
        }
        throw new ApiError(404, 'not_found', 'That page does not exist.');
      } catch (error) {
        sendError(res, error, correlationId, `${req.method ?? '?'} request`);
      }
    })();
  });

  return {
    server,
    context,
    listen: (port = config.port) =>
      new Promise<number>((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, () => {
          const address = server.address();
          resolve((address as AddressInfo).port);
        });
      }),
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => {
          db.raw.close();
          resolve();
        });
      }),
  };
};
