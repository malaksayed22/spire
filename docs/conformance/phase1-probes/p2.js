const { launch, BASE, SHOTS } = require('./lib');
(async () => {
  const { browser, page, logs } = await launch(1440, 900);
  const reqs = [];
  page.on('request', r => { if (!r.url().includes('localhost:8082') || r.method()!=='GET') reqs.push(`${r.method()} ${r.url().slice(0,100)}`); });
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForTimeout(1500);
  // persona switcher
  await page.getByRole('button', { name: /Switch demo id/i }).click();
  await page.waitForTimeout(500);
  console.log('SWITCHER MENU:', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[role=menuitem],[role=option],[role=radio],[role=button]')].map(e => (e.getAttribute('aria-label')||e.innerText||'').trim().replace(/\n/g,' ').slice(0,70)).filter(Boolean).slice(0,30))));
  await page.screenshot({ path: SHOTS + '/_p2-switcher.png' });
  await browser.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
