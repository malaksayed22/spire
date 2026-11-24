// Shared helpers for the phase 2 probes. Run with:
//   PLAYWRIGHT_PATH=<dir containing node_modules/playwright> node pN.js
// Expects: API on http://localhost:8787 (SPIRE_DB=:memory: npm run server) and Expo web on http://localhost:8082.
const path = require('path');
const base = process.env.PLAYWRIGHT_PATH;
const { chromium } = require(base ? path.join(base, 'node_modules', 'playwright') : 'playwright');
const EXE = process.env.CHROMIUM_EXE || 'C:/Users/malak_tkw20pj/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';

exports.BASE = process.env.APP_URL || 'http://localhost:8082';
exports.API = process.env.API_URL || 'http://localhost:8787';
exports.PASSWORD = 'spire-demo';

exports.launch = async (w = 1440, h = 900) => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  return { browser, ctx, page, logs };
};

const NAMES = { ceo: /Maya Chen/, cfo: /Omar Haddad/, it: /Lina Park/ };

exports.login = async (page, personaId, password = exports.PASSWORD) => {
  await page.goto(exports.BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.getByRole('radio', { name: NAMES[personaId] }).click();
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
};

exports.waitHome = async (page) => {
  await page.getByLabel('Message Spire').first().waitFor({ timeout: 60000 });
};

exports.send = async (page, text) => {
  const box = page.getByLabel('Message Spire').first();
  await box.fill(text);
  await box.press('Enter');
};

exports.storageDump = (page) =>
  page.evaluate(() => ({ local: Object.fromEntries(Object.entries(localStorage)), session: Object.fromEntries(Object.entries(sessionStorage)) }));

exports.NDJSON = (events) => events.map((e) => JSON.stringify(e)).join('\n') + '\n';
