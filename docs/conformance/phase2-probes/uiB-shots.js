// Screenshots at 1440x900 and 375x812 for every UI-B page, plus horizontal-overflow and tap-target measurements.
const { launch, login, waitHome, BASE, SHOTS, sleep } = require('./uiB-lib');

const SETS = [
  ['it', [['/workspaces', 'workspaces'], ['/decisions', 'decisions'], ['/agent-studio', 'agent-studio'], ['/fleet', 'fleet'], ['/not-a-page', 'not-found'], ['/session/ses_nope', 'session-not-found'], ['/capex', 'forbidden-capex']]],
  ['cfo', [['/capex', 'capex'], ['/fleet', 'forbidden-fleet']]],
];
const SIZES = { desktop: [1440, 900], mobile: [375, 812] };

(async () => {
  for (const [persona, routes] of SETS) {
    const { browser, page } = await launch();
    await login(page, persona);
    await waitHome(page);
    for (const [route, slug] of routes) {
      for (const [name, [w, h]] of Object.entries(SIZES)) {
        await page.setViewportSize({ width: w, height: h });
        await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 120000 });
        await page.locator('h1').first().waitFor({ timeout: 60000 });
        await sleep(2500);
        const m = await page.evaluate(() => {
          const root = document.querySelector('[data-testid="page-frame"]') || document.body;
          const small = [...root.querySelectorAll('button, a, [role=button], [role=link], input, textarea')]
            .map((e) => ({ n: (e.getAttribute('aria-label') || e.innerText || e.tagName).trim().slice(0, 28), r: e.getBoundingClientRect() }))
            .filter((x) => x.r.width > 0 && x.r.height > 0 && (x.r.height < 44 || x.r.width < 44) && !/sort|show/i.test(x.n))
            .map((x) => `${x.n} ${Math.round(x.r.width)}x${Math.round(x.r.height)}`);
          return { scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth, small: small.slice(0, 6) };
        });
        const file = `UI-B-${slug}-${name}.png`;
        await page.screenshot({ path: `${SHOTS}/${file}` });
        console.log(`${persona} ${route} ${name}: ${file} | scrollWidth ${m.scrollW} vs clientWidth ${m.clientW} | controls under 44px: ${m.small.length ? m.small.join('; ') : 'none'}`);
      }
    }
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
