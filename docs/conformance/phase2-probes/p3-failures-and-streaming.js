// Transport failures end in a structured failure card (never a crash or raw error); incremental streaming; block registry.
// A local NDJSON server (port 8799) stands in for the API on /agent/run only, so partial streams and timings are exact.
const http = require('http');
const { launch, login, waitHome, send } = require('./lib');

const TS = new Date().toISOString();
const started = { type: 'run.started', runId: 'run_x', messageId: 'MSG', routing: { mode: 'intent', scenarioId: 'macbook-inventory', toolId: 'asset-mgmt' }, expects: 'table', ts: TS };
const planned = { type: 'steps.planned', steps: [{ id: 's0', label: 'Querying Asset Mgmt MCP', tool: 'asset-mgmt', status: 'pending' }], ts: TS };
const running = { type: 'step', stepId: 's0', state: 'running', ts: TS };
const table = (rows) => ({ type: 'block', block: { id: 'tbl1', kind: 'table', title: 'Streamed laptops', columns: [{ key: 'tag', label: 'Tag', kind: 'id' }, { key: 'model', label: 'Model', kind: 'text' }], rows, actions: [] }, ts: TS });
const row = (n) => ({ id: `r${n}`, cells: { tag: `AST-${n}`, model: `MacBook Pro ${n}` } });

const serverLog = [];
const runBodies = [];
const AREQ = (prompt, params = {}) => ({ scenarioId: 'time-off', params, prompt });
const stream = http.createServer((req, res) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  const mode = new URL(req.url, 'http://x').searchParams.get('mode');
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', async () => {
    const parsedBody = JSON.parse(body);
    const id = parsedBody.messageId;
    runBodies.push(parsedBody);
    const fix = (e) => JSON.parse(JSON.stringify(e).replace('"MSG"', JSON.stringify(id)));
    const emit = (e) => { serverLog.push(`${Date.now()} ${mode} ${e.type}`); res.write(JSON.stringify(fix(e)) + '\n'); };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    res.writeHead(200, { ...cors, 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' });
    if (mode === 'progressive') {
      emit(started); emit(planned); emit(running); await wait(300);
      emit(table([row(1), row(2)])); await wait(1800);
      emit({ type: 'block.append', blockId: 'tbl1', rows: [row(3), row(4), row(5)], ts: TS }); await wait(1800);
      emit({ type: 'block', block: { id: 't1', kind: 'text', text: 'Done streaming.' }, ts: TS });
      emit({ type: 'run.finished', status: 'complete', ts: TS });
      return res.end();
    }
    if (mode === 'midway-reset') { emit(started); emit(planned); emit(running); await wait(200); return res.socket.destroy(); }
    if (mode === 'no-finish') { emit(started); emit(planned); emit(running); await wait(100); return res.end(); }
    if (mode === 'interactive') {
      emit(started);
      if (parsedBody.directive) {
        emit({ type: 'block', block: { id: 'ans', kind: 'text', text: `Got params ${JSON.stringify(parsedBody.directive.params)}` }, ts: TS });
      } else {
        emit({ type: 'block', block: { id: 'form1', kind: 'form', title: 'Book time off', description: 'Tell me when.', fields: [
          { key: 'days', label: 'Number of days', type: 'number', required: true, options: [] },
          { key: 'kind', label: 'Leave type', type: 'select', required: true, options: [{ value: 'annual', label: 'Annual' }, { value: 'sick', label: 'Sick' }] },
          { key: 'note', label: 'Note', type: 'text', required: false, options: [] },
        ], submitLabel: 'Request leave', request: AREQ('Book leave', { who: 'me' }), resolution: { status: 'open' } }, ts: TS });
        emit({ type: 'block', block: { id: 'dis1', kind: 'disambiguation', question: 'Which office?', resolution: { status: 'open' }, options: [{ id: 'dxb', label: 'Dubai', detail: 'DXB', request: AREQ('Dubai please', { office: 'dxb' }) }], freeText: { label: 'None of these', placeholder: 'Type the office', request: AREQ('Other office', { who: 'me' }) } }, ts: TS });
      }
      emit({ type: 'run.finished', status: parsedBody.directive ? 'complete' : 'awaiting-input', ts: TS });
      return res.end();
    }
    if (mode === 'registry') {
      emit(started);
      emit({ type: 'block', block: { id: 'fb1', kind: 'facility_booking', room: 'Atlas 4.02', building: 'Dubai HQ', start: '2026-12-01T09:00:00Z', end: '2026-12-01T10:00:00Z', capacity: 8, status: 'held' }, ts: TS });
      emit({ type: 'block', block: { id: 'u1', kind: 'weather_report', city: 'Dubai', tempC: 31, nested: { wind: 'NW', gusts: [12, 18] }, readings: [{ hour: 9, temp: 28 }, { hour: 12, temp: 31 }], missing: null }, ts: TS });
      emit({ type: 'block', block: { id: 'bad1', kind: 'table', title: 'Broken table' }, ts: TS });
      emit({ type: 'block', block: { id: 'po1', kind: 'purchase_order', poNumber: 'PO-2026-0042', vendor: 'Apple Authorized Reseller', currency: 'USD', lines: [{ description: 'MacBook Pro 16"', quantity: 2, unitPrice: 2499 }], total: 4998, status: 'draft' }, ts: TS });
      emit({ type: 'run.finished', status: 'complete', ts: TS });
      return res.end();
    }
    res.end();
  });
});

const noRawText = async (page, label) => {
  const text = await page.locator('body').innerText();
  const bad = ['undefined', '[object Object]', 'TypeError', 'Unexpected token', 'ECONNRESET', 'Failed to fetch', 'nginx', 'stack trace'].filter((w) => text.includes(w));
  console.log(`  ${label}: raw/unsafe text present = ${JSON.stringify(bad)}`);
};

const failureCard = async (page, label) => {
  await page.getByText('Something did not work').first().waitFor({ timeout: 20000 });
  const text = await page.locator('body').innerText();
  const ref = /COR-[0-9A-F]{8}/.exec(text);
  const lines = text.split('\n');
  const idx = lines.findIndex((l) => l === 'Something did not work');
  console.log(`  ${label}: failure card =`, JSON.stringify(lines.slice(idx, idx + 10).filter(Boolean)));
  console.log(`  ${label}: failure cards on screen = ${await page.getByText('Something did not work').count()}, correlation id shown = ${ref ? ref[0] : 'NONE'}`);
  await noRawText(page, label);
};

(async () => {
  await new Promise((r) => stream.listen(8799, r));
  const { browser, page, logs } = await launch();
  await login(page, 'cfo');
  await waitHome(page);
  const fresh = async () => { await page.goto('http://localhost:8082/', { waitUntil: 'domcontentloaded' }); await waitHome(page); };
  const redirectTo = (mode) => page.route('**/api/agent/run', (route) => route.continue({ url: `http://localhost:8799/api/agent/run?mode=${mode}` }));
  const reset = () => page.unroute('**/api/agent/run');

  console.log('A. HTTP 500 with the contract error body');
  await page.route('**/api/agent/run', (route) => route.fulfill({ status: 500, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side. Quote this reference if you contact support.', correlationId: 'COR-DEADBEEF' } }) }));
  await send(page, 'Show our MacBook Pro inventory');
  await failureCard(page, 'A');
  await reset(); await fresh();

  console.log('B. HTTP 502 with a non-JSON body (proxy error page)');
  await page.route('**/api/agent/run', (route) => route.fulfill({ status: 502, contentType: 'text/html', headers: { 'Access-Control-Allow-Origin': '*' }, body: '<html>Bad gateway at nginx/1.2.3 stack trace...</html>' }));
  await send(page, 'Show our MacBook Pro inventory');
  await failureCard(page, 'B');
  await reset(); await fresh();

  console.log('C. malformed NDJSON line after run.started');
  await page.route('**/api/agent/run', async (route) => {
    const req = JSON.parse(route.request().postData());
    const first = JSON.stringify({ ...started, messageId: req.messageId });
    await route.fulfill({ status: 200, contentType: 'application/x-ndjson', headers: { 'Access-Control-Allow-Origin': '*' }, body: first + '\n{"type":"block","block":{"id":\nthis is not json at all\n' });
  });
  await send(page, 'Show our MacBook Pro inventory');
  await failureCard(page, 'C');
  await reset(); await fresh();

  console.log('D. stream dies mid-way (socket reset after 3 events)');
  await redirectTo('midway-reset');
  await send(page, 'Show our MacBook Pro inventory');
  await failureCard(page, 'D');
  const stepText = await page.locator('body').innerText();
  console.log('  D: execution graph =', JSON.stringify(stepText.split('\n').filter((l) => /Querying Asset Mgmt|Failed$|Fetching/.test(l))));
  await reset(); await fresh();

  console.log('E. stream ends cleanly without run.finished');
  await redirectTo('no-finish');
  await send(page, 'Show our MacBook Pro inventory');
  await failureCard(page, 'E');
  await reset(); await fresh();

  console.log('F. network down (request refused before any response)');
  await page.route('**/api/agent/run', (route) => route.abort('connectionrefused'));
  await send(page, 'Show our MacBook Pro inventory');
  await failureCard(page, 'F');
  await reset(); await fresh();

  console.log('G. progressive stream: rows visible while the run is in progress');
  await redirectTo('progressive');
  const t0 = Date.now();
  await send(page, 'Show our MacBook Pro inventory');
  const seen = {};
  const mark = (k) => { if (seen[k] === undefined) seen[k] = Date.now() - t0; };
  for (let i = 0; i < 400 && seen.done === undefined; i++) {
    const info = await page.evaluate(() => ({ rows: document.querySelectorAll('[role=row]').length, done: document.body.innerText.includes('Done streaming.') }));
    if (info.rows >= 3) mark('2rows');
    if (info.rows >= 6) mark('5rows');
    if (info.done) mark('done');
    await page.waitForTimeout(30);
  }
  console.log('  client DOM timeline (ms after send):', JSON.stringify(seen));
  const base = Number(serverLog.find((l) => l.includes('progressive')).split(' ')[0]);
  console.log('  server emit timeline (ms after first event):', JSON.stringify(serverLog.filter((l) => /progressive (block|run.finished)/.test(l)).map((l) => `${Number(l.split(' ')[0]) - base} ${l.split(' ').slice(2).join(' ')}`)));
  console.log(`  FIRST ROWS RENDERED BEFORE RUN FINISHED: ${seen['2rows'] < seen.done} (by ${seen.done - seen['2rows']}ms); block.append grew the table to 5 rows: ${seen['5rows'] !== undefined}`);
  await reset(); await fresh();

  console.log('H. block registry: registered extension, unknown kind (generic), invalid known kind, purchase order');
  await redirectTo('registry');
  await send(page, 'Show our MacBook Pro inventory');
  await page.getByText('PO-2026-0042').waitFor({ timeout: 20000 });
  const body = await page.locator('body').innerText();
  const flag = (words) => JSON.stringify(words.map((w) => `${w}:${body.includes(w)}`));
  console.log('  facility_booking card (one registered component):', flag(['Atlas 4.02', 'Dubai HQ', 'Held', '8 people']));
  console.log('  unknown "weather_report" -> generic list/table:', flag(['Weather report', 'Temp c', '31', 'NW', 'Hour', '—']));
  console.log('  invalid table -> failure card with reference:', body.includes('Part of the answer could not be shown'), (/COR-[0-9A-F]{8}/.exec(body) || ['(absent)'])[0]);
  console.log('  purchase order:', flag(['PO-2026-0042', 'Apple Authorized Reseller', '$4,998.00', 'Draft']));
  await noRawText(page, 'H');
  await reset();

  console.log('I. form block + disambiguation free text');
  await redirectTo('interactive');
  await send(page, 'Book some leave');
  await page.getByText('Book time off').first().waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: 'Request leave' }).click();
  await page.getByText('Number of days is required.').waitFor();
  console.log('  required validation shown; no request sent yet =', runBodies.filter((b) => b.directive).length === 0);
  await page.getByLabel('Number of days').fill('abc');
  await page.getByRole('button', { name: 'Request leave' }).click();
  console.log('  numeric validation:', await page.getByText('Number of days must be a number.').count() > 0);
  await page.getByLabel('Number of days').fill('2');
  await page.getByRole('radio', { name: 'Sick' }).click();
  await page.getByRole('button', { name: 'Request leave' }).click();
  await page.getByText(/Got params/).first().waitFor({ timeout: 20000 });
  const formReq = runBodies.filter((b) => b.directive)[0];
  console.log('  submit -> directive:', JSON.stringify(formReq.directive), '| prompt:', formReq.prompt);
  console.log('  form disabled after submit:', await page.getByRole('button', { name: 'Request leave' }).isDisabled());
  await fresh();
  await send(page, 'Book some leave');
  await page.getByLabel('None of these').waitFor({ timeout: 20000 });
  await page.getByLabel('None of these').fill('Riyadh');
  await page.getByRole('button', { name: 'Send answer' }).click();
  await page.getByText(/Got params/).first().waitFor({ timeout: 20000 });
  const freeReq = runBodies.filter((b) => b.directive).pop();
  console.log('  free text -> directive:', JSON.stringify(freeReq.directive), '| prompt:', freeReq.prompt);
  await reset();

  console.log('PAGE ERRORS:', JSON.stringify(logs.filter((l) => l.startsWith('[pageerror]'))));
  await browser.close();
  stream.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
