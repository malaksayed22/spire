// UI-A probe 1: plane widths, top bar (names, tooltips, effects), shortcuts, account menu keyboard, right-pane state + persistence.
// Run: APP_URL=http://localhost:8821 API_URL=http://localhost:8811 node uiA-shell.js
const { launch, login, waitHome } = require('./lib');

const planeRects = (page) =>
  page.evaluate(() => {
    const dock = (label) => {
      const el = document.querySelector(`[aria-label="${label}"]`);
      return el ? el.parentElement.parentElement : null;
    };
    const left = dock('Context and discovery plane');
    const right = dock('Control and audit plane');
    const row = (left || right)?.parentElement;
    const centre = row ? Array.from(row.children).find((c) => c !== left && c !== right && getComputedStyle(c).position !== 'absolute') : null;
    const W = window.innerWidth;
    const rect = (e) => (e ? Math.round(e.getBoundingClientRect().width * 10) / 10 : null);
    const pct = (e) => (e ? Math.round((e.getBoundingClientRect().width / W) * 1000) / 10 : null);
    return { W, left: [rect(left), pct(left)], centre: [rect(centre), pct(centre)], right: [rect(right), pct(right)] };
  });

const state = (page) =>
  page.evaluate(() => ({
    left: !!document.querySelector('[aria-label="Context and discovery plane"]'),
    right: !!document.querySelector('[aria-label="Control and audit plane"]'),
    url: location.pathname,
    focus: document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName,
  }));

const settle = (page, ms = 300) => page.waitForTimeout(ms);

(async () => {
  const { browser, page, logs } = await launch(1440, 900);
  await login(page, 'cfo');
  await waitHome(page);
  await settle(page, 500);

  console.log('== DP-08 plane widths (right pane open) ==');
  for (const w of [1280, 1440, 1920]) {
    await page.setViewportSize({ width: w, height: 900 });
    await settle(page);
    const r = await planeRects(page);
    const ok = r.left[1] >= 15 && r.left[1] <= 20 && r.centre[1] >= 50 && r.centre[1] <= 60 && r.right[1] >= 20 && r.right[1] <= 25;
    console.log(`${w}: left ${r.left[0]}px = ${r.left[1]}% | centre ${r.centre[0]}px = ${r.centre[1]}% | right ${r.right[0]}px = ${r.right[1]}% -> ${ok ? 'IN RANGE' : 'OUT OF RANGE'}`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await settle(page);

  console.log('\n== MK-02 top bar ==');
  const bar = page.getByRole('banner');
  console.log('title text:', JSON.stringify((await bar.innerText()).split('\n').filter(Boolean).join(' | ')));
  const titleBox = await bar.getByText('Veridian Dynamics Spire').boundingBox();
  console.log('title centre x =', Math.round(titleBox.x + titleBox.width / 2), 'viewport centre =', 1440 / 2);
  const names = ['Toggle left rail', 'Show execution graph', 'Toggle Run settings pane', 'Open templates and commands', 'Home', 'Settings'];
  for (const n of names) {
    const b = bar.getByRole('button', { name: n, exact: true });
    const box = await b.boundingBox();
    console.log(`  [${n}] title=${JSON.stringify(await b.getAttribute('title'))} keys=${JSON.stringify(await b.getAttribute('aria-keyshortcuts'))} size=${Math.round(box.width)}x${Math.round(box.height)}`);
  }
  const acct = bar.getByRole('button', { name: /^Account menu/ });
  const ab = await acct.boundingBox();
  console.log(`  [Account menu] name=${JSON.stringify(await acct.getAttribute('aria-label'))} title=${JSON.stringify(await acct.getAttribute('title'))} haspopup=${await acct.getAttribute('aria-haspopup')} size=${Math.round(ab.width)}x${Math.round(ab.height)}`);
  console.log('  button count in bar:', await bar.getByRole('button').count(), '(5 + settings + account = 7)');

  console.log('\n== top bar effects ==');
  const menu = bar.getByRole('button', { name: 'Toggle left rail', exact: true });
  const r0 = await planeRects(page);
  await menu.click();
  await settle(page, 250);
  const r1 = await planeRects(page);
  console.log(`menu click: left rail present=${(await state(page)).left}; centre ${r0.centre[0]}px -> ${r1.centre[0]}px (${r0.centre[1]}% -> ${r1.centre[1]}%) aria-expanded=${await menu.getAttribute('aria-expanded')}`);
  await menu.click();
  await settle(page, 250);
  console.log(`menu click again: left rail present=${(await state(page)).left}; aria-expanded=${await menu.getAttribute('aria-expanded')}`);

  const panel = bar.getByRole('button', { name: 'Toggle Run settings pane', exact: true });
  await panel.click();
  await settle(page, 250);
  console.log(`panel click: right present=${(await state(page)).right}; aria-pressed=${await panel.getAttribute('aria-pressed')}`);
  const flow = bar.getByRole('button', { name: 'Show execution graph', exact: true });
  await flow.click();
  await settle(page, 600);
  const gh = await page.getByRole('heading', { name: 'Execution Graph' }).boundingBox();
  console.log(`flow click: right present=${(await state(page)).right}; Execution Graph heading y=${Math.round(gh.y)} (in view: ${gh.y > 0 && gh.y < 900})`);

  await bar.getByRole('button', { name: 'Open templates and commands', exact: true }).click();
  await settle(page, 600);
  const pal = await page.evaluate(() => ({ menuitems: document.querySelectorAll('[role=menuitem], [role=option]').length, focus: document.activeElement?.getAttribute('aria-label') }));
  console.log('tag click: palette entries in DOM =', pal.menuitems, '| focus =', pal.focus);

  await bar.getByRole('button', { name: 'Settings', exact: true }).click();
  await settle(page, 500);
  console.log('gear click ->', (await state(page)).url, '| h1 count:', await page.getByRole('heading', { name: 'Settings', exact: true, level: 1 }).count(), '| document.title:', await page.title());
  await bar.getByRole('button', { name: 'Home', exact: true }).click();
  await settle(page, 500);
  console.log('home click ->', (await state(page)).url);

  console.log('\n== shortcuts (one window keydown listener) ==');
  const before = await state(page);
  await page.keyboard.press('Control+b');
  await settle(page, 200);
  console.log('Ctrl+B: left rail', before.left, '->', (await state(page)).left);
  await page.keyboard.press('Control+b');
  await settle(page, 200);
  const b2 = await state(page);
  await page.keyboard.press('Control+.');
  await settle(page, 200);
  console.log('Ctrl+.: right pane', b2.right, '->', (await state(page)).right);
  await page.keyboard.press('Control+.');
  await settle(page, 200);
  await bar.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('heading', { name: 'Settings', exact: true, level: 1 }).waitFor();
  await settle(page, 300);
  await page.keyboard.press('Control+Shift+H');
  await settle(page, 400);
  console.log('Ctrl+Shift+H from /settings ->', (await state(page)).url);
  await page.keyboard.press('Meta+b');
  await settle(page, 200);
  console.log('Meta+B (Cmd+B): left rail ->', (await state(page)).left);
  await page.keyboard.press('Meta+b');
  await settle(page, 200);
  await bar.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('heading', { name: 'Settings', exact: true, level: 1 }).waitFor();
  await settle(page, 600);
  await page.keyboard.press('Control+k');
  await settle(page, 900);
  console.log('Ctrl+K from /settings -> url', (await state(page)).url, '| palette entries in DOM:', await page.evaluate(() => document.querySelectorAll('[role=menuitem], [role=option]').length), '| focus:', await page.evaluate(() => document.activeElement?.getAttribute('aria-label')));

  console.log('\n== account menu (keyboard) ==');
  await acct.focus();
  await page.keyboard.press('Enter');
  await settle(page);
  const menuInfo = await page.evaluate(() => {
    const m = document.querySelector('[role=menu]');
    return { role: !!m, items: Array.from(m?.querySelectorAll('[role^=menuitem]') || []).map((e) => e.getAttribute('role') + ':' + e.getAttribute('aria-label')), focus: document.activeElement?.getAttribute('aria-label') };
  });
  console.log('Enter opens menu:', JSON.stringify(menuInfo));
  const seq = [];
  for (const k of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'End', 'Home']) {
    await page.keyboard.press(k);
    await settle(page, 80);
    seq.push(`${k}->${await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))}`);
  }
  console.log(seq.join(' | '));
  await page.keyboard.press('Enter');
  await settle(page, 250);
  const sub = await page.evaluate(() => Array.from(document.querySelectorAll('[role=menuitemradio]')).map((e) => e.getAttribute('aria-label') + ' checked=' + e.getAttribute('aria-checked')));
  console.log('Enter on "Switch demo identity" expands:', JSON.stringify(sub));
  await page.keyboard.press('Escape');
  await settle(page, 250);
  console.log('Escape: menus open =', await page.locator('[role=menu]').count(), '| focus returns to', await page.evaluate(() => document.activeElement?.getAttribute('aria-label')));
  await acct.click();
  await settle(page, 250);
  await page.mouse.click(700, 500);
  await settle(page, 250);
  console.log('outside click closes: menus open =', await page.locator('[role=menu]').count());
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await acct.click();
  await page.getByRole('menuitem', { name: 'Switch demo identity' }).click();
  await page.getByRole('menuitemradio', { name: /Lina Park/ }).click();
  await settle(page, 1800);
  console.log('switch to Lina Park -> signed in as Lina:', await page.evaluate(() => document.body.innerText.includes('Lina Park')), '| url', (await state(page)).url, '| nav:', JSON.stringify(await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link').allInnerTexts()));
  await page.screenshot({ path: '../phase2-shots/UI-A-account-switched-1440.png' });

  console.log('\n== DP-10 right pane persistence ==');
  const close = page.getByRole('button', { name: 'Close Run settings pane' });
  console.log('close button title:', await close.getAttribute('title'), '| keys:', await close.getAttribute('aria-keyshortcuts'));
  await close.click();
  await settle(page);
  console.log('after close: right present =', (await state(page)).right, '| prefs =', await page.evaluate(() => localStorage.getItem('spire.prefs')));
  await page.reload();
  await waitHome(page);
  await settle(page, 800);
  console.log('after reload: right present =', (await state(page)).right);
  await page.keyboard.press('Control+.');
  await settle(page);
  console.log('Ctrl+. reopens: right present =', (await state(page)).right, '| prefs =', await page.evaluate(() => localStorage.getItem('spire.prefs')));
  await page.reload();
  await waitHome(page);
  await settle(page, 800);
  console.log('after 2nd reload: right present =', (await state(page)).right);

  console.log('\n== </> raw toggle ==');
  const raw = page.getByRole('switch', { name: 'Raw event view' });
  console.log('switch aria-checked', await raw.getAttribute('aria-checked'), '| title:', await raw.getAttribute('title'));
  await raw.click();
  await settle(page, 250);
  console.log('after click aria-checked', await raw.getAttribute('aria-checked'), '| raw heading =', await page.getByRole('heading', { name: 'Raw stream events' }).count(), '| honest empty text =', await page.getByText(/No run yet/).count());
  await page.screenshot({ path: '../phase2-shots/UI-A-raw-empty-1440.png' });
  await raw.click();

  console.log('\nconsole errors:', logs.filter((l) => /\[error\]|pageerror/i.test(l)).slice(0, 10));
  await browser.close();
})().catch((e) => {
  console.error('PROBE FAILED', e);
  process.exit(1);
});
