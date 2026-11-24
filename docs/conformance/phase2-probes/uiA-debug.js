const { launch, login, waitHome, send } = require('./lib');
(async () => {
  const { browser, page } = await launch(1440, 900);
  await login(page, 'cfo');
  await waitHome(page);
  await send(page, 'Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies');
  await page.waitForTimeout(6000);
  await send(page, 'Show CapEx requests awaiting approval');
  await page.waitForTimeout(5000);
  const info = async (tag) => console.log(tag, await page.evaluate(() => ({
    pane: !!document.querySelector('[aria-label="Control and audit plane"]'),
    focus: document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName,
    dialogs: document.querySelectorAll('[role=dialog]').length,
    url: location.pathname,
  })));
  await info('before:');
  await page.keyboard.press('Control+.');
  await page.waitForTimeout(500);
  await info('after 1st Ctrl+.:');
  await page.keyboard.press('Control+.');
  await page.waitForTimeout(1000);
  await info('after 2nd Ctrl+.:');
  await browser.close();
})();
