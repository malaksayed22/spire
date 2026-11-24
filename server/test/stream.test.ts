import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import type { PendingAction, StreamEvent } from '@/contract';

import { SOURCE_IDS } from '../catalog';
import { call, countRows, expectError, findApproval, login, runAgent, runRequest, startServer } from './helpers';
import type { Login, RunResult, TestServer } from './helpers';

const RANK: Record<StreamEvent['type'], number> = {
  'run.started': 0,
  'steps.planned': 1,
  step: 2,
  ledger: 2,
  block: 3,
  'block.append': 3,
  citations: 4,
  followups: 5,
  'run.finished': 6,
  error: 6,
};

const blocksOf = (run: RunResult) =>
  run.events.flatMap((event) => (event.type === 'block' ? [event.block] : []));

const stepLabels = (run: RunResult): string[] => {
  const planned = run.events.find((event) => event.type === 'steps.planned');
  return planned?.type === 'steps.planned' ? planned.steps.map((step) => step.label) : [];
};

const assertContractOrder = (run: RunResult): void => {
  let last = 0;
  for (const event of run.events) {
    assert.ok(RANK[event.type] >= last, `${event.type} arrived out of order`);
    last = RANK[event.type];
  }
  assert.equal(run.events[0]?.type, 'run.started');
  assert.equal(run.events[1]?.type, 'steps.planned');
};

describe('agent stream', () => {
  let server: TestServer;
  let cfo: Login;
  let itLead: Login;

  before(async () => {
    server = await startServer();
    cfo = await login(server, 'cfo');
    itLead = await login(server, 'it');
  });
  after(async () => server.close());

  it('streams NDJSON with the contract headers, in contract order, one valid event per line', async () => {
    const response = await fetch(`${server.base}/api/agent/run`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfo.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(runRequest('What is our laptop refresh policy?')),
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') ?? '', /^application\/x-ndjson/);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('transfer-encoding'), 'chunked');
    await response.text();

    const run = await runAgent(server, cfo.token, runRequest('What is our laptop refresh policy?'));
    assertContractOrder(run);
    assert.equal(run.events.at(-1)?.type, 'run.finished');
    for (const line of run.lines) assert.ok(!line.includes('\n'));
    const started = run.events[0];
    assert.ok(started?.type === 'run.started');
    assert.equal(started.routing.mode, 'intent');
    assert.equal(started.routing.scenarioId, 'policy-question');
    assert.equal(started.messageId, 'msg-test');
    for (const event of run.events) assert.match(event.ts, /Z$/);
  });

  it('delivers events progressively, before the run ends', async () => {
    const slow = await startServer({ SPIRE_STEP_DELAY_SCALE: '0.5' });
    try {
      const user = await login(slow, 'it');
      const response = await fetch(`${slow.base}/api/agent/run`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${user.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(runRequest('Show server fleet status')),
      });
      const reader = response.body?.getReader();
      assert.ok(reader);
      const startedAt = Date.now();
      const first = await reader.read();
      const firstAt = Date.now() - startedAt;
      assert.ok(first.value && first.value.length > 0);
      let totalMs = 0;
      for (;;) {
        const next = await reader.read();
        if (next.done) break;
      }
      totalMs = Date.now() - startedAt;
      assert.ok(firstAt < totalMs / 2, `first chunk after ${firstAt}ms of ${totalMs}ms`);
    } finally {
      await slow.close();
    }
  });

  it('streams a long table as an opening block plus at least two block.append events', async () => {
    const run = await runAgent(server, itLead.token, runRequest('Show server fleet status'));
    assertContractOrder(run);
    const table = blocksOf(run).find((block) => block.kind === 'table');
    assert.ok(table);
    const opening = Array.isArray(table.rows) ? table.rows.length : 0;
    assert.equal(opening, 10);
    const appends = run.events.filter((event) => event.type === 'block.append');
    assert.ok(appends.length >= 2, `${appends.length} appends`);
    let rows = opening;
    for (const append of appends) {
      assert.ok(append.type === 'block.append');
      assert.equal(append.blockId, table.id);
      rows += append.rows?.length ?? 0;
    }
    assert.equal(rows, 50);
    const lastAppend = run.events.map((event) => event.type).lastIndexOf('block.append');
    const finished = run.events.findIndex((event) => event.type === 'run.finished');
    assert.ok(lastAppend < finished);
    // Every host has a deterministic MAC address.
    const withMac = JSON.stringify(run.events).match(/"mac":"[0-9a-f:]{17}"/g) ?? [];
    assert.equal(withMac.length, 50);
  });

  it('pins the tool when a slash command is invoked, whatever the prompt says', async () => {
    const before = countRows(server, 'SELECT COUNT(*) FROM audit_calls');
    const run = await runAgent(
      server,
      cfo.token,
      runRequest('Show server fleet status', { invoke: { commandId: 'policy', toolId: 'policy-rag' } }),
    );
    const started = run.events[0];
    assert.ok(started?.type === 'run.started');
    assert.equal(started.routing.mode, 'forced');
    assert.equal(started.routing.scenarioId, 'policy-question');
    assert.equal(started.routing.toolId, 'policy-rag');
    const tools = run.events.flatMap((event) => (event.type === 'ledger' ? [event.entry.tool] : []));
    assert.deepEqual(tools, ['policy-rag']);
    assert.equal(countRows(server, 'SELECT COUNT(*) FROM audit_calls') - before, 1);

    // The same prompt without a command routes by intent to something else.
    const routed = await runAgent(server, cfo.token, runRequest('Show server fleet status'));
    const intent = routed.events[0];
    assert.ok(intent?.type === 'run.started');
    assert.equal(intent.routing.mode, 'intent');
    assert.equal(intent.routing.scenarioId, 'fleet-status');
  });

  it('treats a directive as forced and skips intent matching', async () => {
    const run = await runAgent(
      server,
      cfo.token,
      runRequest('Show server fleet status', { directive: { scenarioId: 'time-off', params: {} } }),
    );
    const started = run.events[0];
    assert.ok(started?.type === 'run.started');
    assert.equal(started.routing.mode, 'forced');
    assert.equal(started.routing.scenarioId, 'time-off');
  });

  it('rejects an unknown slash command before storing anything', async () => {
    const before = countRows(server, 'SELECT COUNT(*) FROM audit_prompts');
    const response = await call(server, 'POST', '/api/agent/run', {
      token: cfo.token,
      body: runRequest('x', { invoke: { commandId: 'nope', toolId: 'identity' } }),
    });
    assert.equal(response.status, 400);
    assert.equal(countRows(server, 'SELECT COUNT(*) FROM audit_prompts'), before);
  });

  it('blocks a step whose source is excluded, writes no audit row for it, and cites nothing from it', async () => {
    const sources = SOURCE_IDS.filter((id) => id !== 'internal-it-db' && id !== 'legacy-asset-register');
    const before = countRows(server, 'SELECT COUNT(*) FROM audit_calls');
    const run = await runAgent(
      server,
      itLead.token,
      runRequest('Show our MacBook Pro inventory', { sources, conversationId: 'conv-excluded' }),
    );
    assertContractOrder(run);

    const blocked = run.events.filter((event) => event.type === 'step' && event.state === 'blocked');
    const fetchStep = blocked.find((event) => event.type === 'step' && event.label === 'Fetch Inventory Data (source excluded)');
    assert.ok(fetchStep, 'the step that needs the excluded source ends blocked with the suffix');
    assert.equal(run.events.filter((event) => event.type === 'ledger').length, 0);
    assert.equal(countRows(server, 'SELECT COUNT(*) FROM audit_calls') - before, 0);
    assert.equal(
      countRows(server, "SELECT COUNT(*) FROM audit_calls WHERE session_id = 'conv-excluded'"),
      0,
    );
    // The prompt itself is still on record.
    assert.equal(countRows(server, "SELECT COUNT(*) FROM audit_prompts WHERE session_id = 'conv-excluded'"), 1);

    const text = blocksOf(run).map((block) => String(block.text ?? '')).join(' ');
    assert.match(text, /Internal IT Database/);
    assert.ok(!blocksOf(run).some((block) => block.kind === 'table'));
    const citations = run.events.find((event) => event.type === 'citations');
    assert.ok(citations?.type === 'citations');
    assert.equal(citations.citations.length, 0);
  });

  it('only cites enabled sources and builds citation links from SPIRE_SOURCE_BASE_URL', async () => {
    const custom = await startServer({ SPIRE_SOURCE_BASE_URL: 'https://sources.test/base/' });
    try {
      const user = await login(custom, 'cfo');
      const sources = ['odoo-erp', 'policy-library'];
      const run = await runAgent(custom, user.token, runRequest('Generate a purchase order for the low-stock MacBook', { sources }));
      const citations = run.events.find((event) => event.type === 'citations');
      assert.ok(citations?.type === 'citations');
      // The quote step needs supplier-api-v3, which is excluded: the run is blocked, nothing is cited.
      assert.equal(citations.citations.length, 0);

      const fine = await runAgent(custom, user.token, runRequest('What is our laptop refresh policy?', { sources }));
      const ok = fine.events.find((event) => event.type === 'citations');
      assert.ok(ok?.type === 'citations');
      assert.ok(ok.citations.length >= 1);
      for (const entry of ok.citations) {
        assert.ok(entry.url.startsWith('https://sources.test/base/'), entry.url);
        assert.ok(entry.claim.length > 0);
        assert.equal(entry.sourceId, 'policy-library');
      }
    } finally {
      await custom.close();
    }
  });

  it('never uses a source the session has disabled, even if the request lists it', async () => {
    const run = await runAgent(
      server,
      itLead.token,
      runRequest('Show server fleet status', { sources: [...SOURCE_IDS] }),
    );
    // internal-it-db is enabled for this session, so the call happens; legacy-asset-register is not used by anything.
    assert.equal(run.events.filter((event) => event.type === 'ledger').length, 1);
    await call(server, 'PUT', '/api/session/sources', { token: itLead.token, body: { enabledSourceIds: ['odoo-erp'] } });
    const blocked = await runAgent(server, itLead.token, runRequest('Show server fleet status', { sources: [...SOURCE_IDS] }));
    assert.equal(blocked.events.filter((event) => event.type === 'ledger').length, 0);
    await call(server, 'PUT', '/api/session/sources', {
      token: itLead.token,
      body: { enabledSourceIds: SOURCE_IDS.filter((id) => id !== 'legacy-asset-register') },
    });
  });

  it('runs the macbook inventory with its own step labels, table title, columns and follow-ups', async () => {
    const run = await runAgent(server, cfo.token, runRequest('Show our MacBook Pro inventory'));
    assertContractOrder(run);
    assert.deepEqual(stepLabels(run), ['Fetch Inventory Data', 'Validate Specs', 'Consolidate Formats', 'Ready for Approvals']);
    const table = blocksOf(run).find((block) => block.kind === 'table');
    assert.ok(table);
    assert.equal(table.title, 'MacBook Pro Inventory Comparison');
    assert.deepEqual(
      (table.columns as { label: string }[]).map((column) => column.label),
      ['Model', 'Status', 'Location', 'Quantity', 'Assigned Team'],
    );
    assert.deepEqual((table.actions as { label: string }[]).map((action) => action.label), ['Generate PO']);
    const followups = run.events.find((event) => event.type === 'followups');
    assert.ok(followups?.type === 'followups');
    assert.deepEqual(followups.items, ['Compare Specs', 'Draft PO', 'Check Stock']);
  });

  it('wraps every other scenario in Parsing intent and Synthesizing data', async () => {
    const labels = stepLabels(await runAgent(server, cfo.token, runRequest('What is our laptop refresh policy?')));
    assert.equal(labels[0], 'Parsing intent');
    assert.equal(labels.at(-1), 'Synthesizing data');
  });

  it('emits a draft purchase order block and then the approval, registered with the gate', async () => {
    const run = await runAgent(server, cfo.token, runRequest('Generate a purchase order for the low-stock MacBook'));
    assertContractOrder(run);
    const kinds = blocksOf(run).map((block) => block.kind);
    assert.deepEqual(kinds, ['text', 'purchase_order', 'approval']);
    const po = blocksOf(run).find((block) => block.kind === 'purchase_order');
    assert.ok(po);
    assert.equal(po.poNumber, 'PO-2051');
    assert.equal(po.total, 27992);
    assert.ok(Array.isArray(po.lines));
    const approval = findApproval(run.events);
    const pending = await call<PendingAction[]>(server, 'GET', '/api/actions', { token: cfo.token });
    assert.ok(pending.body.some((action) => action.id === approval.actionId));
    const finished = run.events.at(-1);
    assert.ok(finished?.type === 'run.finished');
    assert.equal(finished.status, 'awaiting-input');
  });

  it('asks for the server and the budget with a form, and registers nothing until it is submitted', async () => {
    const before = countRows(server, "SELECT COUNT(*) FROM pending_actions WHERE user_id = 'usr_it'");
    const callsBefore = countRows(server, "SELECT COUNT(*) FROM audit_calls WHERE session_id = 'conv-form'");
    const first = await runAgent(server, itLead.token, runRequest('Replace the server', { conversationId: 'conv-form' }));
    assertContractOrder(first);
    const form = blocksOf(first).find((block) => block.kind === 'form');
    assert.ok(form);
    const fields = form.fields as { key: string; type: string; options: unknown[] }[];
    assert.deepEqual(fields.map((field) => field.key), ['server', 'budget']);
    assert.ok(fields.every((field) => field.type === 'select' && field.options.length >= 2));
    assert.equal(fields[0]?.options.length, 3);
    assert.ok(!blocksOf(first).some((block) => block.kind === 'approval'));
    assert.equal(first.events.filter((event) => event.type === 'ledger').length, 0);
    assert.equal(countRows(server, "SELECT COUNT(*) FROM pending_actions WHERE user_id = 'usr_it'"), before);
    assert.equal(countRows(server, "SELECT COUNT(*) FROM audit_calls WHERE session_id = 'conv-form'"), callsBefore);

    const host = (fields[0]?.options[0] as { value: string }).value;
    const second = await runAgent(
      server,
      itLead.token,
      runRequest('Replace the server', {
        conversationId: 'conv-form',
        directive: { scenarioId: 'replace-server', params: { server: host, budget: 'it-infra' } },
      }),
    );
    const approval = findApproval(second.events);
    assert.equal(approval.risk, 'financial');
    assert.ok(second.events.filter((event) => event.type === 'ledger').length >= 1);
  });

  it('asks which of two devices an asset id means, with a free-text escape, then resumes', async () => {
    const first = await runAgent(server, itLead.token, runRequest('Look up asset AST-1042'));
    const started = first.events[0];
    assert.ok(started?.type === 'run.started');
    assert.equal(started.routing.scenarioId, 'asset-lookup');
    const disambiguation = blocksOf(first).find((block) => block.kind === 'disambiguation');
    assert.ok(disambiguation);
    assert.match(String(disambiguation.question), /^The asset ID provided matches two devices\. Did you mean .+ or .+\?$/);
    const options = disambiguation.options as { id: string; request: { params: Record<string, string> } }[];
    assert.equal(options.length, 2);
    assert.ok(disambiguation.freeText && typeof disambiguation.freeText === 'object');

    const chosen = options[1];
    assert.ok(chosen);
    const resumed = await runAgent(
      server,
      itLead.token,
      runRequest('Show details', { directive: { scenarioId: 'asset-lookup', params: chosen.request.params } }),
    );
    const table = blocksOf(resumed).find((block) => block.kind === 'table');
    assert.ok(table);
    assert.ok(!blocksOf(resumed).some((block) => block.kind === 'disambiguation'));
  });

  it('includes freeText on every disambiguation block', async () => {
    const run = await runAgent(server, itLead.token, runRequest('Delete the user account for Jordan'));
    const block = blocksOf(run).find((entry) => entry.kind === 'disambiguation');
    assert.ok(block);
    assert.ok(block.freeText && typeof block.freeText === 'object');
  });

  it('books a room with a facility_booking block the client has no component for, plus a write approval', async () => {
    const run = await runAgent(server, cfo.token, runRequest('Book the Dubai meeting room'));
    const started = run.events[0];
    assert.ok(started?.type === 'run.started');
    assert.equal(started.routing.scenarioId, 'facility-booking');
    assert.equal(started.routing.toolId, 'facility-mgmt');
    const booking = blocksOf(run).find((block) => block.kind === 'facility_booking');
    assert.ok(booking);
    assert.deepEqual(Object.keys(booking).sort(), ['building', 'capacity', 'end', 'id', 'kind', 'room', 'start', 'status']);
    assert.equal(booking.status, 'held');
    assert.match(String(booking.start), /Z$/);
    assert.ok(findApproval(run.events).actionId);
  });

  it('ends a failing run with an error event and a matching failure block', async () => {
    const run = await runAgent(server, cfo.token, runRequest('Show me payroll for October', { conversationId: 'conv-fail' }));
    const last = run.events.at(-1);
    assert.ok(last?.type === 'error');
    assert.equal(last.step, 'Querying Odoo HR MCP');
    assert.match(last.correlationId, /^COR-[0-9A-F]{8}$/);
    assert.ok(last.advice.length > 0);
    assert.equal(last.retryable, true);
    assert.ok(!run.events.some((event) => event.type === 'run.finished'));

    const failedStep = run.events.find((event) => event.type === 'step' && event.state === 'failed');
    assert.ok(failedStep);
    const failure = blocksOf(run).find((block) => block.kind === 'failure');
    assert.ok(failure);
    assert.equal(failure.step, last.step);
    assert.equal(failure.advice, last.advice);
    assert.equal(failure.correlationId, last.correlationId);

    const ledger = run.events.find((event) => event.type === 'ledger');
    assert.ok(ledger?.type === 'ledger');
    assert.equal(ledger.entry.responseStatus, 'failed');
    // No stack trace, path or SQL in the stream.
    for (const line of run.lines) assert.ok(!/\bat \S+ \(|\.ts:\d|SELECT /.test(line));
  });

  it('refines a reconciliation for any office named in the follow-up', async () => {
    const dubai = await runAgent(
      server,
      cfo.token,
      runRequest('Actually, just show me the ones in the Dubai office', { previousScenarioId: 'invoice-reconciliation' }),
    );
    const started = dubai.events[0];
    assert.ok(started?.type === 'run.started');
    assert.equal(started.routing.scenarioId, 'invoice-reconciliation');
    const table = blocksOf(dubai).find((block) => block.kind === 'table');
    assert.equal(table?.title, 'Q3 invoices vs inventory · Dubai');

    const london = await runAgent(
      server,
      cfo.token,
      runRequest('only London please', { previousScenarioId: 'invoice-reconciliation' }),
    );
    assert.equal(blocksOf(london).find((block) => block.kind === 'table')?.title, 'Q3 invoices vs inventory · London');

    const unknown = await runAgent(
      server,
      cfo.token,
      runRequest('just the Berlin office', { previousScenarioId: 'invoice-reconciliation' }),
    );
    assert.match(String(blocksOf(unknown)[0]?.text), /Berlin/);
  });

  it('requires authentication and validates the request body', async () => {
    expectError(await call(server, 'POST', '/api/agent/run', { body: runRequest('hi') }), 401, 'unauthenticated');
    expectError(await call(server, 'POST', '/api/agent/run', { token: cfo.token, body: { prompt: 'hi' } }), 400, 'invalid_request');
  });

  it('stops work when the client disconnects', async () => {
    const slow = await startServer({ SPIRE_STEP_DELAY_SCALE: '1' });
    try {
      const user = await login(slow, 'it');
      const controller = new AbortController();
      const response = await fetch(`${slow.base}/api/agent/run`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${user.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(runRequest('Show server fleet status')),
        signal: controller.signal,
      });
      const reader = response.body?.getReader();
      await reader?.read();
      controller.abort();
      await new Promise((resolve) => setTimeout(resolve, 1800));
      // The fleet run would have logged its call after ~1.3s; the aborted run must not have.
      assert.equal(countRows(slow, 'SELECT COUNT(*) FROM audit_calls'), 0);
    } finally {
      await slow.close();
    }
  });
});
