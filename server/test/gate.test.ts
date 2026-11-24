import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import type { ApiErrorBody, ChallengeResponse, DeclineResponse, ExecuteResponse, PendingAction } from '@/contract';

import {
  call,
  challenge,
  countRows,
  DEMO_PASSWORD,
  expectError,
  login,
  proposeAction,
  runRequest,
  startServer,
} from './helpers';
import type { Login, TestServer } from './helpers';

const purchaseOrder = (suffix: string) =>
  runRequest('Generate a purchase order for the low-stock MacBook', {
    conversationId: `conv-gate-${suffix}`,
    messageId: `msg-gate-${suffix}`,
  });

const deleteAccountRun = (suffix: string) =>
  runRequest('Delete the user account j.alvarez', {
    conversationId: `conv-del-${suffix}`,
    messageId: `msg-del-${suffix}`,
  });

describe('confirmation gate', () => {
  let server: TestServer;
  let cfo: Login;
  let itOps: Login;

  before(async () => {
    server = await startServer();
    cfo = await login(server, 'cfo');
    itOps = await login(server, 'it');
  });
  after(async () => server.close());

  const execute = (token: string, actionId: string, confirmToken?: string) =>
    call<ExecuteResponse & ApiErrorBody>(server, 'POST', `/api/actions/${actionId}/execute`, {
      token,
      body: confirmToken === undefined ? {} : { confirmToken },
    });

  const writeRows = (actionId: string): number =>
    countRows(server, "SELECT COUNT(*) FROM audit_calls WHERE action_id = ? AND access = 'write' AND response_status = 'ok'", actionId);

  it('registers a pending action when an approval block is proposed, without any write', async () => {
    const action = await proposeAction(server, cfo.token, purchaseOrder('register'));
    assert.match(action.actionId, /^ACT-[0-9a-f]{8}$/);
    const listed = await call<PendingAction[]>(server, 'GET', '/api/actions', { token: cfo.token });
    const found = listed.body.find((entry) => entry.id === action.actionId);
    assert.ok(found);
    assert.equal(found.status, 'pending');
    assert.equal(found.risk, 'financial');
    assert.equal(writeRows(action.actionId), 0);
  });

  it('rejects execute without a token with confirmation_required', async () => {
    const action = await proposeAction(server, cfo.token, purchaseOrder('notoken'));
    expectError(await execute(cfo.token, action.actionId), 403, 'confirmation_required');
    assert.equal(writeRows(action.actionId), 0);
  });

  it('rejects a token issued for another action with confirmation_invalid', async () => {
    const first = await proposeAction(server, cfo.token, purchaseOrder('a'));
    const second = await proposeAction(server, cfo.token, purchaseOrder('b'));
    const token = (await challenge(server, cfo.token, first.actionId)).body.confirmToken;
    expectError(await execute(cfo.token, second.actionId, token), 403, 'confirmation_invalid');
    expectError(await execute(cfo.token, second.actionId, 'f'.repeat(64)), 403, 'confirmation_invalid');
    assert.equal(writeRows(second.actionId), 0);
  });

  it('executes once with a valid token, logs the exact payload, and rejects a replay', async () => {
    const action = await proposeAction(server, cfo.token, purchaseOrder('exec'));
    const issued = await challenge(server, cfo.token, action.actionId);
    assert.equal(issued.status, 200);
    assert.match(issued.body.confirmToken, /^[0-9a-f]{64}$/);
    assert.ok(Date.parse(issued.body.expiresAt) - Date.now() <= 120_000);

    const done = await execute(cfo.token, action.actionId, issued.body.confirmToken);
    assert.equal(done.status, 200);
    assert.match(done.body.ledgerId, /^ADT-/);
    assert.equal(done.body.entry.access, 'write');
    assert.equal(done.body.entry.responseStatus, 'ok');
    assert.equal(done.body.entry.tool, 'odoo-finance');

    // The audited payload is the payload shown on the approval card.
    const stored = server.app.context.store.actions.byId(action.actionId);
    assert.equal(done.body.entry.requestPayload, stored?.mutation.payload);
    assert.equal(stored?.status, 'executed');

    expectError(await execute(cfo.token, action.actionId, issued.body.confirmToken), 403, 'confirmation_used');
    assert.equal(writeRows(action.actionId), 1);

    // A fresh token cannot decide an action twice either.
    expectError(await challenge(server, cfo.token, action.actionId), 409, 'already_decided');
  });

  it('keeps the confirmation token hashed at rest', async () => {
    const action = await proposeAction(server, cfo.token, purchaseOrder('hash'));
    const issued = await challenge(server, cfo.token, action.actionId);
    assert.equal(countRows(server, 'SELECT COUNT(*) FROM confirm_tokens WHERE token_hash = ?', issued.body.confirmToken), 0);
  });

  it('expires a confirmation token after its time to live', async () => {
    const action = await proposeAction(server, cfo.token, purchaseOrder('ttl'));
    const issued = await challenge(server, cfo.token, action.actionId);
    server.app.context.db.run("UPDATE confirm_tokens SET expires_at = '2000-01-01T00:00:00.000Z'");
    expectError(await execute(cfo.token, action.actionId, issued.body.confirmToken), 403, 'confirmation_invalid');
    assert.equal(writeRows(action.actionId), 0);
  });

  it('performs exactly one write when two executes race with the same valid token', async () => {
    const action = await proposeAction(server, cfo.token, purchaseOrder('race'));
    const issued = await challenge(server, cfo.token, action.actionId);
    const results = await Promise.all([
      execute(cfo.token, action.actionId, issued.body.confirmToken),
      execute(cfo.token, action.actionId, issued.body.confirmToken),
    ]);
    const statuses = results.map((result) => result.status).sort();
    assert.deepEqual(statuses, [200, 403]);
    assert.equal(writeRows(action.actionId), 1);
  });

  it('blocks challenge and execute in read-only mode with read_only_mode', async () => {
    const action = await proposeAction(server, cfo.token, purchaseOrder('ro'));
    const issued = await challenge(server, cfo.token, action.actionId);

    const switched = await call(server, 'PUT', '/api/session/mode', { token: cfo.token, body: { mode: 'read-only' } });
    assert.equal(switched.status, 200);
    expectError(await challenge(server, cfo.token, action.actionId), 403, 'read_only_mode');
    expectError(await execute(cfo.token, action.actionId, issued.body.confirmToken), 403, 'read_only_mode');
    assert.equal(writeRows(action.actionId), 0);

    await call(server, 'PUT', '/api/session/mode', { token: cfo.token, body: { mode: 'executing' } });
    const retry = await execute(cfo.token, action.actionId, issued.body.confirmToken);
    assert.equal(retry.status, 200, 'the token was not burned by the read-only rejection');
  });

  it('a read-only persona cannot confirm anything', async () => {
    const ceo = await login(server, 'ceo');
    const action = await proposeAction(
      server,
      ceo.token,
      runRequest('I want to book time off around the long weekend', { conversationId: 'conv-ceo-leave' }),
    );
    expectError(await challenge(server, ceo.token, action.actionId), 403, 'read_only_mode');
  });

  it('requires the account password for destructive actions', async () => {
    const action = await proposeAction(server, itOps.token, deleteAccountRun('pw'));
    assert.equal(action.risk, 'destructive');
    expectError(await challenge(server, itOps.token, action.actionId), 403, 'invalid_credentials');
    expectError(await challenge(server, itOps.token, action.actionId, 'wrong-password'), 403, 'invalid_credentials');

    const issued = await challenge(server, itOps.token, action.actionId, DEMO_PASSWORD);
    assert.equal(issued.status, 200);
    const done = await execute(itOps.token, action.actionId, issued.body.confirmToken);
    assert.equal(done.status, 200);
    assert.equal(done.body.entry.tool, 'identity');
  });

  it('rate-limits wrong destructive passwords to 5 per minute', async () => {
    const isolated = await startServer();
    try {
      const user = await login(isolated, 'it');
      const action = await proposeAction(isolated, user.token, deleteAccountRun('rate'));
      for (let attempt = 0; attempt < 5; attempt += 1) {
        expectError(await challenge(isolated, user.token, action.actionId, 'nope'), 403, 'invalid_credentials');
      }
      const blocked = await challenge(isolated, user.token, action.actionId, DEMO_PASSWORD);
      assert.equal(blocked.status, 429);
      assert.equal(blocked.body.error.code, 'invalid_credentials');
    } finally {
      await isolated.close();
    }
  });

  it('declining writes a declined audit row and never a successful write', async () => {
    const action = await proposeAction(server, cfo.token, purchaseOrder('decline'));
    const declined = await call<DeclineResponse>(server, 'POST', `/api/actions/${action.actionId}/decline`, {
      token: cfo.token,
      body: {},
    });
    assert.equal(declined.status, 200);
    assert.equal(declined.body.entry.responseStatus, 'declined');
    const stored = server.app.context.store.actions.byId(action.actionId);
    assert.equal(declined.body.entry.requestPayload, stored?.mutation.payload, 'the payload that would have been sent');
    assert.equal(stored?.status, 'declined');
    assert.equal(writeRows(action.actionId), 0);
    assert.equal(
      countRows(server, "SELECT COUNT(*) FROM audit_calls WHERE action_id = ? AND response_status = 'declined'", action.actionId),
      1,
    );
    expectError(
      await call<ApiErrorBody>(server, 'POST', `/api/actions/${action.actionId}/decline`, { token: cfo.token, body: {} }),
      409,
      'already_decided',
    );
    expectError(await challenge(server, cfo.token, action.actionId), 409, 'already_decided');
  });

  it('hides another user action as not_found', async () => {
    const action = await proposeAction(server, cfo.token, purchaseOrder('owner'));
    expectError(await challenge(server, itOps.token, action.actionId), 404, 'not_found');
    expectError(await execute(itOps.token, action.actionId, 'a'.repeat(64)), 404, 'not_found');
    const theirs = await call<PendingAction[]>(server, 'GET', '/api/actions?status=all', { token: itOps.token });
    assert.ok(!theirs.body.some((entry) => entry.id === action.actionId));
  });

  it('lists decided actions on the decisions page with the conversation title', async () => {
    await call(server, 'PUT', '/api/conversations/conv-gate-exec', {
      token: cfo.token,
      body: { id: 'conv-gate-exec', title: 'Order laptops', createdAt: 1, updatedAt: 2, messages: [] },
    });
    const decisions = await call<(PendingAction & { conversationTitle: string })[]>(server, 'GET', '/api/decisions', {
      token: cfo.token,
    });
    assert.equal(decisions.status, 200);
    const titled = decisions.body.find((entry) => entry.conversationId === 'conv-gate-exec');
    assert.equal(titled?.conversationTitle, 'Order laptops');
    assert.ok(decisions.body.some((entry) => entry.status === 'executed'));
    assert.ok(decisions.body.some((entry) => entry.status === 'declined'));
  });

  it('reflects an approved CapEx request on the CapEx page', async () => {
    const action = await proposeAction(
      server,
      cfo.token,
      runRequest('Review CAPEX-2047', {
        conversationId: 'conv-capex',
        directive: { scenarioId: 'approve-capex', params: { request: 'CAPEX-2047' } },
      }),
    );
    const issued = await challenge(server, cfo.token, action.actionId);
    assert.equal((await execute(cfo.token, action.actionId, issued.body.confirmToken)).status, 200);
    const page = await call<{ id: string; status: string }[]>(server, 'GET', '/api/capex', { token: cfo.token });
    assert.equal(page.body.find((entry) => entry.id === 'CAPEX-2047')?.status, 'approved');
  });

  it('issues a different token on every challenge', async () => {
    const action = await proposeAction(server, cfo.token, purchaseOrder('twice'));
    const one = await challenge(server, cfo.token, action.actionId);
    const two = await challenge(server, cfo.token, action.actionId);
    assert.notEqual((one.body as ChallengeResponse).confirmToken, (two.body as ChallengeResponse).confirmToken);
  });
});
