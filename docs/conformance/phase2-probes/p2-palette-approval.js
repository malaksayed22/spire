// Slash palette sends invoke.toolId; approval gate: one /execute even on double click; read-only is refused with a switch-mode affordance.
const { launch, login, waitHome, send, API } = require('./lib');

const LEAVE = 'I want to book time off around the long weekend';
const tokenOf = (page) => page.evaluate(() => localStorage.getItem('spire.token'));
const auditCount = async (page) => {
  const token = await tokenOf(page);
  const body = await (await fetch(`${API}/api/audit`, { headers: { Authorization: `Bearer ${token}` } })).json();
  const list = Array.isArray(body) ? body : body.entries;
  return { total: list.length, writes: list.filter((e) => e.access === 'write').length };
};

const watchGate = (page) => {
  const calls = [];
  page.on('request', (r) => {
    const m = /\/api\/actions\/([^/]+)\/(challenge|execute|decline)$/.exec(r.url());
    if (m && r.method() === 'POST') calls.push(`${m[2]}:${m[1]}`);
  });
  page.on('response', async (r) => {
    const m = /\/api\/actions\/([^/]+)\/(challenge|execute|decline)$/.exec(r.url());
    if (m && r.request().method() === 'POST') calls.push(`  -> ${m[2]} ${r.status()}`);
  });
  return calls;
};

(async () => {
  // ---- 1. slash palette ----
  {
    const { browser, page, logs } = await launch();
    await login(page, 'cfo');
    await waitHome(page);
    let runBody = null;
    page.on('request', (r) => { if (r.url().endsWith('/api/agent/run')) runBody = r.postData(); });
    const box = page.getByLabel('Message Spire').first();
    await box.fill('/');
    const items = await page.getByRole('menuitem').allInnerTexts();
    console.log('PALETTE items:', items.map((t) => t.replace(/\n/g, ' ')).slice(0, 3), `(${items.length} total, from GET /api/commands)`);
    await page.getByRole('menuitem', { name: /^[/]inventory,/ }).click();
    console.log('TEMPLATE in composer:', await box.inputValue());
    await box.press('Enter');
    await page.waitForFunction(() => document.body.innerText.includes('inventory') || true);
    for (let i = 0; i < 100 && !runBody; i++) await page.waitForTimeout(50);
    console.log('REQUEST BODY to /api/agent/run:', runBody);
    const parsed = JSON.parse(runBody);
    console.log('invoke =', JSON.stringify(parsed.invoke), '| directive =', JSON.stringify(parsed.directive));
    await browser.close();
  }

  // ---- 2. executing mode (cfo): double click approve -> one execute ----
  {
    const { browser, page } = await launch();
    await login(page, 'cfo');
    await waitHome(page);
    const gate = watchGate(page);
    const before = await auditCount(page);
    await send(page, LEAVE);
    const approve = page.getByRole('button', { name: 'Submit request', exact: true });
    await approve.waitFor({ timeout: 30000 });
    console.log('APPROVAL CARD shown; confirm button label:', await approve.innerText());
    await approve.dblclick();
    await page.getByText(/Committed ·/).waitFor({ timeout: 20000 });
    await page.waitForTimeout(500);
    const after = await auditCount(page);
    console.log('GATE CALLS (cfo, double click):', JSON.stringify(gate));
    console.log('execute requests =', gate.filter((c) => c.startsWith('execute:')).length, '| audit before', JSON.stringify(before), 'after', JSON.stringify(after));
    console.log('CARD:', (await page.getByText(/Committed ·/).innerText()));
    await browser.close();
  }

  // ---- 3. read-only (ceo): approve refused ----
  {
    const { browser, page } = await launch();
    await login(page, 'ceo');
    await waitHome(page);
    console.log('CEO mode badge:', await page.getByRole('switch').first().innerText());
    const gate = watchGate(page);
    const before = await auditCount(page);
    await send(page, LEAVE);
    const approve = page.getByRole('button', { name: 'Submit request', exact: true });
    await approve.waitFor({ timeout: 30000 });
    await approve.click();
    const switchBtn = page.getByRole('button', { name: 'Switch to Executing mode' });
    await switchBtn.waitFor({ timeout: 15000 });
    const after = await auditCount(page);
    console.log('GATE CALLS (ceo):', JSON.stringify(gate));
    console.log('execute requests =', gate.filter((c) => c.startsWith('execute:')).length, '| audit writes before/after', before.writes, after.writes, '(no write)');
    console.log('CARD still pending, "Committed" shown?', await page.getByText(/Committed ·/).count() > 0);
    await switchBtn.click();
    await page.waitForFunction(() => document.body.innerText.includes('Mode: Executing'));
    await page.getByRole('button', { name: 'Submit request', exact: true }).click();
    await page.getByText(/Committed ·/).waitFor({ timeout: 20000 });
    const final = await auditCount(page);
    console.log('AFTER switching mode and approving: Committed shown; audit writes', final.writes, '| gate:', JSON.stringify(gate));
    await browser.close();
  }
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
