const { launch, BASE, SHOTS } = require('./lib');
(async () => {
  const { browser, page, logs } = await launch(1440, 900);
  const reqs = [];
  page.on('request', r => { if (r.method()!=='GET' || !r.url().includes('localhost:8082')) reqs.push(`${r.method()} ${r.url().slice(0,100)}`); });
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: /Switch to Omar Haddad/i }).click().catch(async()=>{ await page.getByRole('button', { name: /Switch demo id/i }).click(); await page.getByRole('button', { name: /Switch to Omar Haddad/i }).click(); });
  await page.waitForTimeout(800);
  console.log('CFO NAV/TEXT:', (await page.evaluate(() => document.body.innerText)).slice(0, 700).replace(/\n+/g,' | '));
  await page.screenshot({ path: SHOTS + '/_p3-cfo-empty.png' });
  // submit SC-01
  const prompt = 'Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies';
  const ta = page.locator('textarea').first();
  await ta.fill(prompt);
  const t0 = Date.now();
  await ta.press('Enter');
  const snaps = []; let last = '';
  let shot = false;
  for (let i = 0; i < 100; i++) {
    const s = await page.evaluate(() => {
      const t = document.body.innerText;
      const i = t.indexOf('Control & audit');
      return { right: t.slice(i, i + 700).replace(/\n+/g,' | '), skeletons: document.querySelectorAll('[aria-busy=true],[data-skeleton],[class*=skeleton]').length };
    });
    const key = s.right;
    if (key !== last) { snaps.push(`+${Date.now()-t0}ms  ${key.slice(0,360)}`); last = key; }
    if (!shot && Date.now()-t0 > 700) { await page.screenshot({ path: SHOTS + '/_p3-midload.png' }); shot = true; }
    await page.waitForTimeout(100);
  }
  console.log('RIGHT PANE TIMELINE (unique states):'); snaps.slice(0,14).forEach(s => console.log(' ', s));
  await page.waitForTimeout(500);
  console.log('SKELETON-ish DOM nodes during load:', await page.evaluate(() => 'n/a (checked via screenshot)'));
  await page.screenshot({ path: SHOTS + '/_p3-sc01-done.png' });
  const after = await page.evaluate(() => {
    const t = document.body.innerText;
    const tbl = document.querySelector('[role=table],table,[role=grid]');
    const headers = [...document.querySelectorAll('[role=columnheader]')].map(h => ({ t: h.innerText.trim(), sort: h.getAttribute('aria-sort') }));
    const rows = document.querySelectorAll('[role=row]').length;
    return { hasTable: !!tbl, headers, rows, center: t.slice(t.indexOf('Omar')+0, t.indexOf('Control & audit')).slice(0,1800).replace(/\n+/g,' | ') };
  });
  console.log('AFTER:', JSON.stringify(after, null, 1));
  console.log('NETWORK non-GET / non-local:', reqs);
  console.log('LOGS:', logs.filter(l=>!l.includes('DevTools')).slice(0,10));
  await browser.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
