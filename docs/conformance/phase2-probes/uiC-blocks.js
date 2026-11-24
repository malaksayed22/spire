// UI-C: registry. Every block kind mounts from a payload (mocked stream): text with a markdown list, table, chart,
// purchase_order, form, disambiguation (with the free-text option), approval, failure, facility_booking (registered
// only in src/extensions) and an unknown kind (generic fallback). Also the form and free-text inputs' focus ring.
const { launch, login, waitHome, send } = require('./uiC-env');
const path = require('path');
const SHOTS = path.resolve(__dirname, '../phase2-shots');

const MOCK = `
  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (!url.endsWith('/api/agent/run') || !window.__plan) return realFetch(input, init);
    const body = JSON.parse(init.body);
    const enc = new TextEncoder();
    const stream = new ReadableStream({ start(controller) {
      window.__plan.forEach((event, i) => setTimeout(() => {
        const e = JSON.parse(JSON.stringify(event).split('$MSG').join(body.messageId));
        controller.enqueue(enc.encode(JSON.stringify(Object.assign({ ts: new Date().toISOString() }, e)) + String.fromCharCode(10)));
      }, 20 * i));
      setTimeout(() => controller.close(), 20 * window.__plan.length + 50);
    } });
    return Promise.resolve(new Response(stream, { status: 200, headers: { 'content-type': 'application/x-ndjson' } }));
  };
`;

const req = { scenarioId: 'fallback', params: {}, prompt: 'x' };
const blocks = [
  { id: 'b_text', kind: 'text', text: 'Three things stand out:\n- Spend is up `$212,430` this quarter\n- **Network** is the fastest-growing line\n- Two hosts are degraded\n\nNext steps:\n1. Review the hosts\n2. Approve the budget' },
  { id: 'b_table', kind: 'table', title: 'Hosts', columns: [{ key: 'h', label: 'Host', kind: 'id' }, { key: 'c', label: 'Cost', kind: 'currency' }, { key: 's', label: 'State', kind: 'status' }], rows: [{ id: 'r1', cells: { h: 'HX-1', c: 1200, s: { label: 'Healthy', tone: 'success' } } }, { id: 'r2', cells: { h: 'HX-2', c: 900, s: { label: 'Degraded', tone: 'danger' } } }], actions: [] },
  { id: 'b_chart', kind: 'chart', title: 'Spend by team', unit: 'USD', bars: [{ label: 'Platform', value: 5000, tone: 'neutral' }, { label: 'Data', value: 3000, tone: 'neutral' }] },
  { id: 'b_po', kind: 'purchase_order', poNumber: 'PO-2026-0417', vendor: 'Apple Authorized Reseller', currency: 'USD', status: 'draft', lines: [{ description: 'MacBook Pro 16" M4', quantity: 2, unitPrice: 3499 }], total: 6998 },
  { id: 'b_form', kind: 'form', title: 'Which server?', description: 'I need two details before I can continue.', fields: [{ key: 'host', label: 'Hostname', type: 'text', required: true, options: [] }, { key: 'tier', label: 'Tier', type: 'select', required: true, options: [{ value: 'a', label: 'Tier A' }, { value: 'b', label: 'Tier B' }] }], submitLabel: 'Continue', request: req, resolution: { status: 'open' } },
  { id: 'b_dis', kind: 'disambiguation', question: 'The asset ID matches two devices. Which one?', options: [{ id: 'o1', label: 'Device A', detail: 'AST-1042 · London', request: req }, { id: 'o2', label: 'Device B', detail: 'AST-1042 · Dubai', request: req }], freeText: { label: 'None of these', placeholder: 'Type the asset you meant', request: req }, resolution: { status: 'open' } },
  { id: 'b_fail', kind: 'failure', title: 'The asset database did not answer', detail: 'The request timed out after 15 seconds.', step: 'Querying Asset Mgmt MCP', advice: 'Retry, or rephrase the request.', correlationId: 'COR-5E21B7A0', retry: req },
  { id: 'b_fac', kind: 'facility_booking', room: 'Atlas', building: 'Dubai HQ', start: '2026-12-04T09:00:00Z', end: '2026-12-04T10:00:00Z', capacity: 12, status: 'held' },
  { id: 'b_unknown', kind: 'weather_report', city: 'Dubai', tempC: 31, readings: [{ hour: '09:00', temp: 29 }, { hour: '12:00', temp: 33 }] },
  { id: 'b_approval', kind: 'approval', actionId: 'act_demo', title: 'Order 2 laptops', summary: 'Purchase two MacBook Pros.', risk: 'financial', facts: [{ label: 'Total', value: '$6,998' }, { label: 'Supplier', value: 'Apple Authorized Reseller' }], confirmLabel: 'Confirm PO', mutation: { tool: 'procurement', operation: 'purchase.order.create', protocol: 'json-rpc', payload: '{"vendor":"apple","qty":2,"total":6998}' }, decision: { status: 'pending' } },
];
const plan = [
  { type: 'run.started', runId: 'run_$MSG', messageId: '$MSG', routing: { mode: 'intent', scenarioId: 'fallback', toolId: null }, expects: 'text' },
  ...blocks.map((block) => ({ type: 'block', block })),
  { type: 'followups', items: [] },
  { type: 'run.finished', status: 'awaiting-input' },
];

(async () => {
  for (const [w, h] of [[1440, 900], [375, 812]]) {
    const { browser, page, logs } = await launch(w, h);
    await page.addInitScript(MOCK);
    await login(page, 'cfo');
    await waitHome(page);
    await page.evaluate((p) => { window.__plan = p; }, plan);
    await send(page, 'show everything');
    await page.getByRole('alertdialog').waitFor({ timeout: 15000 });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    const mounted = await page.evaluate(() => {
      const t = document.body.innerText;
      const has = (s) => t.includes(s);
      return {
        'text list': document.querySelectorAll('[role=listitem]').length,
        'text bold/money evidence': document.querySelectorAll('[aria-label^="Show evidence for $212,430"]').length,
        table: !!document.querySelector('[role=table][aria-label="Hosts"]'),
        chart: !!document.querySelector('[role=figure]'),
        purchase_order: has('PO-2026-0417') && has('Apple Authorized Reseller'),
        form: has('Which server?') && !!document.querySelector('input[aria-label="Hostname"]'),
        disambiguation: has('matches two devices') && !!document.querySelector('input[aria-label="None of these"]'),
        approval: has('Order 2 laptops'),
        failure: has('The asset database did not answer') && has('COR-5E21B7A0'),
        facility_booking: has('Facility booking') && has('Atlas'),
        'unknown kind (generic)': has('Weather report') && has('Dubai'),
      };
    });
    console.log(`${w}x${h} MOUNTED from payloads:`, JSON.stringify(mounted));
    if (w === 1440) {
      // inputs: focus ring + font
      for (const label of ['Hostname', 'None of these']) {
        const input = page.getByLabel(label, { exact: true });
        await input.scrollIntoViewIfNeeded();
        await input.focus();
        console.log(`INPUT "${label}" focus outline:`, JSON.stringify(await input.evaluate((e) => { const s = getComputedStyle(e); return `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor} | border ${s.borderTopColor} | font ${s.fontFamily.split(',')[0]} | height ${Math.round(e.getBoundingClientRect().height)}`; })));
      }
      // form validation + disambiguation free text
      await page.getByRole('button', { name: 'Continue' }).click();
      console.log('FORM required errors shown:', await page.getByText(/is required/).count());
      const overflow = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      console.log('overflow:', JSON.stringify(overflow));
    }
    // full-page screenshots of the long answer by scrolling the feed
    const feed = await page.evaluateHandle(() => [...document.querySelectorAll('div')].find((d) => d.scrollHeight > d.clientHeight + 200 && ['auto', 'scroll'].includes(getComputedStyle(d).overflowY)));
    for (const [i, y] of [0, 700, 1500, 2300].entries()) {
      await feed.evaluate((el, y) => { el.scrollTop = y; }, y);
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(SHOTS, `UI-C-blocks-${w}-${i + 1}.png`) });
    }
    console.log(logs.filter((l) => /pageerror|\[error\]/.test(l)).slice(0, 6).join('\n') || 'no page errors');
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
