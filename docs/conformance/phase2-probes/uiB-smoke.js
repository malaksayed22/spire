const { launch, login, waitHome, BASE, SHOTS, deepLink, sleep } = require('./uiB-lib');
(async () => {
  const { browser, page, logs } = await launch();
  await login(page, 'it');
  await waitHome(page);
  for (const r of ['/workspaces', '/decisions', '/agent-studio', '/fleet', '/capex']) {
    await deepLink(page, r);
    await sleep(2500);
    console.log(r, '| title:', await page.title(), '| h1:', await page.locator('h1').allTextContents());
    await page.screenshot({ path: SHOTS + '/_smoke' + r.replace('/', '-') + '.png' });
  }
  console.log(logs.filter((l) => !l.includes('DevTools')).slice(0, 15).join('\n'));
  await browser.close();
})();
