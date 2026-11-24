// UI-C: command bar geometry (full width, pinned with 105 messages), placeholder, multi-line growth,
// mic states, send tooltip, drop zone + attachment chip + request body, palette (listbox + invoke), chips.
const { launch, login, waitHome, send, NDJSON } = require('./uiC-env');
const path = require('path');
const SHOTS = path.resolve(__dirname, '../phase2-shots');
const R = (n) => Math.round(n * 10) / 10;

const geometry = (page) =>
  page.evaluate(() => {
    const ta = document.querySelector('textarea[aria-label="Message Spire"]');
    const plus = document.querySelector('[aria-label="Browse commands"]');
    let row = ta;
    while (row && !(row.contains(plus) && row !== ta)) row = row.parentElement;
    const rr = row.getBoundingClientRect();
    // centre pane: the widest ancestor that is still narrower than 80% of the viewport
    let pane = null;
    for (let el = row; el; el = el.parentElement) {
      const r = el.getBoundingClientRect();
      if (r.width < innerWidth * 0.8 && (!pane || r.width > pane.getBoundingClientRect().width)) pane = el;
    }
    const pr = pane.getBoundingClientRect();
    const cs = getComputedStyle(pane);
    const t = ta.getBoundingClientRect();
    return {
      vw: innerWidth, vh: innerHeight,
      bar: { left: rr.left, right: rr.right, width: rr.width, bottom: rr.bottom },
      pane: { left: pr.left, right: pr.right, width: pr.width, bottom: pr.bottom },
      field: { left: t.left, right: t.right, width: t.width, height: t.height },
      scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
    };
  });

(async () => {
  const { browser, ctx, page, logs } = await launch(1440, 900);
  const runBodies = [];
  page.on('request', (r) => { if (r.url().endsWith('/api/agent/run')) runBodies.push(JSON.parse(r.postData())); });

  await login(page, 'cfo');
  await waitHome(page);
  await page.waitForTimeout(600);

  // ---- empty state
  const ta = page.getByLabel('Message Spire').first();
  console.log('EMPTY placeholder:', JSON.stringify(await ta.getAttribute('placeholder')));
  const seedChips = await page.getByRole('group', { name: 'Suggested prompts' }).getByRole('button').allInnerTexts();
  console.log('EMPTY chips (persona seeds):', JSON.stringify(seedChips));
  await page.screenshot({ path: path.join(SHOTS, 'UI-C-empty-1440.png') });

  // ---- macbook answer: follow-up chips
  await send(page, 'Show our MacBook Pro inventory');
  await page.getByRole('button', { name: 'Generate PO' }).waitFor({ timeout: 30000 });
  await page.waitForTimeout(800);
  const chips = await page.getByRole('group', { name: 'Suggested prompts' }).getByRole('button').allInnerTexts();
  console.log('MACBOOK follow-up chips:', JSON.stringify(chips));
  console.log('DOCKED placeholder:', JSON.stringify(await ta.getAttribute('placeholder')));
  let g = await geometry(page);
  console.log('GEOMETRY 1440 (after macbook):', JSON.stringify(g));
  console.log(`  bar width ${R(g.bar.width)} vs pane width ${R(g.pane.width)} -> pane padding each side: left ${R(g.bar.left - g.pane.left)} right ${R(g.pane.right - g.bar.right)}`);
  console.log(`  bar bottom ${R(g.bar.bottom)} vs viewport ${g.vh} (safe-area/padding ${R(g.vh - g.bar.bottom)})`);

  // ---- chip click sends
  let before = runBodies.length;
  await page.getByRole('button', { name: 'Check Stock', exact: true }).click();
  await page.waitForTimeout(500);
  console.log('CHIP click sent prompt:', JSON.stringify(runBodies[before] && runBodies[before].prompt));
  await page.waitForFunction(() => !document.querySelector('[aria-live="polite"] [style*="color: rgb(227, 176, 75)"]') || true);

  // ---- multi-line growth
  await ta.click();
  const h0 = (await geometry(page)).field.height;
  for (let i = 0; i < 12; i++) { await ta.type(`line ${i}`); await ta.press('Shift+Enter'); }
  await page.waitForTimeout(300);
  const g2 = await geometry(page);
  const overflowY = await ta.evaluate((el) => ({ scrollH: el.scrollHeight, clientH: el.clientHeight, overflowY: getComputedStyle(el).overflowY }));
  console.log(`MULTILINE height ${R(h0)} -> ${R(g2.field.height)} (max 200), scroll: ${JSON.stringify(overflowY)}, value lines: ${(await ta.inputValue()).split('\n').length}, bar bottom still ${R(g2.bar.bottom)}`);
  await page.screenshot({ path: path.join(SHOTS, 'UI-C-multiline-1440.png') });
  console.log('Shift+Enter did not send:', runBodies.length === before + 1);
  await ta.fill('');
  await page.waitForTimeout(200);
  console.log('after clear height:', R((await geometry(page)).field.height));

  // ---- send disabled + tooltip
  const sendBtn = page.getByRole('button', { name: 'Send message' });
  console.log('SEND empty: aria-disabled=', await sendBtn.getAttribute('aria-disabled'));
  await sendBtn.hover();
  await page.waitForTimeout(150);
  const tip = await page.locator('[role=tooltip]').evaluateAll((els) => els.map((e) => ({ text: e.textContent, opacity: getComputedStyle(e.parentElement).opacity })));
  console.log('SEND tooltip on hover:', JSON.stringify(tip.filter((t) => t.opacity === '1')));
  console.log('SEND aria-describedby ->', await sendBtn.getAttribute('aria-describedby'));
  const sendSize = await sendBtn.boundingBox();
  console.log('SEND size:', sendSize.width, 'x', sendSize.height);
  await ta.fill('hello');
  console.log('SEND with text: aria-disabled=', await sendBtn.getAttribute('aria-disabled'));
  await ta.fill('');

  // ---- mic (real Chromium: SpeechRecognition support)
  const mic = page.getByRole('button', { name: /Dictate message|Stop dictation/ });
  const micInfo = await page.evaluate(() => ({ SR: typeof window.SpeechRecognition, webkit: typeof window.webkitSpeechRecognition }));
  console.log('MIC support in this Chromium:', JSON.stringify(micInfo), '| aria-pressed=', await mic.getAttribute('aria-pressed'), '| aria-disabled=', await mic.getAttribute('aria-disabled'));
  await mic.click();
  await page.waitForTimeout(1500);
  console.log('MIC after click: aria-pressed=', await mic.getAttribute('aria-pressed'), '| status text:', JSON.stringify(await page.locator('[role=status][aria-live=polite]').allInnerTexts()));

  await browser.close();
  console.log(logs.filter((l) => /error|pageerror/i.test(l)).slice(0, 10).join('\n'));
})().catch((e) => { console.error(e); process.exit(1); });
