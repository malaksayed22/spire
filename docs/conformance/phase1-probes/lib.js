const { chromium } = require('playwright');
const EXE = 'C:/Users/malak_tkw20pj/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
exports.BASE = 'http://localhost:8082';
exports.SHOTS = 'C:/Users/malak_tkw20pj/Downloads/status-board/status-board/docs/conformance';
exports.launch = async (w=1440,h=900) => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', m => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', e => logs.push(`[pageerror] ${e.message}`));
  return { browser, ctx, page, logs };
};
