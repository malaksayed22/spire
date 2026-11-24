import type { APIRequestContext } from '@playwright/test';

import type { AgentRunRequest, AuditCall, LoginResponse, SessionInfo, StreamEvent } from '../../src/contract';

export type PersonaId = 'ceo' | 'cfo' | 'it';
export const DEMO_PASSWORD = 'spire-demo';

export type Auth = { token: string; session: SessionInfo; headers: { Authorization: string } };

export const login = async (request: APIRequestContext, personaId: PersonaId): Promise<Auth> => {
  const response = await request.post('/api/auth/login', { data: { personaId, password: DEMO_PASSWORD } });
  if (!response.ok()) throw new Error(`login ${personaId} failed: ${response.status()}`);
  const body = (await response.json()) as LoginResponse;
  return { token: body.token, session: body.session, headers: { Authorization: `Bearer ${body.token}` } };
};

export const setMode = async (request: APIRequestContext, auth: Auth, mode: 'read-only' | 'executing'): Promise<void> => {
  const response = await request.put('/api/session/mode', { headers: auth.headers, data: { mode } });
  if (!response.ok()) throw new Error(`setMode ${mode} failed: ${response.status()}`);
};

let counter = 0;
export const newId = (prefix: string): string => `${prefix}_e2e_${Date.now().toString(36)}_${counter++}`;

export const runRequest = (prompt: string, overrides: Partial<AgentRunRequest> = {}): AgentRunRequest => ({
  conversationId: newId('ses'),
  messageId: newId('msg'),
  prompt,
  directive: null,
  invoke: null,
  sources: [],
  previousScenarioId: null,
  attachments: [],
  ...overrides,
});

export const allSourceIds = (auth: Auth): string[] => auth.session.sources.filter((s) => s.enabled).map((s) => s.id);

/** Runs one agent request and returns every NDJSON line, parsed. */
export const runAgent = async (
  request: APIRequestContext,
  auth: Auth,
  body: AgentRunRequest,
): Promise<{ status: number; contentType: string; events: StreamEvent[]; raw: string }> => {
  const response = await request.post('/api/agent/run', { headers: auth.headers, data: body });
  const raw = await response.text();
  const events = raw
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as StreamEvent);
  return { status: response.status(), contentType: response.headers()['content-type'] ?? '', events, raw };
};

export const approvalActionId = (events: readonly StreamEvent[]): string | null => {
  for (const event of events) {
    if (event.type === 'block' && event.block.kind === 'approval' && typeof event.block.actionId === 'string') {
      return event.block.actionId;
    }
  }
  return null;
};

export const auditCalls = async (request: APIRequestContext, auth: Auth, query = ''): Promise<AuditCall[]> => {
  const response = await request.get(`/api/audit${query}`, { headers: auth.headers });
  return (await response.json()) as AuditCall[];
};
