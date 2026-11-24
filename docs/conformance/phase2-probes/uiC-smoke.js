const { launch, login, waitHome, send } = require('./uiC-env');
const path = require('path');
const SHOTS = path.resolve(__dirname, '../phase2-shots');
(async () => {
  const { browser, page, logs } = await launch(1440, 900);
  await login(page, 'cfo');
  await waitHome(page);
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(SHOTS, 'UI-C-empty-1440.png') });
  await send(page, 'Show our MacBook Pro inventory');
  await page.getByRole('button', { name: 'Generate PO' }).waitFor({ timeout: 30000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SHOTS, 'UI-C-macbook-1440.png') });
  console.log(logs.filter((l) => !/\[(log|info|debug)\]/.test(l)).slice(0, 15).join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
