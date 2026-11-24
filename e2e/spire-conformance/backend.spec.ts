import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test } from '@playwright/test';

import {
  allSourceIds,
  approvalActionId,
  auditCalls,
  login,
  newId,
  runAgent,
  runRequest,
  setMode,
} from './api-helpers';

const TIME_OFF = 'I want to book time off around the long weekend';

test.describe('BE-01 immutable audit pairs', () => {
  test('stores the exact prompt with its tool calls; there is no update or delete endpoint', async ({ request }) => {
    const auth = await login(request, 'cfo');
    const prompt = '  Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies — ünïcode ✓  ';
    const conversationId = newId('ses');
    const run = await runAgent(request, auth, runRequest(prompt, { conversationId, sources: allSourceIds(auth) }));
    expect(run.status).toBe(200);

    const calls = await auditCalls(request, auth, `?sessionId=${conversationId}`);
    expect(calls.length).toBeGreaterThanOrEqual(2);
    for (const call of calls) {
      expect(call.prompt).toBe(prompt); // byte-for-byte, including spaces and unicode
      expect(call.userId).toBeTruthy();
      expect(call.sessionId).toBe(conversationId);
      expect(call.ts).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/); // UTC
      expect(call.tool).toBeTruthy();
      expect(call.requestPayload.length).toBeGreaterThan(0);
      expect(['ok', 'declined', 'failed', 'blocked']).toContain(call.responseStatus);
    }
    const ledgerEvents = run.events.filter((event) => event.type === 'ledger');
    expect(ledgerEvents.length).toBe(calls.length); // the UI ledger events are the stored rows

    const probe = calls[0]!;
    for (const method of ['put', 'patch', 'delete'] as const) {
      for (const path of ['/api/audit', `/api/audit/${probe.id}`]) {
        const response = await request[method](path, { headers: auth.headers, data: { prompt: 'tampered' } });
        expect(response.status(), `${method.toUpperCase()} ${path}`).toBe(405);
        expect(((await response.json()) as { error: { code: string } }).error.code).toBe('audit_immutable');
      }
    }
    const after = await auditCalls(request, auth, `?sessionId=${conversationId}`);
    expect(after.map((c) => c.hash)).toEqual(calls.map((c) => c.hash));

    const verify = await request.get('/api/audit/verify', { headers: auth.headers });
    expect(((await verify.json()) as { intact: boolean }).intact).toBe(true);
  });

  test('the append endpoint stamps user, time and hash itself and cannot rewrite history', async ({ request }) => {
    const auth = await login(request, 'it');
    const response = await request.post('/api/audit', {
      headers: auth.headers,
      data: {
        sessionId: newId('ses'),
        prompt: 'client event',
        tool: 'asset-mgmt',
        operation: 'assets.list_inventory',
        access: 'read',
        protocol: 'json-rpc',
        requestPayload: '{"ok":true}',
        responseStatus: 'ok',
        id: 'ADT-00001',
        userId: 'someone-else',
        ts: '1999-01-01T00:00:00Z',
      },
    });
    expect(response.status()).toBe(201);
    const stored = (await response.json()) as { id: string; userId: string; ts: string; hash: string };
    expect(stored.id).not.toBe('ADT-00001');
    expect(stored.userId).not.toBe('someone-else');
    expect(stored.ts.startsWith('1999')).toBe(false);
    expect(stored.hash).toMatch(/^[0-9a-f]{64}$/);
  });
});

test.describe('BE-02 persona and role injected at login', () => {
  const expected = {
    ceo: { role: 'executive', mode: 'read-only', extra: [] as string[], missing: ['/fleet', '/capex'] },
    cfo: { role: 'finance', mode: 'executing', extra: ['/capex'], missing: ['/fleet'] },
    it: { role: 'it', mode: 'executing', extra: ['/fleet'], missing: ['/capex'] },
  } as const;

  for (const personaId of ['ceo', 'cfo', 'it'] as const) {
    test(`${personaId}: session carries role, name, title, flat menu, seeds and default mode`, async ({ request }) => {
      const { session } = await login(request, personaId);
      const want = expected[personaId];
      expect(session.role).toBe(want.role);
      expect(session.displayName.length).toBeGreaterThan(2);
      expect(session.title.length).toBeGreaterThan(2);
      expect(session.defaultMode).toBe(want.mode);
      expect(session.mode).toBe(want.mode);
      expect(session.suggestionSeeds.length).toBeGreaterThanOrEqual(3);
      const routes = session.menu.map((item) => item.route);
      for (const route of ['/', '/workspaces', '/decisions', '/agent-studio', ...want.extra]) expect(routes).toContain(route);
      for (const route of want.missing) expect(routes).not.toContain(route);
      expect(session.menu.map((item) => item.label)).not.toContain('History');
    });
  }

  test('a wrong password is refused and the three roles get different suggestion seeds', async ({ request }) => {
    const bad = await request.post('/api/auth/login', { data: { personaId: 'cfo', password: 'nope' } });
    expect(bad.status()).toBe(401);
    const seeds = await Promise.all((['ceo', 'cfo', 'it'] as const).map(async (p) => (await login(request, p)).session.suggestionSeeds.join('|')));
    expect(new Set(seeds).size).toBe(3);
  });
});

test.describe('BE-03 contextual memory persisted per session', () => {
  test('a conversation saved through the API is returned by id, by list and by content search; other users cannot read it', async ({ request }) => {
    const auth = await login(request, 'cfo');
    const id = newId('ses');
    const now = Date.now();
    const conversation = {
      id,
      title: 'Persistence probe',
      createdAt: now,
      updatedAt: now,
      messages: [{ id: newId('msg'), role: 'user', at: now, text: 'zebra-quartz-7731 marker sentence', attachments: [] }],
    };
    const put = await request.put(`/api/conversations/${id}`, { headers: auth.headers, data: conversation });
    expect(put.ok()).toBe(true);

    const fetched = await request.get(`/api/conversations/${id}`, { headers: auth.headers });
    expect(((await fetched.json()) as { messages: unknown[] }).messages).toHaveLength(1);

    const byContent = await request.get('/api/conversations?q=zebra-quartz-7731', { headers: auth.headers });
    expect(((await byContent.json()) as { id: string }[]).map((c) => c.id)).toContain(id);

    const other = await login(request, 'it');
    const denied = await request.get(`/api/conversations/${id}`, { headers: other.headers });
    expect([403, 404]).toContain(denied.status());
  });
});

test.describe('BE-04 confirmation gate is enforced by the server', () => {
  test('rejects a write without a token, with a foreign token, on replay, and while read-only', async ({ request }) => {
    const auth = await login(request, 'it'); // default mode: executing
    const first = await runAgent(request, auth, runRequest(TIME_OFF, { sources: allSourceIds(auth) }));
    const second = await runAgent(request, auth, runRequest(TIME_OFF, { sources: allSourceIds(auth) }));
    const actionA = approvalActionId(first.events);
    const actionB = approvalActionId(second.events);
    expect(actionA).toBeTruthy();
    expect(actionB).toBeTruthy();
    const writesBefore = (await auditCalls(request, auth)).filter((c) => c.access === 'write' && c.responseStatus === 'ok').length;

    const noToken = await request.post(`/api/actions/${actionA}/execute`, { headers: auth.headers, data: {} });
    expect(noToken.status()).toBe(403);
    expect(((await noToken.json()) as { error: { code: string } }).error.code).toBe('confirmation_required');

    const challengeA = await request.post(`/api/actions/${actionA}/challenge`, { headers: auth.headers, data: {} });
    expect(challengeA.ok()).toBe(true);
    const tokenA = ((await challengeA.json()) as { confirmToken: string }).confirmToken;

    const foreign = await request.post(`/api/actions/${actionB}/execute`, { headers: auth.headers, data: { confirmToken: tokenA } });
    expect(foreign.status()).toBe(403);
    expect(((await foreign.json()) as { error: { code: string } }).error.code).toBe('confirmation_invalid');

    const ok = await request.post(`/api/actions/${actionA}/execute`, { headers: auth.headers, data: { confirmToken: tokenA } });
    expect(ok.ok()).toBe(true);

    const replay = await request.post(`/api/actions/${actionA}/execute`, { headers: auth.headers, data: { confirmToken: tokenA } });
    expect([403, 409]).toContain(replay.status());
    expect(['confirmation_used', 'already_decided']).toContain(((await replay.json()) as { error: { code: string } }).error.code);

    const writesAfter = (await auditCalls(request, auth)).filter((c) => c.access === 'write' && c.responseStatus === 'ok').length;
    expect(writesAfter - writesBefore).toBe(1); // exactly one write for four attempts

    await setMode(request, auth, 'read-only');
    const blocked = await request.post(`/api/actions/${actionB}/challenge`, { headers: auth.headers, data: {} });
    expect(blocked.status()).toBe(403);
    expect(((await blocked.json()) as { error: { code: string } }).error.code).toBe('read_only_mode');
    await setMode(request, auth, 'executing');
  });

  test('two simultaneous executes with one valid token produce exactly one write; declining writes nothing', async ({ request }) => {
    const auth = await login(request, 'cfo');
    const run = await runAgent(request, auth, runRequest(TIME_OFF, { sources: allSourceIds(auth) }));
    const action = approvalActionId(run.events);
    const challenge = await request.post(`/api/actions/${action}/challenge`, { headers: auth.headers, data: {} });
    const { confirmToken } = (await challenge.json()) as { confirmToken: string };
    const results = await Promise.all([
      request.post(`/api/actions/${action}/execute`, { headers: auth.headers, data: { confirmToken } }),
      request.post(`/api/actions/${action}/execute`, { headers: auth.headers, data: { confirmToken } }),
    ]);
    expect(results.filter((r) => r.ok())).toHaveLength(1);

    const declineRun = await runAgent(request, auth, runRequest(TIME_OFF, { sources: allSourceIds(auth) }));
    const declineAction = approvalActionId(declineRun.events);
    const before = (await auditCalls(request, auth)).filter((c) => c.access === 'write' && c.responseStatus === 'ok').length;
    const declined = await request.post(`/api/actions/${declineAction}/decline`, { headers: auth.headers, data: {} });
    expect(declined.ok()).toBe(true);
    const calls = await auditCalls(request, auth);
    expect(calls.filter((c) => c.access === 'write' && c.responseStatus === 'ok')).toHaveLength(before);
    expect(calls.some((c) => c.responseStatus === 'declined')).toBe(true);
  });

  test('a destructive action needs the account password at the server', async ({ request }) => {
    const auth = await login(request, 'it');
    const run = await runAgent(
      request,
      auth,
      runRequest('Delete the user account for Jordan', { sources: allSourceIds(auth), directive: { scenarioId: 'delete-account', params: { user: 'j.alvarez' } } }),
    );
    const action = approvalActionId(run.events);
    expect(action).toBeTruthy();
    const none = await request.post(`/api/actions/${action}/challenge`, { headers: auth.headers, data: {} });
    expect(none.status()).toBe(403);
    const wrong = await request.post(`/api/actions/${action}/challenge`, { headers: auth.headers, data: { password: 'wrong' } });
    expect(wrong.status()).toBe(403);
    const right = await request.post(`/api/actions/${action}/challenge`, { headers: auth.headers, data: { password: 'spire-demo' } });
    expect(right.ok()).toBe(true);
  });
});

test.describe('BE-05 the client never talks to systems of record', () => {
  test('the shipped web bundle has no Odoo, DynamoDB or AWS endpoints or credentials', async () => {
    const root = join(process.cwd(), 'dist', '_expo', 'static', 'js', 'web');
    const files = readdirSync(root).filter((name) => name.endsWith('.js'));
    expect(files.length).toBeGreaterThan(0);
    const bundle = files.map((name) => readFileSync(join(root, name), 'utf8')).join('\n');
    for (const forbidden of [/amazonaws\.com/i, /dynamodb\./i, /\bAKIA[0-9A-Z]{16}\b/, /xmlrpc\/2\//i, /odoo\.[a-z]+\/jsonrpc/i, /aws-sdk/i, /bedrock-runtime/i]) {
      expect(bundle, String(forbidden)).not.toMatch(forbidden);
    }
  });
});

test.describe('BE-06 no stack traces or internal errors reach the client', () => {
  test('a server fault returns the fixed message and a correlation id, nothing else', async ({ request }) => {
    const auth = await login(request, 'cfo');
    const response = await request.get('/api/_debug/throw', { headers: auth.headers });
    expect(response.status()).toBe(500);
    const text = await response.text();
    const body = JSON.parse(text) as { error: { code: string; message: string; correlationId: string } };
    expect(body.error.code).toBe('internal_error');
    expect(body.error.correlationId).toMatch(/^COR-/);
    for (const leak of [/\bat\s+\S+\s+\(/, /\.tsx?:\d+/, /node_modules/, /Error:/, /sqlite/i, /C:\\/]) expect(text).not.toMatch(leak);

    const malformed = await request.post('/api/agent/run', { headers: { ...auth.headers, 'Content-Type': 'application/json' }, data: '{not json' });
    expect(malformed.status()).toBe(400);
    expect(await malformed.text()).not.toMatch(/SyntaxError|Unexpected token|at\s+\S+\s+\(/);
  });
});

test.describe('DP-12 role scoping is enforced by the server, not only hidden', () => {
  test('fleet is IT only, CapEx is finance only, other roles get 403', async ({ request }) => {
    const [ceo, cfo, it] = await Promise.all([login(request, 'ceo'), login(request, 'cfo'), login(request, 'it')]);
    expect((await request.get('/api/fleet', { headers: it.headers })).status()).toBe(200);
    expect((await request.get('/api/fleet', { headers: ceo.headers })).status()).toBe(403);
    expect((await request.get('/api/fleet', { headers: cfo.headers })).status()).toBe(403);
    expect((await request.get('/api/capex', { headers: cfo.headers })).status()).toBe(200);
    expect((await request.get('/api/capex', { headers: ceo.headers })).status()).toBe(403);
    expect((await request.get('/api/capex', { headers: it.headers })).status()).toBe(403);
    expect((await request.get('/api/fleet')).status()).toBe(401);
    const fleet = (await (await request.get('/api/fleet', { headers: it.headers })).json()) as unknown[];
    expect(fleet).toHaveLength(50);
  });
});
