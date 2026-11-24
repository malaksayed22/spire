// Login as each persona; CFO MacBook/invoice prompt streams (first rows visible mid-run); reload restores; logout clears.
const { launch, login, waitHome, send, storageDump, BASE, API } = require('./lib');

const PROMPT = 'Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies';

(async () => {
  const { browser, page, logs } = await launch();
  const t0 = Date.now();
  const at = () => `+${Date.now() - t0}ms`;

  for (const persona of ['ceo', 'cfo', 'it']) {
    const ctxPage = await browser.newPage();
    await login(ctxPage, persona);
    await waitHome(ctxPage);
    const nav = await ctxPage.getByRole('menu').first().innerText();
    const mode = await ctxPage.getByRole('switch').first().innerText();
    console.log(`LOGIN ${persona}: url=${ctxPage.url()} title="${await ctxPage.title()}" menu=[${nav.replace(/\n/g, ' | ')}] ${mode}`);
    await ctxPage.close();
  }

  // Streaming: the server sends the table block ~1s before `run.finished` (followup chips only render after it).
  // Sample the DOM and record when each marker first appears.
  await login(page, 'cfo');
  await waitHome(page);
  console.log('LOGGED IN as cfo', at(), 'storage keys:', JSON.stringify(Object.keys((await storageDump(page)).local)));
  await send(page, PROMPT);
  const sentAt = Date.now() - t0;

  const seen = {};
  const mark = (name) => { if (seen[name] === undefined) seen[name] = Date.now() - t0; };
  for (let i = 0; i < 600 && seen.followups === undefined; i++) {
    const info = await page.evaluate(() => {
      const body = document.body.innerText;
      return {
        rows: document.querySelectorAll('[role=row]').length,
        skeletonVisible: /Fetching…|In progress…/.test(body),
        chart: body.includes('Exposure by vendor'),
        followups: body.includes('just show me the ones in the Dubai office'),
        stepsDone: body.split('Done').length - 1,
      };
    });
    if (info.skeletonVisible) mark('stepRunning');
    if (info.rows > 1) mark('tableRows');
    if (info.chart) mark('chart');
    if (info.stepsDone >= 4) mark('stepsDone>=4');
    if (info.followups) mark('followups');
    await page.waitForTimeout(25);
  }
  console.log('TIMELINE (ms since page start; prompt sent at ' + sentAt + 'ms):', JSON.stringify(seen));
  console.log(`TABLE ROWS VISIBLE ${seen.followups - seen.tableRows}ms BEFORE run.finished rendered (followups chips); chart arrives after table: ${seen.chart > seen.tableRows}`);

  await page.waitForTimeout(1500); // let the debounced PUT land
  const sessionUrl = page.url();
  const rowsBefore = await page.locator('[role=row]').count();
  console.log('SESSION URL', sessionUrl, 'title:', await page.title(), 'rows:', rowsBefore);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[role=row]').first().waitFor({ timeout: 30000 });
  const rowsAfter = await page.locator('[role=row]').count();
  console.log(`RELOAD: url=${page.url()} still logged in=${!page.url().includes('/login')} rows after reload=${rowsAfter}`);
  const sideText = await page.locator('body').innerText();
  console.log('RELOAD sidebar lists session:', /Cross-reference our physical MacBook/.test(sideText));

  // Fresh load of the Playground still shows the session in the sidebar.
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await waitHome(page);
  console.log('HOME after reload lists session:', await page.getByRole('button', { name: /Cross-reference our physical/ }).count() > 0);

  // Logout clears everything.
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('**/login', { timeout: 15000 });
  const dump = await storageDump(page);
  console.log('LOGOUT: url=', page.url(), 'localStorage=', JSON.stringify(dump.local), 'sessionStorage=', JSON.stringify(dump.session));
  const bodyText = await page.locator('body').innerText();
  console.log('LOGOUT: login page visible=', /Sign in/.test(bodyText), 'old conversation text gone=', !/Cross-reference our physical/.test(bodyText));
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForURL('**/login', { timeout: 15000 });
  console.log('GUARD: / -> ', page.url());
  console.log('LOGS', logs.filter((l) => !/DevTools|Download the React|\[log\]/.test(l)).slice(0, 8));
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
