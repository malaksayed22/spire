import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import type {
  ApiErrorBody,
  CapexRequest,
  Conversation,
  ConversationSummary,
  FleetServer,
  HealthResponse,
  LoginResponse,
  SessionInfo,
  ToolDescriptor,
  Workspace,
} from '@/contract';

import { call, expectError, login, startServer } from './helpers';
import type { Login, TestServer } from './helpers';

describe('authentication, roles and persisted data', () => {
  let server: TestServer;
  let ceo: Login;
  let cfo: Login;
  let itLead: Login;

  before(async () => {
    server = await startServer();
    ceo = await login(server, 'ceo');
    cfo = await login(server, 'cfo');
    itLead = await login(server, 'it');
  });
  after(async () => server.close());

  it('injects persona, role, flat menu, suggestions, mode and sources at login', () => {
    assert.equal(ceo.session.displayName, 'Maya Chen');
    assert.equal(ceo.session.title, 'Chief Executive Officer');
    assert.equal(ceo.session.role, 'executive');
    assert.equal(ceo.session.defaultMode, 'read-only');
    assert.equal(ceo.session.mode, 'read-only');
    assert.equal(cfo.session.defaultMode, 'executing');
    assert.equal(itLead.session.displayName, 'Lina Park');

    const labels = (session: SessionInfo) => session.menu.map((item) => item.label);
    assert.deepEqual(labels(ceo.session), ['Playground', 'Workspaces', 'Decisions', 'Agent Studio']);
    assert.deepEqual(labels(cfo.session), ['Playground', 'Workspaces', 'Decisions', 'Agent Studio', 'CapEx Approvals']);
    assert.deepEqual(labels(itLead.session), ['Playground', 'Workspaces', 'Decisions', 'Agent Studio', 'Fleet Management']);
    assert.ok(!ceo.session.menu.some((item) => item.label === 'History'));
    assert.deepEqual(
      ceo.session.menu.map((item) => item.route),
      ['/', '/workspaces', '/decisions', '/agent-studio'],
    );
    assert.ok(cfo.session.suggestionSeeds.length >= 3);

    const legacy = ceo.session.sources.find((source) => source.id === 'legacy-asset-register');
    assert.equal(legacy?.enabled, false);
    assert.equal(ceo.session.sources.filter((source) => source.enabled).length, 5);
    assert.equal(ceo.session.sources.find((source) => source.id === 'internal-it-db')?.label, 'Internal IT Database');
  });

  it('rejects a wrong password and a missing token', async () => {
    expectError(
      await call<ApiErrorBody>(server, 'POST', '/api/auth/login', { body: { personaId: 'ceo', password: 'nope' } }),
      401,
      'invalid_credentials',
    );
    expectError(await call<ApiErrorBody>(server, 'GET', '/api/auth/me'), 401, 'unauthenticated');
    expectError(await call<ApiErrorBody>(server, 'GET', '/api/auth/me', { token: 'f'.repeat(64) }), 401, 'unauthenticated');
  });

  it('stores only a scrypt hash of the password', () => {
    const rows = server.app.context.db.all('SELECT password_hash FROM users');
    assert.equal(rows.length, 3);
    for (const row of rows) {
      assert.match(String(row.password_hash), /^scrypt\$[0-9a-f]+\$[0-9a-f]+$/);
      assert.ok(!String(row.password_hash).includes('spire-demo'));
    }
  });

  it('logs out and invalidates the token', async () => {
    const temp = await login(server, 'ceo');
    assert.equal((await call(server, 'POST', '/api/auth/logout', { token: temp.token })).status, 200);
    expectError(await call<ApiErrorBody>(server, 'GET', '/api/auth/me', { token: temp.token }), 401, 'unauthenticated');
  });

  it('switches persona with a new token and the new persona session data', async () => {
    const temp = await login(server, 'ceo');
    const switched = await call<LoginResponse>(server, 'POST', '/api/auth/switch', {
      token: temp.token,
      body: { personaId: 'it' },
    });
    assert.equal(switched.status, 200);
    assert.equal(switched.body.session.personaId, 'it');
    assert.ok(switched.body.session.menu.some((item) => item.route === '/fleet'));
    expectError(await call<ApiErrorBody>(server, 'GET', '/api/auth/me', { token: temp.token }), 401, 'unauthenticated');
  });

  it('refuses persona switching when SPIRE_DEMO=0', async () => {
    const locked = await startServer({ SPIRE_DEMO: '0' });
    try {
      const user = await login(locked, 'ceo');
      expectError(
        await call<ApiErrorBody>(locked, 'POST', '/api/auth/switch', { token: user.token, body: { personaId: 'it' } }),
        403,
        'forbidden_role',
      );
    } finally {
      await locked.close();
    }
  });

  it('gates fleet to IT and capex to finance with forbidden_role', async () => {
    expectError(await call<ApiErrorBody>(server, 'GET', '/api/fleet', { token: ceo.token }), 403, 'forbidden_role');
    expectError(await call<ApiErrorBody>(server, 'GET', '/api/capex', { token: ceo.token }), 403, 'forbidden_role');
    expectError(await call<ApiErrorBody>(server, 'GET', '/api/fleet', { token: cfo.token }), 403, 'forbidden_role');
    expectError(await call<ApiErrorBody>(server, 'GET', '/api/capex', { token: itLead.token }), 403, 'forbidden_role');

    const fleet = await call<FleetServer[]>(server, 'GET', '/api/fleet', { token: itLead.token });
    assert.equal(fleet.status, 200);
    assert.equal(fleet.body.length, 50);
    assert.ok(fleet.body.every((entry) => /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(entry.mac)));

    const capex = await call<CapexRequest[]>(server, 'GET', '/api/capex', { token: cfo.token });
    assert.equal(capex.status, 200);
    assert.ok(capex.body.length >= 8);
    assert.deepEqual(new Set(capex.body.map((entry) => entry.status)), new Set(['pending', 'approved', 'declined']));
  });

  it('seeds demo conversations and workspaces per persona, without audit rows', async () => {
    for (const user of [ceo, cfo, itLead]) {
      const list = await call<ConversationSummary[]>(server, 'GET', '/api/conversations', { token: user.token });
      assert.ok(list.body.length >= 2 && list.body.length <= 3, `${user.session.personaId} has ${list.body.length}`);
      const workspaces = await call<Workspace[]>(server, 'GET', '/api/workspaces', { token: user.token });
      assert.equal(workspaces.body.length, 2);
    }
  });

  it('keeps conversations private, searchable by message text, and bounded to 2 MB', async () => {
    const conversation = {
      id: 'conv-private',
      title: 'Quarterly review',
      createdAt: 1,
      updatedAt: 5,
      messages: [
        { id: 'm1', role: 'user', at: 1, text: 'Find the Zürich Contract', attachments: [] },
        {
          id: 'm2',
          role: 'assistant',
          at: 2,
          status: 'complete',
          scenarioId: 'fallback',
          expects: 'text',
          steps: [],
          blocks: [{ id: 'b1', kind: 'text', text: 'Nothing about Basel here' }],
          citations: [],
          followUps: [],
        },
      ],
    };
    const saved = await call<Conversation>(server, 'PUT', '/api/conversations/conv-private', { token: cfo.token, body: conversation });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body, conversation);

    const byUser = await call<ConversationSummary[]>(server, 'GET', '/api/conversations?q=zÜRICH', { token: cfo.token });
    assert.deepEqual(byUser.body.map((entry) => entry.id), ['conv-private']);
    const byAnswer = await call<ConversationSummary[]>(server, 'GET', '/api/conversations?q=basel', { token: cfo.token });
    assert.deepEqual(byAnswer.body.map((entry) => entry.id), ['conv-private']);
    const byTitle = await call<ConversationSummary[]>(server, 'GET', '/api/conversations?q=Quarterly%20review', { token: cfo.token });
    assert.equal(byTitle.body.length, 1);
    assert.equal((await call<ConversationSummary[]>(server, 'GET', '/api/conversations?q=nomatch', { token: cfo.token })).body.length, 0);

    // Another user cannot read, overwrite or delete it, and does not see it listed.
    expectError(await call<ApiErrorBody>(server, 'GET', '/api/conversations/conv-private', { token: itLead.token }), 404, 'not_found');
    expectError(
      await call<ApiErrorBody>(server, 'PUT', '/api/conversations/conv-private', { token: itLead.token, body: conversation }),
      404,
      'not_found',
    );
    expectError(await call<ApiErrorBody>(server, 'DELETE', '/api/conversations/conv-private', { token: itLead.token }), 404, 'not_found');
    const others = await call<ConversationSummary[]>(server, 'GET', '/api/conversations?q=basel', { token: itLead.token });
    assert.equal(others.body.length, 0);
    assert.equal((await call(server, 'GET', '/api/conversations/conv-private', { token: cfo.token })).status, 200);

    const huge = { ...conversation, id: 'conv-huge', messages: [{ id: 'm', role: 'user', at: 1, text: 'x'.repeat(2.1 * 1024 * 1024) }] };
    const rejected = await call<ApiErrorBody>(server, 'PUT', '/api/conversations/conv-huge', { token: cfo.token, body: huge });
    assert.equal(rejected.status, 413);
    assert.equal(rejected.body.error.code, 'invalid_request');

    assert.equal((await call(server, 'DELETE', '/api/conversations/conv-private', { token: cfo.token })).status, 200);
    expectError(await call<ApiErrorBody>(server, 'GET', '/api/conversations/conv-private', { token: cfo.token }), 404, 'not_found');
  });

  it('creates and deletes workspaces per user', async () => {
    const created = await call<Workspace>(server, 'POST', '/api/workspaces', {
      token: ceo.token,
      body: { name: 'Board pack', description: 'Monthly', prompt: 'Show decisions' },
    });
    assert.equal(created.status, 201);
    assert.equal((await call<Workspace[]>(server, 'GET', '/api/workspaces', { token: ceo.token })).body.length, 3);
    expectError(await call<ApiErrorBody>(server, 'DELETE', `/api/workspaces/${created.body.id}`, { token: cfo.token }), 404, 'not_found');
    assert.equal((await call(server, 'DELETE', `/api/workspaces/${created.body.id}`, { token: ceo.token })).status, 200);
    expectError(
      await call<ApiErrorBody>(server, 'POST', '/api/workspaces', { token: ceo.token, body: { name: '', description: '', prompt: '' } }),
      400,
      'invalid_request',
    );
  });

  it('serves commands, tools, sources and an unauthenticated health check', async () => {
    const health = await call<HealthResponse>(server, 'GET', '/api/health');
    assert.deepEqual({ status: health.body.status, adapter: health.body.adapter }, { status: 'ok', adapter: 'mock' });

    const commands = await call<{ id: string; toolId: string; scenarioId: string; template: string }[]>(server, 'GET', '/api/commands', {
      token: ceo.token,
    });
    const ids = commands.body.map((command) => command.id);
    for (const expected of ['invoices', 'inventory', 'fleet', 'approvals', 'leave', 'policy', 'assets', 'book']) {
      assert.ok(ids.includes(expected), `missing /${expected}`);
    }
    assert.equal(commands.body.find((command) => command.id === 'book')?.toolId, 'facility-mgmt');

    const tools = await call<ToolDescriptor[]>(server, 'GET', '/api/tools', { token: ceo.token });
    assert.ok(tools.body.some((tool) => tool.id === 'facility-mgmt' && tool.commandId === 'book'));
    assert.equal((await call(server, 'GET', '/api/sources', { token: ceo.token })).status, 200);
    expectError(await call<ApiErrorBody>(server, 'GET', '/api/tools'), 401, 'unauthenticated');
  });

  it('reflects CORS for localhost origins only', async () => {
    const allowed = await fetch(`${server.base}/api/health`, { headers: { Origin: 'http://localhost:8081' } });
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://localhost:8081');
    const preflight = await fetch(`${server.base}/api/agent/run`, { method: 'OPTIONS', headers: { Origin: 'http://127.0.0.1:19006' } });
    assert.equal(preflight.status, 204);
    assert.match(preflight.headers.get('access-control-allow-headers') ?? '', /Authorization/);
    const foreign = await fetch(`${server.base}/api/health`, { headers: { Origin: 'https://evil.example' } });
    assert.equal(foreign.headers.get('access-control-allow-origin'), null);
  });
});
