import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import type { ApiErrorBody } from '@/contract';

import { INTERNAL_ERROR_MESSAGE } from '../errors';
import { call, expectError, login, startServer } from './helpers';
import type { Login, TestServer } from './helpers';

const LEAKS = [/\bat /, /\.ts\b/, /Error:/, /node_modules/, /SELECT/i, /[A-Z]:[\\]/, /\/server\//];

describe('error responses', () => {
  let server: TestServer;
  let cfo: Login;

  before(async () => {
    server = await startServer();
    cfo = await login(server, 'cfo');
  });
  after(async () => server.close());

  it('answers malformed JSON with 400 invalid_request', async () => {
    const result = await call<ApiErrorBody>(server, 'POST', '/api/auth/login', { rawBody: '{"personaId": "ceo", ' });
    expectError(result, 400, 'invalid_request');
    for (const leak of LEAKS) assert.ok(!leak.test(result.text), `${leak} leaked: ${result.text}`);
  });

  it('answers a body that fails validation with 400 invalid_request', async () => {
    expectError(
      await call<ApiErrorBody>(server, 'POST', '/api/auth/login', { body: { personaId: 'nobody', password: 1 } }),
      400,
      'invalid_request',
    );
    expectError(await call<ApiErrorBody>(server, 'POST', '/api/auth/login', { rawBody: 'null' }), 400, 'invalid_request');
  });

  it('answers an unknown route with 404 not_found', async () => {
    expectError(await call<ApiErrorBody>(server, 'GET', '/api/nope', { token: cfo.token }), 404, 'not_found');
    expectError(await call<ApiErrorBody>(server, 'GET', '/nope'), 404, 'not_found');
  });

  it('masks an uncaught exception as 500 internal_error with a reference and no internals', async () => {
    const stderr: string[] = [];
    const original = process.stderr.write.bind(process.stderr);
    process.stderr.write = ((chunk: string | Uint8Array): boolean => {
      stderr.push(String(chunk));
      return true;
    }) as typeof process.stderr.write;
    let result: Awaited<ReturnType<typeof call<ApiErrorBody>>>;
    try {
      result = await call<ApiErrorBody>(server, 'GET', '/api/_debug/throw');
    } finally {
      process.stderr.write = original;
    }
    expectError(result, 500, 'internal_error');
    assert.equal(result.body.error.message, INTERNAL_ERROR_MESSAGE);
    for (const leak of LEAKS) assert.ok(!leak.test(result.text), `${leak} leaked: ${result.text}`);
    assert.ok(!result.text.includes('at '), 'no "at " in the body');
    assert.ok(!result.text.includes('.ts'), 'no ".ts" in the body');
    assert.ok(!result.text.includes('Error:'), 'no "Error:" in the body');

    // The detail is logged to stderr, tagged with the same reference.
    const logged = stderr.join('');
    assert.ok(logged.includes(result.body.error.correlationId));
    assert.ok(logged.includes('debug failure'));
  });

  it('does not expose the debug route unless it is enabled', async () => {
    const plain = await startServer({ SPIRE_ENABLE_DEBUG_ROUTES: '0' });
    try {
      expectError(await call<ApiErrorBody>(plain, 'GET', '/api/_debug/throw'), 404, 'not_found');
    } finally {
      await plain.close();
    }
  });

  it('never leaks a database error through the API', async () => {
    const hostile = await call<ApiErrorBody>(server, 'GET', "/api/conversations?q=%27%3B%20DROP%20TABLE%20users%3B--", {
      token: cfo.token,
    });
    assert.equal(hostile.status, 200);
    const probe = await call<ApiErrorBody>(server, 'GET', "/api/conversations/'%20OR%201=1--", { token: cfo.token });
    expectError(probe, 404, 'not_found');
  });
});
