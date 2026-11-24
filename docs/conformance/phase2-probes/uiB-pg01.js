// PG-01: for each persona, every nav destination: content, loading, empty, error, deep-link reload, back/forward, unknown route.
// Also DP-12 role blocking by direct URL with the network captured.
// Run: node uiB-pg01.js   (UI-B servers: API 8812, web 8822; see uiB-lib.js)
const fs = require('fs');
const { launch, login, waitHome, BASE, sleep } = require('./uiB-lib');
const { navClick: libNav, menuLabels, navRoot } = require('./uiB-lib');

const PAGES = {
  '/workspaces': { api: '/api/workspaces', label: 'Workspaces', loading: 'Loading workspaces', empty: 'No workspaces yet', content: (p) => p.getByText('Pinned prompt').count() },
  '/decisions': { api: '/api/decisions', label: 'Decisions', loading: 'Loading decisions', empty: 'No decisions yet', content: (p) => p.getByRole('button', { name: 'Open conversation' }).count() },
  '/agent-studio': { api: '/api/tools', label: 'Agent Studio', loading: 'Loading tools', empty: 'No tools are connected', content: async (p) => (await p.getByRole('row').count()) - 1 },
  '/fleet': { api: '/api/fleet', label: 'Fleet Management', loading: 'Loading fleet', empty: 'No servers in the inventory', content: async (p) => (await p.getByRole('row').count()) - 1 },
  '/capex': { api: '/api/capex', label: 'CapEx Approvals', loading: 'Loading CapEx requests', empty: 'No CapEx requests', content: async (p) => (await p.getByRole('row').count()) - 1 },
};
const ERR = { error: { code: 'internal_error', message: 'Something went wrong on our side. Quote this reference if you contact support.', correlationId: 'COR-TEST0001' } };
const out = [];
const log = (...a) => { const s = a.join(' '); console.log(s); out.push(s); };

const navClick = libNav;
const CHROME_H1 = ['Spire', 'Control & audit', 'Execution graph', 'Immutable audit ledger', 'Sources'];
const h1 = async (page) => (await page.locator('h1').allTextContents()).filter((t) => !CHROME_H1.includes(t));
const path = (page) => new URL(page.url()).pathname;

(async () => {
  const rows = [];
  for (const persona of ['ceo', 'cfo', 'it']) {
    const { browser, page } = await launch();
    const apiCalls = [];
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (u.pathname.startsWith('/api/') && !/audit|conversations|auth|commands/.test(u.pathname)) apiCalls.push(u.pathname);
    });
    await login(page, persona);
    await waitHome(page);
    const menu = await menuLabels(page);
    log(`\n## ${persona}: menu = ${JSON.stringify(menu)}`);
    for (const [route, cfg] of Object.entries(PAGES)) {
      if (!menu.includes(cfg.label)) continue;
      const row = { persona, route, nav: cfg.label };
      // loading: delay the API response and look for the skeleton
      await page.route('**' + cfg.api, async (r) => { await sleep(1800); await r.continue(); });
      await navClick(page, cfg.label);
      await sleep(500);
      row.loading = (await page.getByRole('progressbar', { name: cfg.loading }).count()) > 0;
      row.title = await page.title();
      await page.waitForFunction(() => !document.querySelector('[role=progressbar][aria-label^="Loading "]'), null, { timeout: 20000 });
      await page.unroute('**' + cfg.api);
      await sleep(400);
      row.h1 = (await h1(page)).join('|');
      row.content = await cfg.content(page);
      // empty
      await page.route('**' + cfg.api, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
      await navClick(page, 'Playground'); await sleep(300); await navClick(page, cfg.label);
      row.empty = await page.getByText(cfg.empty, { exact: true }).first().waitFor({ timeout: 8000 }).then(() => true, () => false);
      await page.unroute('**' + cfg.api);
      // error with retry + correlation id
      await page.route('**' + cfg.api, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify(ERR) }));
      await navClick(page, 'Playground'); await sleep(300); await navClick(page, cfg.label);
      const retry = page.getByRole('button', { name: 'Retry', exact: true });
      await retry.waitFor({ timeout: 8000 }).catch(() => {});
      row.error = { retry: (await retry.count()) > 0, corr: (await page.getByText('COR-TEST0001').count()) > 0, alert: (await page.getByRole('alert').count()) > 0 };
      await page.unroute('**' + cfg.api);
      await retry.click().catch(() => {});
      await sleep(1500);
      row.retryRecovers = (await cfg.content(page)) > 0 && (await page.getByText('COR-TEST0001').count()) === 0;
      // deep-link reload
      await page.reload({ waitUntil: 'domcontentloaded' });
      await navRoot(page).waitFor({ timeout: 60000 });
      await sleep(2500);
      row.reloadUrl = path(page);
      row.reloadOk = row.reloadUrl === route && (await cfg.content(page)) > 0 && (await page.title()).startsWith(cfg.label);
      rows.push(row);
      log(JSON.stringify(row));
    }
    // back/forward across pages
    const seq = Object.values(PAGES).filter((c) => menu.includes(c.label)).map((c) => c.label);
    await navClick(page, 'Playground'); await sleep(300);
    for (const label of seq) { await navClick(page, label); await sleep(500); }
    const last = path(page);
    const bf = { back: [], forward: [] };
    for (let i = 0; i < seq.length; i += 1) { await page.goBack(); await sleep(600); bf.back.push(path(page) + ' | ' + (await page.title())); }
    for (let i = 0; i < seq.length; i += 1) { await page.goForward(); await sleep(600); bf.forward.push(path(page)); }
    log(`back/forward ${persona}: pushed ${JSON.stringify(seq)} last=${last} back=${JSON.stringify(bf.back)} forward=${JSON.stringify(bf.forward)}`);
    // unknown route
    await page.goto(BASE + '/definitely-not-a-page', { waitUntil: 'domcontentloaded' });
    await page.getByText('Page not found').first().waitFor({ timeout: 60000 });
    const nf = { title: await page.title(), h1: await h1(page), homeLink: await page.getByRole('link', { name: /Back to the Playground/ }).count() };
    await page.getByRole('link', { name: /Back to the Playground/ }).click(); await sleep(800);
    nf.afterClick = path(page);
    log(`unknown route ${persona}: ${JSON.stringify(nf)}`);
    // /history redirect
    await page.goto(BASE + '/history', { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Message Spire').first().waitFor({ timeout: 60000 });
    log(`/history ${persona} -> ${path(page)} | title ${await page.title()}`);
    // unknown conversation id
    await page.goto(BASE + '/session/ses_does_not_exist', { waitUntil: 'domcontentloaded' });
    await page.getByText('Conversation not found').first().waitFor({ timeout: 60000 });
    log(`/session/ses_does_not_exist ${persona}: title ${await page.title()} | h1 ${JSON.stringify(await h1(page))} | home link ${await page.getByRole('link', { name: /Back to the Playground/ }).count()} | url stays ${path(page)}`);

    // DP-12: direct URL to routes outside the role, network captured
    for (const route of ['/fleet', '/capex']) {
      const cfg = PAGES[route];
      if (menu.includes(cfg.label)) continue;
      apiCalls.length = 0;
      await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
      await page.getByText('Not available for your role').first().waitFor({ timeout: 60000 });
      await sleep(2000);
      const body = await page.locator('body').innerText();
      log(`DP-12 ${persona} -> ${route}: h1 ${JSON.stringify(await h1(page))} | title "${await page.title()}" | home link ${await page.getByRole('link', { name: /Back to the Playground/ }).count()} | content leaked (sv-/CAPEX-): ${/sv-[a-z]{3}-\d\d|CAPEX-\d{4}/.test(body)} | request to ${cfg.api} sent: ${apiCalls.includes(cfg.api)} (page-data calls seen: ${JSON.stringify([...new Set(apiCalls)])})`);
    }
    await browser.close();
  }
  fs.writeFileSync(__dirname + '/uiB-pg01.out.json', JSON.stringify(rows, null, 2));
  fs.writeFileSync(__dirname + '/uiB-pg01.out.txt', out.join('\n'));
})().catch((e) => { console.error(e); process.exit(1); });
