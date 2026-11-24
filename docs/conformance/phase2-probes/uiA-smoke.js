// Quick look: login as CFO, screenshot, dump console errors.
const { launch, login, waitHome } = require('./lib');
(async () => {
  const { browser, page, logs } = await launch(1440, 900);
  await login(page, 'cfo');
  await waitHome(page);
  await page.waitForTimeout(800);
  await page.screenshot({ path: '../phase2-shots/UI-A-smoke-1440.png' });
  console.log(logs.slice(0, 20).join('\n'));
  await browser.close();
})();
