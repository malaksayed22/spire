// UI-C: skeleton shapes mid-load (table, chart, card, approval), no spinners, shimmer honours reduced motion,
// live step label near the pending answer with the right pane closed. Streams are mocked in-page so a run can pause.
const { launch, login, waitHome, send } = require('./uiC-env');
const path = require('path');
const SHOTS = path.resolve(__dirname, '../phase2-shots');

// Replaces fetch for /api/agent/run with a stream that plays window.__plan: [{ at: ms, event }].
const MOCK = `
  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (!url.endsWith('/api/agent/run') || !window.__plan) return realFetch(input, init);
    const body = JSON.parse(init.body);
    const plan = window.__plan; const enc = new TextEncoder();
    const stream = new ReadableStream({ start(controller) {
      let last = 0;
      plan.forEach(({ at, event }) => setTimeout(() => {
        const e = JSON.parse(JSON.stringify(event).replace(/\\$MSG/g, body.messageId));
        controller.enqueue(enc.encode(JSON.stringify(Object.assign({ ts: new Date().toISOString() }, e)) + '\\n'));
      }, at));
      setTimeout(() => controller.close(), Math.max(...plan.map((p) => p.at)) + 50);
    } });
    return Promise.resolve(new Response(stream, { status: 200, headers: { 'content-type': 'application/x-ndjson' } }));
  };
`;

const started = (expects, scenarioId) => ({ at: 20, event: { type: 'run.started', runId: 'run_$MSG', messageId: '$MSG', routing: { mode: 'intent', scenarioId, toolId: null }, expects } });
const planned = { at: 40, event: { type: 'steps.planned', steps: [{ id: '$MSG-s0', label: 'Querying Odoo Finance MCP', tool: null, status: 'pending' }, { id: '$MSG-s1', label: 'Cross-referencing Asset DB', tool: null, status: 'pending' }] } };
const running = (id, at, label) => ({ at, event: { type: 'step', stepId: `$MSG-${id}`, state: 'running', ...(label ? { label } : {}) } });
const done = (id, at) => ({ at, event: { type: 'step', stepId: `$MSG-${id}`, state: 'done' } });

const CHART = { id: 'blk_c', kind: 'chart', title: 'Spend by cost centre', unit: 'USD', bars: [{ label: 'Compute', value: 82000, tone: 'neutral' }, { label: 'Storage', value: 41000, tone: 'neutral' }, { label: 'Network', value: 17500, tone: 'neutral' }] };
const PO = { id: 'blk_p', kind: 'purchase_order', poNumber: 'PO-2026-0417', vendor: 'Apple Authorized Reseller', currency: 'USD', status: 'draft', lines: [{ description: 'MacBook Pro 16" M4 · 24 GB', quantity: 4, unitPrice: 3499 }, { description: 'USB-C dock', quantity: 4, unitPrice: 189 }], total: 14752 };

const planFor = (kind) => {
  const block = kind === 'chart' ? CHART : PO;
  return [started(kind === 'chart' ? 'chart' : 'purchase_order', 'fallback'), planned, running('s0', 60), done('s0', 1500), running('s1', 1520), done('s1', 3000), { at: 3100, event: { type: 'block', block } }, { at: 3150, event: { type: 'followups', items: [] } }, { at: 3200, event: { type: 'run.finished', status: 'complete' } }];
};

const sample = (page, n = 6, gap = 110) =>
  page.evaluate(async ({ n, gap }) => {
    const el = document.querySelector('[aria-busy="true"]');
    if (!el) return null;
    const leaf = [...el.querySelectorAll('div')].find((d) => d.children.length === 0 && d.getBoundingClientRect().width > 20);
    const out = [];
    for (let i = 0; i < n; i++) { out.push(Number(getComputedStyle(leaf).opacity).toFixed(2)); await new Promise((r) => setTimeout(r, gap)); }
    return out;
  }, { n, gap });

(async () => {
  const shapes = [
    { name: 'table', prompt: 'Show our MacBook Pro inventory', real: true, label: 'Loading table' },
    { name: 'chart', prompt: 'chart please', label: 'Loading chart' },
    { name: 'card', prompt: 'purchase order please', label: 'Loading card' },
    { name: 'approval', prompt: 'I want to book time off around the long weekend', real: true, label: 'Loading approval' },
  ];
  for (const [w, h] of [[1440, 900], [375, 812]]) {
    for (const shape of shapes) {
      const { browser, page } = await launch(w, h);
      await page.addInitScript(MOCK);
      await login(page, 'cfo');
      await waitHome(page);
      if (!shape.real) await page.evaluate((plan) => { window.__plan = plan; }, planFor(shape.name === 'chart' ? 'chart' : 'card'));
      await send(page, shape.prompt);
      const sk = page.getByRole('group', { name: shape.label });
      await sk.waitFor({ timeout: 10000 });
      await page.waitForTimeout(shape.real ? 500 : 900);
      const info = await page.evaluate(() => ({
        busy: document.querySelectorAll('[aria-busy="true"]').length,
        spinnerLike: document.querySelectorAll('[role=progressbar], .animate-spin, [class*=spinner], [class*=ActivityIndicator]').length,
        step: [...document.querySelectorAll('[role=status][aria-live=polite]')].map((e) => e.textContent).filter(Boolean),
        overflow: [document.documentElement.scrollWidth, document.documentElement.clientWidth],
      }));
      console.log(`${w}x${h} ${shape.name}: skeleton "${shape.label}" shown; ${JSON.stringify(info)}`);
      await page.screenshot({ path: path.join(SHOTS, `UI-C-skeleton-${shape.name}-${w}.png`) });
      await browser.close();
    }
  }

  // shimmer vs reduced motion
  for (const reduce of [false, true]) {
    const { browser, ctx, page } = await launch(1440, 900);
    await page.emulateMedia({ reducedMotion: reduce ? 'reduce' : 'no-preference' });
    await page.addInitScript(MOCK);
    await login(page, 'cfo');
    await waitHome(page);
    await page.evaluate((plan) => { window.__plan = plan; }, planFor('chart'));
    await send(page, 'chart please');
    await page.getByRole('group', { name: 'Loading chart' }).waitFor({ timeout: 10000 });
    await page.waitForTimeout(300);
    console.log(`SHIMMER opacity samples (prefers-reduced-motion: ${reduce ? 'reduce' : 'no-preference'}):`, JSON.stringify(await sample(page)));
    await browser.close();
  }

  // live step label with the right pane closed
  {
    const { browser, page } = await launch(1440, 900);
    await page.addInitScript(MOCK);
    await login(page, 'cfo');
    await waitHome(page);
    await page.getByRole('button', { name: 'Toggle Run settings pane' }).click();
    await page.waitForTimeout(300);
    console.log('RIGHT PANE closed:', (await page.getByText('Execution Graph').count()) === 0);
    await page.evaluate((plan) => { window.__plan = plan; }, planFor('card'));
    await send(page, 'purchase order please');
    const labels = [];
    for (let i = 0; i < 14; i++) {
      await page.waitForTimeout(250);
      const t = await page.evaluate(() => [...document.querySelectorAll('[role=status][aria-live=polite]')].map((e) => e.textContent).filter(Boolean).join('|'));
      if (t && labels[labels.length - 1] !== t) labels.push(t);
    }
    console.log('INLINE live step labels over time (right pane closed):', JSON.stringify(labels));
    const live = await page.evaluate(() => [...document.querySelectorAll('[role=status][aria-live=polite]')].length);
    console.log('aria-live=polite status regions in DOM:', live);
    await page.waitForTimeout(2500);
    console.log('after finish, status text cleared:', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[role=status][aria-live=polite]')].map((e) => e.textContent).filter(Boolean))));
    await page.getByText('PO-2026-0417').first().waitFor({ timeout: 8000 });
    await page.screenshot({ path: path.join(SHOTS, 'UI-C-po-card-1440.png') });
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
