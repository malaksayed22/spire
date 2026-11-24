// UI-A probe 4: the running step pulses by default and holds still with prefers-reduced-motion: reduce.
// Run: APP_URL=http://localhost:8821 API_URL=http://localhost:8811 node uiA-motion.js
const path = require('path');
const { chromium } = require(require('path').join(__dirname, '..', '..', '..', 'node_modules', 'playwright'));
const { BASE, login, waitHome, send } = require('./lib');
const EXE = process.env.CHROMIUM_EXE || 'C:/Users/malak_tkw20pj/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';

const sample = async (reduced) => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  await login(page, 'cfo');
  await waitHome(page);
  await page.waitForTimeout(500);
  await send(page, 'Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies');
  const values = [];
  for (let i = 0; i < 14; i++) {
    const v = await page.evaluate(() => {
      const row = Array.from(document.querySelectorAll('[aria-label="Execution steps"] [role=listitem]')).find((e) => /Fetching…|In progress…/.test(e.getAttribute('aria-label') || ''));
      if (!row) return null;
      const marker = row.querySelector('div');
      let el = marker;
      for (const d of row.querySelectorAll('div')) { const o = parseFloat(getComputedStyle(d).opacity); if (o < 1) { el = d; break; } }
      return Math.round(parseFloat(getComputedStyle(el).opacity) * 100) / 100;
    });
    if (v !== null) values.push(v);
    await page.waitForTimeout(150);
  }
  await browser.close();
  return values;
};

(async () => {
  const normal = await sample(false);
  const reduced = await sample(true);
  console.log('running-step opacity samples, default motion :', JSON.stringify(normal), '| distinct =', new Set(normal).size);
  console.log('running-step opacity samples, reduced motion :', JSON.stringify(reduced), '| distinct =', new Set(reduced).size);
})().catch((e) => { console.error('PROBE FAILED', e); process.exit(1); });
