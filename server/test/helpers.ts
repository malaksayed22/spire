/** Shared test harness: an in-process server on an ephemeral port with an in-memory database. */
import assert from 'node:assert/strict';

import type {
  AgentRunRequest,
  ApiErrorBody,
  AuditCall,
  ChallengeResponse,
  LoginResponse,
  SessionInfo,
  StreamEvent,
} from '@/contract';
import { parseStreamLine } from '@/contract';
import type { PersonaId } from '@/domain/types';

import { createSpireApp } from '../app';
import type { SpireApp } from '../app';
import { loadConfig } from '../config';
import { SOURCE_IDS } from '../catalog';

export const DEMO_PASSWORD = 'spire-demo';

export type TestServer = {
  app: SpireApp;
  base: string;
  close: () => Promise<void>;
};

export const startServer = async (env: Record<string, string> = {}): Promise<TestServer> => {
  const config = loadConfig({
    SPIRE_DB: ':memory:',
    SPIRE_STEP_DELAY_SCALE: '0',
    SPIRE_ENABLE_DEBUG_ROUTES: '1',
    ...env,
  });
  const app = createSpireApp(config);
  const port = await app.listen(0);
  return { app, base: `http://127.0.0.1:${port}`, close: () => app.close() };
};

export type ApiResult<T> = { status: number; body: T; headers: Headers; text: string };

type CallOptions = { token?: string; body?: unknown; rawBody?: string; headers?: Record<string, string> };

export const call = async <T = unknown>(
  server: TestServer,
  method: string,
  path: string,
  options: CallOptions = {},
): Promise<ApiResult<T>> => {
  const headers: Record<string, string> = { ...options.headers };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  let body: string | undefined;
  if (options.rawBody !== undefined) {
    body = options.rawBody;
    headers['Content-Type'] = 'application/json';
  } else if (options.body !== undefined) {
    body = JSON.stringify(options.body);
    headers['Content-Type'] = 'application/json';
  }
  const response = await fetch(`${server.base}${path}`, { method, headers, body });
  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  return { status: response.status, body: parsed as T, headers: response.headers, text };
};

export type Login = { token: string; session: SessionInfo };

export const login = async (server: TestServer, personaId: PersonaId): Promise<Login> => {
  const result = await call<LoginResponse>(server, 'POST', '/api/auth/login', {
    body: { personaId, password: DEMO_PASSWORD },
  });
  assert.equal(result.status, 200);
  return { token: result.body.token, session: result.body.session };
};

export const expectError = (result: ApiResult<ApiErrorBody>, status: number, code: ApiErrorBody['error']['code']): void => {
  assert.equal(result.status, status, `expected ${status}, got ${result.status}: ${result.text}`);
  assert.equal(result.body.error.code, code);
  assert.match(result.body.error.correlationId, /^COR-[0-9A-F]{8}$/);
};

export const runRequest = (prompt: string, overrides: Partial<AgentRunRequest> = {}): AgentRunRequest => ({
  conversationId: 'conv-test',
  messageId: 'msg-test',
  prompt,
  directive: null,
  invoke: null,
  sources: SOURCE_IDS.filter((id) => id !== 'legacy-asset-register'),
  previousScenarioId: null,
  attachments: [],
  ...overrides,
});

export type RunResult = { status: number; contentType: string | null; events: StreamEvent[]; lines: string[] };

/** Streams a run and parses every line with the contract's parser. Fails the test on an invalid line. */
export const runAgent = async (server: TestServer, token: string, request: AgentRunRequest): Promise<RunResult> => {
  const response = await fetch(`${server.base}/api/agent/run`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  const text = await response.text();
  const lines = text.split('\n').filter((line) => line.length > 0);
  const events: StreamEvent[] = [];
  for (const line of lines) {
    const parsed = parseStreamLine(line);
    assert.ok(parsed.ok, `invalid stream line: ${line.slice(0, 200)}`);
    if (parsed.ok) events.push(parsed.event);
  }
  return { status: response.status, contentType: response.headers.get('content-type'), events, lines };
};

export type ApprovalSummary = { actionId: string; risk: string };

export const findApproval = (events: readonly StreamEvent[]): ApprovalSummary => {
  for (const event of events) {
    if (event.type === 'block' && event.block.kind === 'approval') {
      const actionId = event.block.actionId;
      const risk = event.block.risk;
      assert.ok(typeof actionId === 'string' && actionId.startsWith('ACT-'), 'approval block carries an actionId');
      return { actionId, risk: String(risk) };
    }
  }
  throw new assert.AssertionError({ message: 'no approval block in the stream' });
};

/** Runs a scenario that proposes a write and returns its action. */
export const proposeAction = async (
  server: TestServer,
  token: string,
  request: AgentRunRequest,
): Promise<ApprovalSummary> => {
  const run = await runAgent(server, token, request);
  return findApproval(run.events);
};

export const challenge = (server: TestServer, token: string, actionId: string, password?: string) =>
  call<ChallengeResponse & ApiErrorBody>(server, 'POST', `/api/actions/${actionId}/challenge`, {
    token,
    body: password === undefined ? {} : { password },
  });

export const countRows = (server: TestServer, sql: string, ...params: (string | number)[]): number => {
  const row = server.app.context.db.get(sql, ...params);
  const value = row ? Object.values(row)[0] : 0;
  return typeof value === 'number' ? value : Number(value);
};

export type { AuditCall };
