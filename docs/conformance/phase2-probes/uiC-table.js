// UI-C: table card. Real invoice answer (table + chart) and a generated 50-row payload with columns the demo never had.
// Measures roles, aria-sort sequence, sticky header, bounded scroll with every row reachable, fonts, user-select,
// evidence control, contrast of the colours used, chart series colour, footer action.
const { launch, login, waitHome, send, NDJSON } = require('./uiC-env');
const path = require('path');
const SHOTS = path.resolve(__dirname, '../phase2-shots');

const hex = (c) => c;
const lum = (rgb) => {
  const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const x = lum(a), y = lum(b); return ((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(2); };
const parse = (css) => (css.match(/[\d.]+/g) || []).slice(0, 3).map(Number);

const makeRows = (n) =>
  Array.from({ length: n }, (_, i) => ({
    id: `srv-${String(i).padStart(3, '0')}`,
    cells: {
      host: `HX-${1000 + ((i * 37) % 997)}`,
      mac: [0, 1, 2, 3, 4, 5].map((k) => ((i * 53 + k * 29) % 256).toString(16).padStart(2, '0').toUpperCase()).join(':'),
      region: ['Frankfurt', 'Dubai', 'Singapore', 'Virginia'][i % 4],
      cores: 8 + (i % 7) * 8,
      cost: 1200 + ((i * 731) % 9000),
      installed: `2025-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`,
      state: i % 9 === 0 ? { label: 'Degraded', tone: 'danger' } : i % 5 === 0 ? { label: 'Patching', tone: 'running' } : { label: 'Healthy', tone: 'success' },
    },
  }));

const table50 = {
  id: 'blk_t50', kind: 'table', title: 'EC2 fleet spend, 50 hosts',
  columns: [
    { key: 'host', label: 'Host', kind: 'id' },
    { key: 'mac', label: 'MAC address', kind: 'id' },
    { key: 'region', label: 'Region', kind: 'text' },
    { key: 'cores', label: 'vCPU', kind: 'number' },
    { key: 'cost', label: 'Monthly cost', kind: 'currency' },
    { key: 'installed', label: 'Installed', kind: 'date' },
    { key: 'state', label: 'State', kind: 'status' },
  ],
  rows: makeRows(50),
  actions: [{ id: 'act_1', label: 'Export report', request: { scenarioId: 'fleet-status', params: {}, prompt: 'Export report' } }],
};

const stream50 = (route) => {
  const body = route.request().postDataJSON();
  const ts = new Date().toISOString();
  route.fulfill({
    status: 200, contentType: 'application/x-ndjson',
    body: NDJSON([
      { type: 'run.started', runId: 'run_' + body.messageId, messageId: body.messageId, routing: { mode: 'intent', scenarioId: 'fleet-status', toolId: null }, expects: 'table', ts },
      { type: 'block', block: { id: 'blk_intro', kind: 'text', text: 'There are `50` hosts costing `$212,430` per month.' }, ts },
      { type: 'block', block: table50, ts },
      { type: 'followups', items: ['Sort by cost'], ts },
      { type: 'run.finished', status: 'complete', ts },
    ]),
  });
};

(async () => {
  // ---------- A. generated 50-row payload
  {
    const { browser, page } = await launch(1440, 900);
    await page.route('**/api/agent/run', stream50);
    await login(page, 'cfo');
    await waitHome(page);
    await send(page, 'show the 50 hosts');
    await page.getByRole('table', { name: 'EC2 fleet spend, 50 hosts' }).waitFor({ timeout: 20000 });
    await page.waitForTimeout(600);
    const table = page.getByRole('table', { name: 'EC2 fleet spend, 50 hosts' });
    console.log('ROLES:', JSON.stringify(await table.evaluate((t) => ({
      table: t.getAttribute('role'), rows: t.querySelectorAll('[role=row]').length, columnheaders: t.querySelectorAll('[role=columnheader]').length,
      cells: t.querySelectorAll('[role=cell]').length, rowcount: t.getAttribute('aria-rowcount'), colcount: t.getAttribute('aria-colcount'),
    }))));
    console.log('SORT buttons:', JSON.stringify(await table.getByRole('button', { name: /^Sort by/ }).evaluateAll((b) => b.map((x) => x.getAttribute('aria-label')))));

    const firstRow = () => table.locator('[role=row]').nth(1).innerText().then((t) => t.replace(/\n/g, ' | '));
    const sortAttr = (label) => page.getByRole('columnheader').filter({ has: page.getByRole('button', { name: label }) }).first().getAttribute('aria-sort');
    const seq = [{ step: 'initial', sort: await sortAttr('Sort by Monthly cost'), first: await firstRow() }];
    for (const step of ['click 1', 'click 2', 'click 3']) {
      await page.getByRole('button', { name: 'Sort by Monthly cost' }).click();
      seq.push({ step, sort: await sortAttr('Sort by Monthly cost'), first: await firstRow(), other: await sortAttr('Sort by Host') });
    }
    console.log('ARIA-SORT sequence on Monthly cost:');
    seq.forEach((s) => console.log('  ', JSON.stringify(s)));

    // sticky header + bounded scroll area + all rows reachable
    const viewport = page.getByRole('region', { name: /scrollable table/ });
    await page.getByRole('button', { name: 'Sort by Host' }).click(); // ascending by host so last row is known
    await viewport.scrollIntoViewIfNeeded();
    const m0 = await viewport.evaluate((v) => ({ client: v.clientHeight, scroll: v.scrollHeight, top: v.getBoundingClientRect().top, overflowY: getComputedStyle(v).overflowY, headerTop: v.querySelector('[role=row]').getBoundingClientRect().top, headerPos: getComputedStyle(v.querySelector('[role=row]')).position }));
    console.log('VIEWPORT bounded:', JSON.stringify(m0), '| max-height ok:', m0.client <= 384);
    const sticky = [];
    for (const y of [0, 400, 1200, 99999]) {
      const r = await viewport.evaluate((v, y) => { v.scrollTop = y; return new Promise((res) => requestAnimationFrame(() => res({ scrollTop: Math.round(v.scrollTop), viewportTop: Math.round(v.getBoundingClientRect().top), headerTop: Math.round(v.querySelector('[role=row]').getBoundingClientRect().top), firstVisibleRowText: [...v.querySelectorAll('[role=row]')].slice(1).find((r) => r.getBoundingClientRect().bottom > v.getBoundingClientRect().top + 44).innerText.split('\n')[0] }))); }, y);
      sticky.push(r);
    }
    console.log('STICKY header while scrolling the 50 rows:');
    sticky.forEach((s) => console.log('  ', JSON.stringify(s)));
    console.log('ALL ROWS reachable: row count in DOM =', await table.locator('[role=row]').count() - 1, '(of 50), no "Show all" button:', (await page.getByRole('button', { name: /Show all|Show fewer/ }).count()) === 0);
    await viewport.evaluate((v) => { v.scrollTop = 0; });

    // fonts + selection
    const fonts = await page.evaluate(() => {
      const fam = (el) => getComputedStyle(el).fontFamily.split(',')[0].replace(/"/g, '');
      const t = document.querySelector('[role=table]');
      const colIndex = (label) => [...t.querySelectorAll('[role=columnheader]')].findIndex((h) => h.textContent.includes(label));
      const out = {};
      for (const label of ['Host', 'MAC address', 'vCPU', 'Monthly cost', 'Installed', 'Region', 'State']) {
        const idx = colIndex(label);
        const cells = [...t.querySelectorAll('[role=row]')].slice(1, 40).map((r) => r.querySelectorAll('[role=cell]')[idx]);
        const faces = new Set(cells.map((c) => { const leaf = [...c.querySelectorAll('div')].reverse().find((d) => d.children.length === 0 && d.textContent.trim()) || c; return fam(leaf); }));
        out[label] = [...faces].join(',');
      }
      const cell = t.querySelector('[role=cell]');
      out.userSelect = getComputedStyle(t.querySelectorAll('[role=cell]')[1].querySelector('div') || cell).userSelect;
      out.docFontsLoaded = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family).join(',');
      return out;
    });
    console.log('FONT families per column (first 40 rows):', JSON.stringify(fonts, null, 1));

    // text block currency is an evidence control
    const intro = page.getByRole('button', { name: /Show evidence for \$212,430/ });
    console.log('TEXT currency evidence button count:', await intro.count());

    // evidence from a currency cell: close right pane, click, pane re-opens
    const evidenceButtons = table.getByRole('button', { name: /^Show evidence for/ });
    console.log('CELL evidence buttons:', await evidenceButtons.count(), '| first name:', await evidenceButtons.first().getAttribute('aria-label'));
    await page.getByRole('button', { name: 'Toggle Run settings pane' }).click();
    await page.waitForTimeout(300);
    const paneBefore = await page.getByText('Execution Graph').count();
    await evidenceButtons.first().click();
    await page.waitForTimeout(500);
    console.log('EVIDENCE click: Run settings pane visible before/after:', paneBefore > 0, '->', (await page.getByText('Execution Graph').count()) > 0);

    // contrast of colours used in the table card
    const colours = await page.evaluate(() => {
      const t = document.querySelector('[role=table]');
      const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c && c !== 'rgba(0, 0, 0, 0)') return c; } return 'rgb(15,23,42)'; };
      const pick = (el) => ({ fg: getComputedStyle(el).color, bg: bgOf(el), text: el.textContent.slice(0, 18) });
      const header = t.querySelector('[role=columnheader] div[dir=auto]');
      const cell = t.querySelectorAll('[role=row]')[2].querySelectorAll('[role=cell]')[2].querySelector('div[dir=auto]');
      const money = t.querySelectorAll('[role=row]')[2].querySelectorAll('[role=cell]')[4].querySelector('div[dir=auto]');
      const title = document.querySelector('[role=table]').previousElementSibling.querySelector('div[dir=auto]');
      return [pick(header), pick(cell), pick(money), pick(title)];
    });
    console.log('CONTRAST (text on its background):');
    colours.forEach((c) => console.log('  ', c.text.padEnd(18), c.fg, 'on', c.bg, '=', ratio(parse(c.fg), parse(c.bg))));

    await page.screenshot({ path: path.join(SHOTS, 'UI-C-table50-1440.png') });
    await browser.close();
  }

  // ---------- B. real invoice answer: table + chart
  {
    const { browser, page } = await launch(1440, 900);
    await login(page, 'cfo');
    await waitHome(page);
    await send(page, 'Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies');
    await page.getByRole('figure').first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(800);
    const chart = page.getByRole('figure').first();
    console.log('CHART aria-label:', (await chart.getAttribute('aria-label')).slice(0, 120));
    const fills = await chart.evaluate((c) => [...c.querySelectorAll('div')].filter((d) => d.style.width && d.style.width.endsWith('%')).map((d) => getComputedStyle(d).backgroundColor));
    console.log('CHART bar colours (server sends tone=danger for every bar):', JSON.stringify([...new Set(fills)]), '(#7C93B5 = rgb(124, 147, 181) neutral series)');
    console.log('CHART value buttons:', JSON.stringify(await chart.getByRole('button').evaluateAll((b) => b.map((x) => x.getAttribute('aria-label')))));
    await chart.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(SHOTS, 'UI-C-chart-1440.png') });
    const footer = page.getByRole('button', { name: /Request credit note/ });
    console.log('TABLE footer action:', await footer.count(), '| bg:', await footer.evaluate((b) => getComputedStyle(b).backgroundColor), '| has external-link icon child:', await footer.evaluate((b) => b.querySelectorAll('div').length));
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
