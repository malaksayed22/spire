// UI-C: human-in-the-loop dialog. role/labelling, ACTION/TARGET/AMOUNT, focus move + trap, Esc = nothing sent,
// focus return to Review, Review reopens, double click Confirm = one challenge + one execute,
// destructive password gate (disabled + reason, wrong then right), read-only affordance inside the dialog.
const { launch, login, waitHome, send } = require('./uiC-env');
const path = require('path');
const SHOTS = path.resolve(__dirname, '../phase2-shots');

const LEAVE = 'I want to book time off around the long weekend';
const watchGate = (page) => {
  const calls = [];
  page.on('request', (r) => {
    const m = /\/api\/actions\/([^/]+)\/(challenge|execute|decline)$/.exec(r.url());
    if (m && r.method() === 'POST') calls.push(`${m[2]}`);
  });
  return calls;
};

const dialogState = (page) =>
  page.evaluate(() => {
    const d = document.querySelector('[role=alertdialog]');
    if (!d) return null;
    const text = (id) => { const e = id && document.getElementById(id); return e ? e.textContent : null; };
    const r = d.getBoundingClientRect();
    const a = document.activeElement;
    return {
      role: d.getAttribute('role'), modal: d.getAttribute('aria-modal'),
      labelledby: d.getAttribute('aria-labelledby'), label: text(d.getAttribute('aria-labelledby')),
      describedby: d.getAttribute('aria-describedby'), description: (text(d.getAttribute('aria-describedby')) || '').slice(0, 90),
      focusInside: d.contains(a), active: a ? (a.getAttribute('aria-label') || a.tagName) : null,
      rect: { w: Math.round(r.width), h: Math.round(r.height) },
      pageInert: document.getElementById('root') && document.getElementById('root').hasAttribute('inert'),
      body: d.innerText.replace(/\n+/g, ' | ').slice(0, 400),
    };
  });

(async () => {
  // ---------- 1. standard approval (CFO, executing)
  {
    const { browser, page } = await launch(1440, 900);
    await login(page, 'cfo');
    await waitHome(page);
    const gate = watchGate(page);
    await send(page, LEAVE);
    const dialog = page.getByRole('alertdialog');
    await dialog.waitFor({ timeout: 30000 });
    await page.waitForTimeout(400);
    console.log('DIALOG opened by itself:', JSON.stringify(await dialogState(page)));
    console.log('GATE calls before any click:', JSON.stringify(gate));
    await page.screenshot({ path: path.join(SHOTS, 'UI-C-dialog-1440.png') });

    // focus trap: Tab 8 times, Shift+Tab 4 times
    const trail = [];
    for (let i = 0; i < 8; i++) { await page.keyboard.press('Tab'); trail.push(await page.evaluate(() => { const d = document.querySelector('[role=alertdialog]'); const a = document.activeElement; return (d.contains(a) ? '' : 'OUTSIDE:') + (a.getAttribute('aria-label') || a.tagName); })); }
    console.log('TAB x8 stays inside:', JSON.stringify(trail));
    const back = [];
    for (let i = 0; i < 4; i++) { await page.keyboard.press('Shift+Tab'); back.push(await page.evaluate(() => { const d = document.querySelector('[role=alertdialog]'); const a = document.activeElement; return (d.contains(a) ? '' : 'OUTSIDE:') + (a.getAttribute('aria-label') || a.tagName); })); }
    console.log('SHIFT+TAB x4 stays inside:', JSON.stringify(back));
    // focus ring on a focused dialog control
    const ring = await page.evaluate(() => { const a = document.activeElement; const s = getComputedStyle(a); return { outline: s.outlineStyle + ' ' + s.outlineWidth + ' ' + s.outlineColor, label: a.getAttribute('aria-label') }; });
    console.log('FOCUS RING on active dialog control:', JSON.stringify(ring));

    // Esc: nothing sent, card pending, focus to Review
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    console.log('ESC: dialog gone:', (await page.getByRole('alertdialog').count()) === 0, '| GATE calls:', JSON.stringify(gate));
    const review = page.getByRole('button', { name: 'Review' });
    console.log('ESC: Review button present:', await review.count(), '| focus returned to Review:', await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label')), '| page inert cleared:', await page.evaluate(() => !document.getElementById('root').hasAttribute('inert')));
    console.log('ESC: composer disabled (decision pending):', await page.getByLabel('Message Spire').first().evaluate((e) => e.readOnly || e.disabled));
    await page.screenshot({ path: path.join(SHOTS, 'UI-C-approval-card-1440.png') });

    // Review reopens; double click Confirm
    await review.click();
    await dialog.waitFor();
    const confirm = dialog.getByRole('button', { name: 'Submit request', exact: true });
    console.log('REVIEW reopened; Confirm label from block:', await confirm.innerText());
    await confirm.dblclick();
    await page.getByText(/Committed ·/).waitFor({ timeout: 20000 });
    await page.waitForTimeout(500);
    console.log('DOUBLE CLICK Confirm -> gate calls:', JSON.stringify(gate), '(challenge x', gate.filter((c) => c === 'challenge').length, ', execute x', gate.filter((c) => c === 'execute').length, ')');
    console.log('dialog closed after commit:', (await page.getByRole('alertdialog').count()) === 0);
    await browser.close();
  }

  // ---------- 2. destructive (IT): password gate
  {
    const { browser, page } = await launch(1440, 900);
    await login(page, 'it');
    await waitHome(page);
    const gate = watchGate(page);
    await send(page, 'Delete the user account for Jordan');
    await page.getByRole('button', { name: /Jordan Alvarez/ }).click({ timeout: 30000 });
    const dialog = page.getByRole('alertdialog');
    await dialog.waitFor({ timeout: 30000 });
    await page.waitForTimeout(400);
    const st = await dialogState(page);
    console.log('DESTRUCTIVE dialog:', JSON.stringify({ label: st.label, focusInside: st.focusInside, active: st.active, body: st.body }));
    const confirm = dialog.getByRole('button', { name: 'Delete account', exact: true });
    console.log('  Confirm aria-disabled before password:', await confirm.getAttribute('aria-disabled'));
    await confirm.hover();
    await page.waitForTimeout(150);
    console.log('  disabled reason tooltip:', JSON.stringify(await page.locator('[role=tooltip]').evaluateAll((els) => els.filter((e) => getComputedStyle(e.parentElement).opacity === '1').map((e) => e.textContent))));
    await page.screenshot({ path: path.join(SHOTS, 'UI-C-dialog-destructive-1440.png') });
    const pw = dialog.getByLabel('Confirm your password');
    console.log('  password input focus outline:', JSON.stringify(await pw.evaluate((e) => { e.focus(); const s = getComputedStyle(e); return s.outlineStyle + ' ' + s.outlineWidth + ' ' + s.outlineColor; })));
    await pw.fill('not-my-password');
    await confirm.click();
    await page.getByText('That password is not correct. Nothing was changed.').waitFor({ timeout: 15000 });
    console.log('  wrong password: dialog still open:', (await dialog.count()) === 1, '| gate:', JSON.stringify(gate));
    await pw.fill('spire-demo');
    await confirm.click();
    await page.getByText(/Committed ·/).waitFor({ timeout: 20000 });
    console.log('  right password committed; gate:', JSON.stringify(gate));
    await browser.close();
  }

  // ---------- 3. read-only (CEO): affordance inside the dialog
  {
    const { browser, page } = await launch(1440, 900);
    await login(page, 'ceo');
    await waitHome(page);
    const gate = watchGate(page);
    await send(page, LEAVE);
    const dialog = page.getByRole('alertdialog');
    await dialog.waitFor({ timeout: 30000 });
    await dialog.getByRole('button', { name: 'Submit request', exact: true }).click();
    const sw = dialog.getByRole('button', { name: 'Switch to Executing mode' });
    await sw.waitFor({ timeout: 15000 });
    console.log('READ-ONLY: switch affordance inside dialog:', await sw.count(), '| gate:', JSON.stringify(gate), '| dialog text:', (await dialogState(page)).body.slice(0, 260));
    await page.screenshot({ path: path.join(SHOTS, 'UI-C-dialog-readonly-1440.png') });
    await browser.close();
  }

  // ---------- 4. 375 wide
  {
    const { browser, page } = await launch(375, 812);
    await login(page, 'cfo');
    await waitHome(page);
    await send(page, LEAVE);
    await page.getByRole('alertdialog').waitFor({ timeout: 30000 });
    await page.waitForTimeout(400);
    console.log('375 dialog:', JSON.stringify(await dialogState(page)), '| overflow:', await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]));
    const sizes = await page.getByRole('alertdialog').getByRole('button').evaluateAll((b) => b.map((x) => `${x.getAttribute('aria-label')}:${Math.round(x.getBoundingClientRect().width)}x${Math.round(x.getBoundingClientRect().height)}`));
    console.log('375 dialog button sizes:', JSON.stringify(sizes));
    await page.screenshot({ path: path.join(SHOTS, 'UI-C-dialog-375.png') });
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
