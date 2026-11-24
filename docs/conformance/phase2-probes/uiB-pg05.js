// PG-05 dead-control scan for UI-B pages. For every control inside the page body (data-testid="page-frame"):
// click it from a clean page state and record the observable effect (URL change, text change, network request, focus/typing).
// Also X-02: Tab through the page and measure the focus ring of every focusable control.
const fs = require('fs');
const { launch, login, waitHome, sleep } = require('./uiB-lib');
const { navClick: libNav, menuLabels, navRoot } = require('./uiB-lib');

const PAGES = [
  ['/workspaces', 'Workspaces', ['ceo', 'cfo', 'it']],
  ['/decisions', 'Decisions', ['it']],
  ['/agent-studio', 'Agent Studio', ['it']],
  ['/fleet', 'Fleet Management', ['it']],
  ['/capex', 'CapEx Approvals', ['cfo']],
];
const out = [];
const log = (s) => { console.log(s); out.push(s); };
const nav = libNav;
const CONTROLS = '[data-testid="page-frame"] :is(button, a, input, textarea, [role=button], [role=link], [tabindex="0"])';

const describe = (el) => {
  const name = el.getAttribute('aria-label') || el.innerText.trim().replace(/\s+/g, ' ') || el.tagName;
  return { name: name.slice(0, 60), tag: el.tagName.toLowerCase() + (el.getAttribute('role') ? `[${el.getAttribute('role')}]` : ''), disabled: el.getAttribute('aria-disabled') === 'true' || el.disabled === true, title: el.parentElement && el.parentElement.getAttribute('title') };
};

(async () => {
  for (const [route, label, personas] of PAGES) {
    for (const persona of personas) {
      const { browser, page } = await launch();
      const requests = [];
      page.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/') && !/audit/.test(u.pathname)) requests.push(`${r.method()} ${u.pathname}`); });
      await login(page, persona);
      await waitHome(page);
      const open = async () => {
        // An approval card opens its review dialog by itself, which makes the rest of the page inert: leave via a full load then.
        const inert = await page.evaluate(() => !!document.querySelector('[inert]'));
        if (inert) { await page.goto(require('./uiB-lib').BASE + route, { waitUntil: 'domcontentloaded' }); await navRoot(page).waitFor({ timeout: 60000 }); }
        else { await nav(page, 'Playground'); await sleep(250); await nav(page, label); }
        await page.locator('[data-testid="page-frame"] h1').first().waitFor(); await sleep(1200);
      };
      await open();
      const scope = page.locator('[data-testid="page-frame"]');
      const total = await page.locator(CONTROLS).count();
      log(`\n### ${label} (${route}) as ${persona}: ${total} interactive elements`);
      for (let i = 0; i < total; i += 1) {
        await open();
        const el = page.locator(CONTROLS).nth(i);
        const info = await el.evaluate(describe);
        if (info.tag.startsWith('input') || info.tag.startsWith('textarea')) {
          await el.click();
          await el.type('x');
          const ok = await el.evaluate((n) => document.activeElement === n && n.value.endsWith('x'));
          log(`| ${info.tag} "${info.name}" | focus + typing | ${ok ? 'OK: takes focus and accepts text' : 'NO EFFECT'} |`);
          continue;
        }
        if (info.disabled) { log(`| ${info.tag} "${info.name}" | disabled | OK: disabled with tooltip "${info.title}" |`); continue; }
        const beforeUrl = page.url();
        const beforeText = await scope.innerText();
        requests.length = 0;
        await el.click({ timeout: 8000 }).catch((e) => log(`  (click failed: ${String(e).split('\n')[0]})`));
        await sleep(1500);
        const afterUrl = page.url();
        const afterText = await page.locator('[data-testid="page-frame"]').first().innerText().catch(() => '<page left>');
        const effects = [];
        if (afterUrl !== beforeUrl) effects.push(`URL -> ${new URL(afterUrl).pathname.replace(/ses_[a-z0-9_]+/i, 'ses_<id>')}`);
        if (afterText !== beforeText && afterUrl === beforeUrl) {
          const added = afterText.split('\n').filter((l) => !beforeText.split('\n').includes(l)).slice(0, 2).join(' / ');
          effects.push(`page text changed${added ? ` (new: "${added.slice(0, 70)}")` : ''}`);
        }
        const api = [...new Set(requests)].filter((r) => !/GET \/api\/(conversations|commands)/.test(r));
        if (api.length) effects.push(`requests: ${api.join(', ')}`);
        log(`| ${info.tag} "${info.name}" | click | ${effects.length ? 'OK: ' + effects.join('; ') : 'NO OBSERVABLE EFFECT'} |`);
      }
      // keyboard: Tab order and focus ring on this page's controls
      await open();
      await page.locator('[data-testid="page-frame"] h1').first().click({ position: { x: 2, y: 2 } }).catch(() => {});
      const rings = [];
      for (let t = 0; t < 70; t += 1) {
        await page.keyboard.press('Tab');
        const r = await page.evaluate(() => {
          const a = document.activeElement;
          const inPage = !!a && !!a.closest('[data-testid="page-frame"]');
          if (!inPage) return null;
          const cs = getComputedStyle(a);
          return { name: (a.getAttribute('aria-label') || a.innerText || a.tagName).trim().slice(0, 30), outline: cs.outlineStyle + ' ' + cs.outlineWidth + ' ' + cs.outlineColor };
        });
        if (r) rings.push(r);
      }
      const seen = new Map(rings.map((r) => [r.name + r.outline, r]));
      const withRing = [...seen.values()].filter((r) => /solid 2px/.test(r.outline)).length;
      log(`keyboard: ${seen.size} distinct focus stops inside the page body, ${withRing} show a 2px solid focus ring; first stops: ${[...seen.values()].slice(0, 6).map((r) => r.name).join(' > ')}`);
      await browser.close();
    }
  }
  fs.writeFileSync(__dirname + '/uiB-pg05.out.md', out.join('\n'));
})().catch((e) => { console.error(e); process.exit(1); });
