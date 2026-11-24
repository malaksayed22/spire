// UI-A probe 3: plane isolation (__spireCrash), Session Memory tree keyboard, Settings page, focus rings,
// contrast, and the 375px drawers (focus trap, Esc, focus return). Needs the web app built with EXPO_PUBLIC_E2E=1.
// Run: APP_URL=http://localhost:8821 API_URL=http://localhost:8811 node uiA-planes.js
const { launch, login, waitHome } = require('./lib');
const settle = (page, ms = 300) => page.waitForTimeout(ms);

const contrastFns = `
  const parse = (c) => { const m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(',').map((x) => parseFloat(x)); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
  const bgOf = (el) => { let e = el; while (e) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0.5) return c; e = e.parentElement; } return { r: 15, g: 23, b: 42, a: 1 }; };
`;

const textContrast = (page, rootSelector) =>
  page.evaluate(
    ({ rootSelector, contrastFns }) => {
      eval(contrastFns + ';window.__c = { parse, ratio, bgOf };');
      const { parse, ratio, bgOf } = window.__c;
      const root = document.querySelector(rootSelector);
      const rows = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const seen = new Set();
      while (walker.nextNode()) {
        const n = walker.currentNode;
        if (!n.textContent.trim()) continue;
        const el = n.parentElement;
        if (seen.has(el)) continue;
        seen.add(el);
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none') continue;
        const fg = parse(cs.color);
        const bg = bgOf(el);
        if (!fg) continue;
        rows.push({ text: n.textContent.trim().slice(0, 28), ratio: Math.round(ratio(fg, bg) * 100) / 100, size: cs.fontSize });
      }
      rows.sort((a, b) => a.ratio - b.ratio);
      return { n: rows.length, min: rows[0], worst: rows.slice(0, 3) };
    },
    { rootSelector, contrastFns },
  );

const crashCheck = async (plane) => {
  const { browser, page } = await launch(1440, 900);
  await login(page, 'cfo');
  await waitHome(page);
  await settle(page, 600);
  await page.evaluate((p) => window.__spireCrash(p), plane);
  await settle(page, 500);
  const res = await page.evaluate(() => ({
    fallbacks: document.querySelectorAll('[role=alert]').length,
    reloadButtons: Array.from(document.querySelectorAll('[role=button]')).filter((e) => e.getAttribute('aria-label') === 'Reload this panel').length,
    left: !!document.querySelector('[aria-label="Context and discovery plane"]'),
    right: !!document.querySelector('[aria-label="Control and audit plane"]'),
    centre: !!document.querySelector('[aria-label="Message Spire"]'),
    leftTreeItems: document.querySelectorAll('[role=treeitem]').length,
  }));
  // other planes stay usable
  let usable = '';
  if (plane !== 'centre') {
    const box = page.getByLabel('Message Spire').first();
    await box.fill('still typing');
    usable += `composer value="${await box.inputValue()}" `;
  }
  if (plane !== 'left') {
    await page.getByRole('checkbox', { name: 'Legacy Asset Register' }).click().catch(() => {});
    usable += 'right pane checkbox clicked ';
  }
  if (plane !== 'right' && plane !== 'left') {
    await page.getByRole('treeitem').first().click();
    usable += 'tree group toggled ';
  }
  await page.getByRole('banner').getByRole('button', { name: 'Settings', exact: true }).click();
  await settle(page, 400);
  const url = await page.evaluate(() => location.pathname);
  await page.screenshot({ path: `../phase2-shots/UI-A-crash-${plane}-1440.png` });
  console.log(`${plane}: alerts=${res.fallbacks} reload-buttons=${res.reloadButtons} | left=${res.left} right=${res.right} centre-composer=${res.centre} | other planes: ${usable.trim()} | top bar still navigates (${url})`);
  const reload = page.getByRole('button', { name: 'Reload this panel' });
  if (await reload.count()) {
    await reload.click();
    await settle(page, 600);
    const back = await page.evaluate(() => ({
      alerts: document.querySelectorAll('[role=alert]').length,
      left: !!document.querySelector('[aria-label="Context and discovery plane"]'),
      right: !!document.querySelector('[aria-label="Control and audit plane"]'),
    }));
    console.log(`   after "Reload this panel": alerts=${back.alerts} left=${back.left} right=${back.right}`);
  }
  await browser.close();
};

(async () => {
  console.log('== DP-09 plane isolation ==');
  for (const plane of ['right', 'left', 'centre']) await crashCheck(plane);

  const { browser, page, logs } = await launch(1440, 900);
  await login(page, 'cfo');
  await waitHome(page);
  await settle(page, 700);

  console.log('\n== DP-13 Session Memory tree ==');
  console.log('header:', JSON.stringify(await page.getByRole('heading', { name: 'Session Memory' }).innerText()));
  const tree = await page.evaluate(() => {
    const t = document.querySelector('[role=tree]');
    const items = Array.from(t.querySelectorAll('[role=treeitem]'));
    return {
      tree: !!t,
      groups: t.querySelectorAll('[role=group]').length,
      items: items.map((e) => ({ label: e.getAttribute('aria-label'), level: e.getAttribute('aria-level'), expanded: e.getAttribute('aria-expanded'), selected: e.getAttribute('aria-selected'), tab: e.getAttribute('tabindex'), h: Math.round(e.getBoundingClientRect().height) })),
    };
  });
  console.log('role=tree:', tree.tree, '| role=group containers:', tree.groups);
  tree.items.forEach((i) => console.log('  ', JSON.stringify(i)));
  console.log('exactly one tabbable row (roving tabindex):', tree.items.filter((i) => i.tab === '0').length === 1);
  const search = page.getByLabel('Search sessions');
  const sb = await search.boundingBox();
  console.log('search input height:', Math.round(sb.height), '(wrapper 44)');
  const ell = await page.getByRole('treeitem', { name: /Q3 Odoo/ }).evaluate((e) => { const t = Array.from(e.querySelectorAll('div')).find((d) => getComputedStyle(d).textOverflow === 'ellipsis'); return t ? getComputedStyle(t).textOverflow + '/' + getComputedStyle(t).whiteSpace : 'none'; });
  console.log('truncated label style:', ell);
  const fl = async () => page.evaluate(() => { const a = document.activeElement; return `${a.getAttribute('role')}:${a.getAttribute('aria-label')}`; });
  await search.focus();
  const seq = [];
  const press = async (k) => { await page.keyboard.press(k); await settle(page, 120); seq.push(`${k} -> ${await fl()}`); };
  await press('ArrowDown');
  await press('ArrowDown');
  await press('ArrowUp');
  await press('End');
  await press('Home');
  await press('ArrowLeft');
  const expandedAfterLeft = await page.getByRole('treeitem').first().getAttribute('aria-expanded');
  await press('ArrowRight');
  const expandedAfterRight = await page.getByRole('treeitem').first().getAttribute('aria-expanded');
  await press('ArrowRight');
  await press('ArrowLeft');
  seq.forEach((s) => console.log('  ', s));
  console.log('Left collapses group (aria-expanded):', expandedAfterLeft, '| Right expands:', expandedAfterRight, '| prefs:', await page.evaluate(() => localStorage.getItem('spire.prefs')));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await settle(page, 800);
  console.log('Enter on a session -> url', await page.evaluate(() => location.pathname));
  await search.fill('capex');
  await settle(page, 900);
  console.log('search "capex" ->', JSON.stringify(await page.getByRole('treeitem').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))));
  await search.fill('');
  await page.screenshot({ path: '../phase2-shots/UI-A-tree-1440.png' });

  console.log('\n== DP-11 / DP-15 persona + mode visible without scrolling ==');
  const vis = await page.evaluate(() => {
    const inView = (el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; };
    const q = (sel) => Array.from(document.querySelectorAll(sel));
    const persona = q('[role=button]').find((e) => /Switch demo identity/.test(e.getAttribute('aria-label') || ''));
    const mode = q('[role=switch]').find((e) => e.getAttribute('aria-label') === 'Executing mode');
    const memory = q('h1,h2,h3,[role=heading]').find((e) => e.textContent.trim() === 'Session Memory');
    const dot = persona && persona.innerHTML.length;
    return { persona: persona && inView(persona), mode: mode && inView(mode), memory: memory && inView(memory), modeText: mode?.innerText, navLabels: q('[aria-label="Main navigation"] [role=link]').map((e) => e.getAttribute('aria-label')), history: q('[role=link]').some((e) => /History/.test(e.getAttribute('aria-label') || '')) };
  });
  console.log(JSON.stringify(vis));
  const personaBox = await page.getByRole('button', { name: /Switch demo identity/ }).first().boundingBox();
  console.log('persona card height:', Math.round(personaBox.height), '| active nav item aria-current:', await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Playground' }).getAttribute('aria-current'));

  console.log('\n== Settings page ==');
  await page.getByRole('banner').getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('heading', { name: 'Environment' }).waitFor();
  await settle(page, 600);
  const body = await page.locator('body').innerText();
  console.log('sections:', ['Environment', 'Default mode', 'Keyboard shortcuts', 'Account'].map((s) => `${s}=${body.includes(s)}`).join(' '));
  console.log('honest adapter label:', body.includes('Simulated agent (mock adapter)'), '| version shown:', /1\.0\.0/.test(body));
  console.log('shortcut rows:', JSON.stringify(await page.getByRole('list', { name: 'Keyboard shortcuts' }).getByRole('listitem').evaluateAll((els) => els.map((e) => e.innerText.replace(/\n/g, ' ')))));
  const radios = page.getByRole('radio');
  console.log('mode radios:', JSON.stringify(await radios.evaluateAll((els) => els.map((e) => `${e.getAttribute('aria-label')}=${e.getAttribute('aria-checked')}`))));
  await page.getByRole('radio', { name: 'Read-only' }).click();
  await settle(page, 600);
  console.log('after choosing Read-only:', JSON.stringify(await radios.evaluateAll((els) => els.map((e) => `${e.getAttribute('aria-label')}=${e.getAttribute('aria-checked')}`))), '| left rail badge:', await page.getByRole('switch', { name: 'Executing mode' }).innerText());
  await page.getByRole('radio', { name: 'Executing' }).click();
  await settle(page, 500);
  console.log('account fields:', ['Omar Haddad', 'Chief Financial Officer', 'Finance'].map((t) => `${t}=${body.includes(t)}`).join(' '), '| Sign out buttons:', await page.getByRole('button', { name: 'Sign out' }).count());
  await page.screenshot({ path: '../phase2-shots/UI-A-settings-1440.png', fullPage: false });

  console.log('\n== X-02 focus rings (Tab through the top bar) ==');
  await page.getByRole('banner').getByRole('button', { name: 'Home', exact: true }).click();
  await settle(page, 500);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press('Tab');
  for (let i = 0; i < 8; i++) {
    const r = await page.evaluate((fns) => {
      eval(fns + ';window.__c = { parse, ratio, bgOf };');
      const { parse, ratio, bgOf } = window.__c;
      const a = document.activeElement;
      const cs = getComputedStyle(a);
      const ring = parse(cs.outlineColor);
      const surround = bgOf(a.parentElement);
      return { name: a.getAttribute('aria-label') || a.tagName, outline: `${cs.outlineWidth} ${cs.outlineStyle} ${cs.outlineColor}`, ringVsSurround: ring ? Math.round(ratio(ring, surround) * 100) / 100 : null };
    }, contrastFns);
    console.log('  ', JSON.stringify(r));
    await page.keyboard.press('Tab');
  }
  await search.focus();
  const sIn = await page.evaluate((fns) => { const w = document.activeElement.parentElement; const cs = getComputedStyle(w); return `search wrapper outline: ${cs.outlineWidth} ${cs.outlineStyle} ${cs.outlineColor}`; }, contrastFns);
  console.log('  ', sIn);

  console.log('\n== X-03 contrast (text >= 4.5:1) ==');
  for (const [name, sel] of [['top bar', '[role=banner]'], ['left plane', '[aria-label="Context and discovery plane"]'], ['right pane', '[aria-label="Control and audit plane"]']]) {
    const c = await textContrast(page, sel);
    console.log(`${name}: ${c.n} text elements, minimum ratio ${c.min.ratio} ("${c.min.text}", ${c.min.size}); lowest three: ${JSON.stringify(c.worst.map((w) => w.ratio))}`);
  }
  const icons = await page.evaluate((fns) => {
    eval(fns + ';window.__c = { parse, ratio, bgOf };');
    const { parse, ratio, bgOf } = window.__c;
    const out = [];
    document.querySelectorAll('[role=banner] [role=button], [aria-label="Control and audit plane"] [role=button], [aria-label="Control and audit plane"] [role=switch]').forEach((b) => {
      const g = b.querySelector('[style*="font-family"], div, span') || b;
      const fg = parse(getComputedStyle(g).color);
      if (fg) out.push(Math.round(ratio(fg, bgOf(b)) * 100) / 100);
    });
    return out.sort((a, b) => a - b).slice(0, 3);
  }, contrastFns);
  console.log('lowest icon-button glyph ratios (>= 3 needed):', JSON.stringify(icons));

  console.log('\nconsole errors (1440 session):', logs.filter((l) => /\[error\]|pageerror/i.test(l)).slice(0, 5));
  await browser.close();

  console.log('\n== X-01 / drawers at 375x812 ==');
  const m = await launch(375, 812);
  const p = m.page;
  await login(p, 'cfo');
  await waitHome(p);
  await settle(p, 800);
  const bar = p.getByRole('banner');
  const overflow = await p.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
  const barBtns = await bar.getByRole('button').evaluateAll((els) => els.map((e) => `${e.getAttribute('aria-label')}:${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
  console.log('overflow:', JSON.stringify(overflow), '| bar buttons:', JSON.stringify(barBtns));
  console.log('title visible:', await bar.getByText('Veridian Dynamics Spire').isVisible());
  await p.screenshot({ path: '../phase2-shots/UI-A-topbar-375.png' });
  const menuBtn = bar.getByRole('button', { name: 'Toggle left rail', exact: true });
  await menuBtn.focus();
  await p.keyboard.press('Enter');
  await settle(p, 500);
  const inDialog = () => p.evaluate(() => { const d = document.querySelector('[role=dialog]'); return { dialog: d ? d.getAttribute('aria-label') : null, focusInside: !!(d && d.contains(document.activeElement)), focus: document.activeElement?.getAttribute('aria-label') }; });
  console.log('left drawer opened:', JSON.stringify(await inDialog()));
  await p.screenshot({ path: '../phase2-shots/UI-A-left-drawer-375.png' });
  let escaped = 0;
  for (let i = 0; i < 40; i++) {
    await p.keyboard.press('Tab');
    if (!(await inDialog()).focusInside) escaped++;
  }
  console.log('Tab x40 inside drawer: times focus left the drawer =', escaped);
  await p.keyboard.press('Escape');
  await settle(p, 500);
  console.log('Esc: dialogs =', await p.locator('[role=dialog]').count(), '| focus returned to:', await p.evaluate(() => document.activeElement?.getAttribute('aria-label')));
  const panelBtn = bar.getByRole('button', { name: 'Toggle Run settings pane', exact: true });
  await panelBtn.focus();
  await p.keyboard.press('Enter');
  await settle(p, 600);
  console.log('right drawer opened:', JSON.stringify(await inDialog()));
  await p.screenshot({ path: '../phase2-shots/UI-A-run-settings-drawer-375.png' });
  await p.keyboard.press('Escape');
  await settle(p, 500);
  console.log('Esc: dialogs =', await p.locator('[role=dialog]').count(), '| focus returned to:', await p.evaluate(() => document.activeElement?.getAttribute('aria-label')));
  const acc = bar.getByRole('button', { name: /^Account menu/ });
  await acc.click();
  await settle(p, 300);
  await p.screenshot({ path: '../phase2-shots/UI-A-account-menu-375.png' });
  await m.browser.close();
})().catch((e) => {
  console.error('PROBE FAILED', e);
  process.exit(1);
});
