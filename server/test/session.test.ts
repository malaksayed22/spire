import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import type { ApiErrorBody, SessionInfo } from '@/contract';

import { call, expectError, login, startServer } from './helpers';
import type { Login, TestServer } from './helpers';

describe('session mode and sources', () => {
  let server: TestServer;
  let cfo: Login;

  before(async () => {
    server = await startServer();
    cfo = await login(server, 'cfo');
  });
  after(async () => server.close());

  it('persists the mode on the server and reflects it in /api/auth/me', async () => {
    assert.equal((await call<SessionInfo>(server, 'GET', '/api/auth/me', { token: cfo.token })).body.mode, 'executing');

    const put = await call<SessionInfo>(server, 'PUT', '/api/session/mode', { token: cfo.token, body: { mode: 'read-only' } });
    assert.equal(put.status, 200);
    assert.equal(put.body.mode, 'read-only');

    const me = await call<SessionInfo>(server, 'GET', '/api/auth/me', { token: cfo.token });
    assert.equal(me.body.mode, 'read-only');
    assert.equal(me.body.defaultMode, 'executing', 'the default does not change');

    // A new login session starts from the account default again.
    const second = await login(server, 'cfo');
    assert.equal(second.session.mode, 'executing');
    // ...and the first session kept its own value.
    assert.equal((await call<SessionInfo>(server, 'GET', '/api/auth/me', { token: cfo.token })).body.mode, 'read-only');

    expectError(
      await call<ApiErrorBody>(server, 'PUT', '/api/session/mode', { token: cfo.token, body: { mode: 'yolo' } }),
      400,
      'invalid_request',
    );
  });

  it('persists enabled sources per session and rejects unknown ids', async () => {
    const put = await call<SessionInfo>(server, 'PUT', '/api/session/sources', {
      token: cfo.token,
      body: { enabledSourceIds: ['odoo-erp', 'legacy-asset-register'] },
    });
    assert.equal(put.status, 200);
    assert.deepEqual(
      put.body.sources.filter((source) => source.enabled).map((source) => source.id),
      ['odoo-erp', 'legacy-asset-register'],
    );
    const me = await call<SessionInfo>(server, 'GET', '/api/auth/me', { token: cfo.token });
    assert.equal(me.body.sources.filter((source) => source.enabled).length, 2);

    expectError(
      await call<ApiErrorBody>(server, 'PUT', '/api/session/sources', { token: cfo.token, body: { enabledSourceIds: ['made-up'] } }),
      400,
      'invalid_request',
    );
  });
});
