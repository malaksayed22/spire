// UI-A probe 2: Run settings pane contents after a real run: execution graph, ledger format + payload equality,
// grounding-source checkboxes -> run request body, citations and links, raw view, evidence, collapsed logging.
// Run: APP_URL=http://localhost:8821 API_URL=http://localhost:8811 node uiA-audit.js
const { launch, login, waitHome, send, API } = require('./lib');

const PROMPT = 'Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies';
const settle = (page, ms = 300) => page.waitForTimeout(ms);
const token = (page) => page.evaluate(() => localStorage.getItem('spire.token'));
const apiGet = async (page, path) => {
  const t = await token(page);
  const res = await fetch(`${API}/api${path}`, { headers: { Authorization: `Bearer ${t}` } });
  return res.json();
};
const auditList = async (page) => {
  const body = await apiGet(page, '/audit');
  return Array.isArray(body) ? body : body.entries;
};
const waitRunDone = async (page) => {
  await page.waitForFunction(() => !document.querySelector('[aria-label="Execution steps"] [aria-label$="In progress…"], [aria-label="Execution steps"] [aria-label$="Fetching…"]'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
};

(async () => {
  const { browser, page, logs } = await launch(1440, 900);
  await login(page, 'cfo');
  await waitHome(page);
  await settle(page, 600);

  const runBodies = [];
  const putBodies = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/api/agent/run') && r.method() === 'POST') runBodies.push(JSON.parse(r.postData()));
    if (r.url().endsWith('/api/session/sources') && r.method() === 'PUT') putBodies.push(JSON.parse(r.postData()));
  });

  console.log('== MK-13 Grounding Sources ==');
  const boxes = page.getByRole('checkbox');
  const initial = await boxes.evaluateAll((els) => els.map((e) => `${e.getAttribute('aria-label')}=${e.getAttribute('aria-checked')}`));
  console.log('checkboxes (role=checkbox, aria-checked):', JSON.stringify(initial));
  const anchors = await page.locator('a[target=_blank]').evaluateAll((els) => els.map((e) => ({ href: e.getAttribute('href'), rel: e.getAttribute('rel'), name: e.getAttribute('aria-label'), w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) })));
  console.log('external anchors:', anchors.length, JSON.stringify(anchors.slice(0, 2)));
  const me = await apiGet(page, '/auth/me');
  const meSession = me.session || me;
  console.log('anchor hrefs equal session.sources urls:', JSON.stringify(anchors.map((a) => a.href)) === JSON.stringify(meSession.sources.map((s) => s.url)));

  await page.getByRole('checkbox', { name: 'Legacy Asset Register' }).click();
  await settle(page, 600);
  await page.getByRole('checkbox', { name: 'Odoo ERP' }).click();
  await settle(page, 600);
  console.log('PUT /api/session/sources bodies:', JSON.stringify(putBodies));
  const afterToggle = await boxes.evaluateAll((els) => els.map((e) => `${e.getAttribute('aria-label')}=${e.getAttribute('aria-checked')}`));
  console.log('after toggling Legacy (on) and Odoo ERP (off):', JSON.stringify(afterToggle));
  await page.reload();
  await waitHome(page);
  await settle(page, 800);
  console.log('after reload:', JSON.stringify(await boxes.evaluateAll((els) => els.map((e) => `${e.getAttribute('aria-label')}=${e.getAttribute('aria-checked')}`))));

  console.log('\n== run (SC-01) ==');
  await send(page, PROMPT);
  await settle(page, 700);
  const live = await page.evaluate(() => ({
    graph: document.querySelector('[aria-label="Execution steps"]')?.getAttribute('aria-live'),
    log: document.querySelector('[aria-label="Audit ledger"]')?.getAttribute('aria-live') || document.querySelector('[aria-label="Audit ledger"]')?.querySelector('[aria-live]')?.getAttribute('aria-live'),
  }));
  console.log('aria-live: execution graph =', live.graph, '| ledger =', live.log);
  const midSteps = await page.locator('[aria-label="Execution steps"] [role=listitem]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  console.log('steps while running:', JSON.stringify(midSteps));
  await page.screenshot({ path: '../phase2-shots/UI-A-graph-running-1440.png' });
  await waitRunDone(page);
  console.log('run request sources:', JSON.stringify(runBodies[0]?.sources), '(Legacy on, Odoo off -> expect no odoo id, legacy id present)');
  console.log('full run body keys:', Object.keys(runBodies[0] || {}).join(','));
  const endSteps = await page.locator('[aria-label="Execution steps"] [role=listitem]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  console.log('steps after run:', JSON.stringify(endSteps));
  await page.screenshot({ path: '../phase2-shots/UI-A-pane-after-run-1440.png' });

  console.log('\n== MK-12 / DP-21 ledger ==');
  const lines = await page.locator('[aria-label="Audit ledger"] [role=button]').evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
  const fmt = /^\[\d\d:\d\d:\d\d\] ADT-\d{5}: (OK|DECLINED|FAILED|BLOCKED)$/;
  console.log('lines:', lines.length, '| all match [hh:mm:ss] ADT-xxxxx: STATUS =', lines.every((l) => fmt.test(l)), '| sample:', JSON.stringify(lines.slice(-3)));
  const terminalText = (await page.locator('[aria-label="Audit ledger"]').innerText()).split('\n').filter(Boolean);
  console.log('last terminal line:', JSON.stringify(terminalText[terminalText.length - 1]));
  const server = await auditList(page);
  console.log('server rows:', server.length, '| ids in UI order (oldest first) equal reversed server order (server lists newest first):', JSON.stringify(lines.map((l) => /ADT-\d{5}/.exec(l)[0])) === JSON.stringify(server.map((r) => r.id).reverse()));
  const fam = await page.locator('[aria-label="Audit ledger"] [role=button]').first().evaluate((e) => getComputedStyle(e.querySelector('div') || e).fontFamily);
  console.log('ledger line font-family:', fam);
  const firstLine = page.locator('[aria-label="Audit ledger"] [role=button]').first();
  console.log('line title attr (local time + tz abbrev + UTC):', JSON.stringify(await firstLine.getAttribute('title')));

  // detail view: last line
  const lastBtn = page.locator('[aria-label="Audit ledger"] [role=button]').last();
  await lastBtn.click();
  await settle(page, 300);
  const lastId = /ADT-\d{5}/.exec(await lastBtn.innerText())[0];
  const row = server.find((r) => r.id === lastId);
  const detail = await page.evaluate((id) => {
    const code = document.querySelector(`[aria-label="Request payload of ${id}"]`);
    const log = document.querySelector('[aria-label="Audit ledger"]');
    return { payload: code ? code.textContent : null, text: log.innerText };
  }, lastId);
  console.log(`detail ${lastId}: payload equals GET /api/audit requestPayload exactly =`, detail.payload === row.requestPayload, `(${row.requestPayload.length} chars)`);
  for (const needle of [row.prompt, row.tool, row.hash, row.ts]) console.log('  detail contains', JSON.stringify(needle.slice(0, 40)), '=', detail.text.includes(needle));
  console.log('  local time label with tz abbreviation present:', /Local time \([A-Za-z+0-9:-]+\)/.test(detail.text));
  const tokenColors = await page.evaluate((id) => Array.from(document.querySelector(`[aria-label="Request payload of ${id}"]`).querySelectorAll('span')).map((s) => getComputedStyle(s).color).filter((v, i, a) => a.indexOf(v) === i).length, lastId);
  console.log('  payload syntax-highlight distinct colours:', tokenColors);
  await page.screenshot({ path: '../phase2-shots/UI-A-ledger-detail-1440.png' });
  const controls = await page.locator('[role=complementary][aria-label="Control and audit plane"] button, [aria-label="Control and audit plane"] [role=button]').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') || e.innerText).trim()));
  console.log('pane controls:', JSON.stringify(controls.filter((c) => !c.startsWith('ADT-'))), '| any edit/delete/remove:', controls.some((c) => /edit|delete|remove/i.test(c)));
  await lastBtn.click();

  await page.getByRole('tab', { name: 'Changes only' }).click();
  await settle(page, 300);
  const changeLines = await page.locator('[aria-label="Audit ledger"] [role=button]').count();
  console.log('Changes only filter:', changeLines, 'lines; server writes =', server.filter((r) => r.access === 'write').length);
  await page.getByRole('tab', { name: 'All calls' }).click();

  console.log('\n== citations (DP-22): re-enable Odoo ERP, ask again in a new conversation ==');
  await page.getByRole('checkbox', { name: 'Odoo ERP' }).click();
  await settle(page, 600);
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await waitHome(page);
  await send(page, PROMPT);
  await settle(page, 700);
  await waitRunDone(page);
  console.log('second run sources include odoo-erp:', runBodies[runBodies.length - 1].sources.includes('odoo-erp'));
  const cites = await page.getByRole('heading', { name: 'Sources for this answer' }).locator('xpath=..').locator('a').evaluateAll((els) => els.map((e) => ({ href: e.getAttribute('href'), target: e.getAttribute('target'), rel: e.getAttribute('rel'), text: e.innerText.replace(/\s+/g, ' ').slice(0, 110) })));
  console.log('citation anchors:', cites.length);
  cites.slice(0, 3).forEach((c) => console.log('  ', JSON.stringify(c)));

  console.log('\n== raw view ==');
  await page.getByRole('switch', { name: 'Raw event view' }).click();
  await settle(page, 300);
  const rawText = await page.locator('[aria-label="Raw stream events of the current run"]').textContent();
  const rawLines = rawText.split('\n');
  console.log('raw event lines:', rawLines.length, '| types:', JSON.stringify(rawLines.map((l) => JSON.parse(l).type).filter((v, i, a) => a.indexOf(v) === i)));
  await page.screenshot({ path: '../phase2-shots/UI-A-raw-events-1440.png' });
  await page.getByRole('switch', { name: 'Raw event view' }).click();

  console.log('\n== SC-12 collapsed pane keeps logging ==');
  const before = (await auditList(page)).length;
  await page.keyboard.press('Control+.');
  await settle(page, 300);
  console.log('pane present:', await page.locator('[aria-label="Control and audit plane"]').count());
  await send(page, 'Show CapEx requests awaiting approval');
  await settle(page, 4000);
  const afterCount = (await auditList(page)).length;
  console.log('server audit rows before/after the prompt sent while collapsed:', before, '->', afterCount);
  await page.keyboard.press('Control+.');
  await settle(page, 1500);
  const lines2 = await page.locator('[aria-label="Audit ledger"] [role=button]').count();
  console.log('pane present after Ctrl+. :', await page.locator('[aria-label="Control and audit plane"]').count(), '| ledger lines after re-opening:', lines2);

  console.log('\n== ES-11 evidence ==');
  const figure = page.getByRole('button', { name: /^Show evidence for/ }).first();
  const figCount = await page.getByRole('button', { name: /^Show evidence for/ }).count();
  console.log('evidence buttons in the feed:', figCount);
  if (figCount > 0) {
    await page.keyboard.press('Control+.');
    await settle(page, 300);
    await figure.scrollIntoViewIfNeeded();
    const name = await figure.getAttribute('aria-label');
    await figure.click();
    await settle(page, 800);
    console.log('clicked:', name, '| pane open:', await page.locator('[aria-label="Control and audit plane"]').count());
    console.log('banner:', JSON.stringify(await page.getByText(/^Evidence for /).first().innerText()));
    console.log('Clear button present:', await page.getByRole('button', { name: 'Clear', exact: true }).count());
    await page.screenshot({ path: '../phase2-shots/UI-A-evidence-1440.png' });
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await settle(page, 300);
    console.log('after Clear banner count:', await page.getByText(/^Evidence for /).count());
  }

  console.log('\nconsole errors:', logs.filter((l) => /\[error\]|pageerror/i.test(l)).slice(0, 10));
  await browser.close();
})().catch((e) => {
  console.error('PROBE FAILED', e);
  process.exit(1);
});
