import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import type { ApiErrorBody, AuditCall, AuditVerification } from '@/contract';

import { call, countRows, expectError, login, runAgent, runRequest, startServer } from './helpers';
import type { Login, TestServer } from './helpers';

describe('audit trail', () => {
  let server: TestServer;
  let cfo: Login;

  before(async () => {
    server = await startServer();
    cfo = await login(server, 'cfo');
  });
  after(async () => server.close());

  it('stores the prompt byte-for-byte, even with unicode and trailing spaces, and with no tool call', async () => {
    const prompt = '  Zażółć gęślą jaźń \u{1F680} العربية\t\n  with trailing spaces   ';
    const run = await runAgent(server, cfo.token, runRequest(prompt, { conversationId: 'conv-bytes' }));
    assert.equal(run.status, 200);
    // The text matches no capability, so the run makes no tool call.
    assert.equal(run.events.filter((event) => event.type === 'ledger').length, 0);

    const row = server.app.context.db.get('SELECT prompt, user_id, session_id, ts FROM audit_prompts WHERE session_id = ?', 'conv-bytes');
    assert.ok(row);
    assert.equal(row.prompt, prompt);
    assert.equal(row.user_id, 'usr_cfo');
    assert.match(String(row.ts), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  it('records every read call with user, session, UTC time, tool, payload and status', async () => {
    const prompt = 'What is our laptop refresh policy?';
    const run = await runAgent(server, cfo.token, runRequest(prompt, { conversationId: 'conv-read' }));
    const ledger = run.events.flatMap((event) => (event.type === 'ledger' ? [event.entry] : []));
    assert.equal(ledger.length, 1);

    const rows = await call<AuditCall[]>(server, 'GET', '/api/audit?sessionId=conv-read', { token: cfo.token });
    assert.equal(rows.status, 200);
    assert.equal(rows.body.length, 1);
    const entry = rows.body[0];
    assert.ok(entry);
    assert.deepEqual(entry, ledger[0], 'the ledger event carries the stored row');
    assert.equal(entry.userId, 'usr_cfo');
    assert.equal(entry.sessionId, 'conv-read');
    assert.match(entry.ts, /Z$/);
    assert.equal(entry.tool, 'policy-rag');
    assert.equal(entry.access, 'read');
    assert.equal(entry.responseStatus, 'ok');
    assert.equal(entry.prompt, prompt);
    assert.ok(entry.requestPayload.includes('policy.search'));
    assert.match(entry.id, /^ADT-\d{5}$/);
    assert.match(entry.promptId, /^PRM-\d{5}$/);
  });

  it('numbers prompts and calls from 73001 using database sequences', async () => {
    const first = server.app.context.db.get('SELECT MIN(id) AS id FROM audit_prompts');
    assert.equal(first?.id, 'PRM-73001');
    const firstCall = server.app.context.db.get('SELECT MIN(id) AS id FROM audit_calls');
    assert.equal(firstCall?.id, 'ADT-73001');
  });

  it('keeps an intact hash chain', async () => {
    const result = await call<AuditVerification>(server, 'GET', '/api/audit/verify', { token: cfo.token });
    assert.equal(result.status, 200);
    assert.equal(result.body.intact, true);
    assert.ok(result.body.count >= 1);
    assert.match(result.body.headHash, /^[0-9a-f]{64}$/);
  });

  it('appends through POST /api/audit and stamps id, user, time and hash on the server', async () => {
    const result = await call<AuditCall>(server, 'POST', '/api/audit', {
      token: cfo.token,
      body: {
        sessionId: 'conv-manual',
        prompt: 'manual entry',
        tool: 'odoo-finance',
        operation: 'account.move.read',
        access: 'read',
        protocol: 'xml-rpc',
        requestPayload: '<methodCall/>',
        responseStatus: 'ok',
      },
    });
    assert.equal(result.status, 201);
    assert.equal(result.body.userId, 'usr_cfo');
    assert.match(result.body.hash, /^[0-9a-f]{64}$/);
    assert.match(result.body.id, /^ADT-/);
    const verify = await call<AuditVerification>(server, 'GET', '/api/audit/verify', { token: cfo.token });
    assert.equal(verify.body.intact, true);
  });

  it('answers PUT, PATCH and DELETE on /api/audit with 405 audit_immutable', async () => {
    for (const method of ['PUT', 'PATCH', 'DELETE']) {
      for (const path of ['/api/audit', '/api/audit/ADT-73001']) {
        const result = await call<ApiErrorBody>(server, method, path, { token: cfo.token, body: {} });
        expectError(result, 405, 'audit_immutable');
      }
    }
    // Even without a token.
    expectError(await call<ApiErrorBody>(server, 'DELETE', '/api/audit'), 405, 'audit_immutable');
  });

  it('refuses UPDATE and DELETE on both audit tables at the database, not just at HTTP', async () => {
    const { raw } = server.app.context.db;
    assert.ok(countRows(server, 'SELECT COUNT(*) FROM audit_calls') > 0);
    assert.ok(countRows(server, 'SELECT COUNT(*) FROM audit_prompts') > 0);

    assert.throws(() => raw.exec("UPDATE audit_calls SET operation = 'tampered'"), /append-only/);
    assert.throws(() => raw.exec('DELETE FROM audit_calls'), /append-only/);
    assert.throws(() => raw.exec("UPDATE audit_prompts SET prompt = 'tampered'"), /append-only/);
    assert.throws(() => raw.exec('DELETE FROM audit_prompts'), /append-only/);
    // REPLACE would delete the old row behind the trigger's back unless recursive triggers are on.
    assert.throws(
      () =>
        raw.exec(
          `INSERT OR REPLACE INTO audit_prompts (seq, id, user_id, session_id, ts, prompt) VALUES (1, 'PRM-X', 'u', 's', 't', 'p')`,
        ),
      /append-only|UNIQUE/,
    );
    assert.equal(
      (await call<AuditVerification>(server, 'GET', '/api/audit/verify', { token: cfo.token })).body.intact,
      true,
    );
  });

  it('detects tampering made behind the triggers (chain verification)', async () => {
    const isolated = await startServer();
    try {
      const user = await login(isolated, 'it');
      await runAgent(isolated, user.token, runRequest('Show server fleet status'));
      const before = await call<AuditVerification>(isolated, 'GET', '/api/audit/verify', { token: user.token });
      assert.equal(before.body.intact, true);

      const { raw } = isolated.app.context.db;
      raw.exec('DROP TRIGGER audit_calls_no_update');
      raw.exec("UPDATE audit_calls SET request_payload = 'forged'");
      const after = await call<AuditVerification>(isolated, 'GET', '/api/audit/verify', { token: user.token });
      assert.equal(after.body.intact, false);
    } finally {
      await isolated.close();
    }
  });

  it('lists only the caller rows, newest first, with filters', async () => {
    const ceo = await login(server, 'ceo');
    const own = await call<AuditCall[]>(server, 'GET', '/api/audit', { token: ceo.token });
    assert.equal(own.body.length, 0, 'a user never sees another user\'s audit rows');

    const all = await call<AuditCall[]>(server, 'GET', '/api/audit', { token: cfo.token });
    assert.ok(all.body.length >= 2);
    const ids = all.body.map((entry) => Number(entry.id.slice(4)));
    assert.deepEqual(ids, [...ids].sort((a, b) => b - a));

    const limited = await call<AuditCall[]>(server, 'GET', '/api/audit?limit=1', { token: cfo.token });
    assert.equal(limited.body.length, 1);
    const writes = await call<AuditCall[]>(server, 'GET', '/api/audit?access=write', { token: cfo.token });
    assert.ok(writes.body.every((entry) => entry.access === 'write'));
    expectError(
      await call<ApiErrorBody>(server, 'GET', '/api/audit?access=bogus', { token: cfo.token }),
      400,
      'invalid_request',
    );
  });

  it('has no audit history before the first request', async () => {
    const fresh = await startServer();
    try {
      assert.equal(countRows(fresh, 'SELECT COUNT(*) FROM audit_calls'), 0);
      assert.equal(countRows(fresh, 'SELECT COUNT(*) FROM audit_prompts'), 0);
      const user = await login(fresh, 'cfo');
      assert.equal(countRows(fresh, 'SELECT COUNT(*) FROM audit_calls'), 0, 'seeding demo data writes no audit rows');
      assert.ok(user.token.length > 0);
    } finally {
      await fresh.close();
    }
  });
});
