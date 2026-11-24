// UI-C: palette (listbox semantics, keyboard, invoke body), top-bar palette request, file drop -> chip -> remove ->
// request carries attachments, dictation with a fake recogniser, unsupported mic, and 105 messages pinned bar.
const { launch, login, waitHome, NDJSON } = require('./uiC-env');
const path = require('path');
const SHOTS = path.resolve(__dirname, '../phase2-shots');

const FAKE_SR = `
  class FakeSR {
    constructor() { window.__sr = this; this.onresult = null; this.onend = null; this.onstart = null; this.onerror = null; }
    start() { setTimeout(() => this.onstart && this.onstart(), 10); }
    stop() { setTimeout(() => this.onend && this.onend(), 10); }
    abort() { this.stop(); }
    say(text) { this.onresult && this.onresult({ resultIndex: 0, results: [[{ transcript: text }]] }); }
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
`;
const NO_SR = 'delete window.SpeechRecognition; delete window.webkitSpeechRecognition;';

const quickStream = (route) => {
  const body = route.request().postDataJSON();
  const ts = new Date().toISOString();
  route.fulfill({
    status: 200,
    contentType: 'application/x-ndjson',
    body: NDJSON([
      { type: 'run.started', runId: 'run_' + body.messageId, messageId: body.messageId, routing: { mode: 'intent', scenarioId: 'fallback', toolId: null }, expects: 'text', ts },
      { type: 'block', block: { id: 'blk_' + body.messageId, kind: 'text', text: 'ok ' + body.prompt }, ts },
      { type: 'followups', items: [], ts },
      { type: 'run.finished', status: 'complete', ts },
    ]),
  });
};

(async () => {
  // ---------- 1. palette, drop, attachments
  {
    const { browser, page } = await launch(1440, 900);
    const bodies = [];
    page.on('request', (r) => { if (r.url().endsWith('/api/agent/run')) bodies.push(JSON.parse(r.postData())); });
    await login(page, 'cfo');
    await waitHome(page);
    const ta = page.getByLabel('Message Spire').first();
    await ta.fill('/');
    await page.waitForTimeout(300);
    const info = await page.evaluate(() => {
      const t = document.querySelector('textarea');
      const lb = document.querySelector('[role=listbox]');
      return {
        taRole: t.getAttribute('role'), expanded: t.getAttribute('aria-expanded'), controls: t.getAttribute('aria-controls'),
        active: t.getAttribute('aria-activedescendant'), listId: lb && lb.id, options: lb ? lb.querySelectorAll('[role=option]').length : 0,
        selected: [...document.querySelectorAll('[role=option]')].map((o) => o.getAttribute('aria-selected')).join(','),
        optionTabindex: document.querySelector('[role=option]').getAttribute('tabindex'),
      };
    });
    console.log('PALETTE open semantics:', JSON.stringify(info));
    await ta.fill('/inv');
    console.log('PALETTE filter "/inv" ->', JSON.stringify(await page.getByRole('option').allInnerTexts()));
    await ta.fill('/');
    await ta.press('ArrowDown');
    await ta.press('ArrowDown');
    console.log('PALETTE after 2x ArrowDown activedescendant:', await ta.getAttribute('aria-activedescendant'), '| aria-selected index:', await page.evaluate(() => [...document.querySelectorAll('[role=option]')].findIndex((o) => o.getAttribute('aria-selected') === 'true')));
    await ta.press('ArrowUp');
    console.log('PALETTE after ArrowUp activedescendant:', await ta.getAttribute('aria-activedescendant'));
    await ta.press('Escape');
    console.log('PALETTE Esc closes:', (await page.locator('[role=listbox]').count()) === 0, '| text:', JSON.stringify(await ta.inputValue()));
    await ta.fill('/');
    const rows = page.getByRole('option');
    const bg = (i) => rows.nth(i).evaluate((e) => getComputedStyle(e).backgroundColor);
    const before = [await bg(0), await bg(1), await bg(2)];
    await rows.nth(2).hover();
    await page.waitForTimeout(100);
    console.log('PALETTE row bg [row0 highlighted by keyboard, row1, row2]:', JSON.stringify(before), '-> row2 hovered:', await bg(2));
    await ta.fill('/inv');
    await ta.press('ArrowDown');
    await ta.press('Enter');
    console.log('PALETTE Enter picked ->', JSON.stringify(await ta.inputValue()), '| token chip:', await page.getByRole('button', { name: /Remove \/inventory command/ }).count());
    await ta.press('Enter');
    for (let i = 0; i < 60 && !bodies.length; i++) await page.waitForTimeout(50);
    console.log('PALETTE request body invoke =', JSON.stringify(bodies[0].invoke), '| directive =', JSON.stringify(bodies[0].directive), '| prompt =', JSON.stringify(bodies[0].prompt));
    await page.getByRole('button', { name: 'Generate PO' }).waitFor({ timeout: 30000 });

    const dispatchDrop = (type, name) =>
      page.evaluate(({ type, name }) => {
        const dt = new DataTransfer();
        if (name) dt.items.add(new File(['hello world, this is a spec sheet'], name, { type: 'text/plain' }));
        document.querySelector('textarea').dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
      }, { type, name });
    await dispatchDrop('dragover', 'spec-sheet.txt');
    await page.waitForTimeout(200);
    const zone = await page.getByText('Drop files to attach').boundingBox();
    console.log('DROP zone visible while dragging:', !!zone, JSON.stringify(zone));
    await page.screenshot({ path: path.join(SHOTS, 'UI-C-dropzone-1440.png') });
    await dispatchDrop('drop', 'spec-sheet.txt');
    await page.waitForTimeout(300);
    const chip = page.getByRole('button', { name: 'Remove attachment spec-sheet.txt' });
    console.log('DROP chip + named remove button present:', await chip.count(), '| zone gone:', (await page.getByText('Drop files to attach').count()) === 0);
    const chipBox = await chip.boundingBox();
    console.log('  remove button size:', chipBox.width, 'x', chipBox.height);
    await page.screenshot({ path: path.join(SHOTS, 'UI-C-attachment-chip-1440.png') });
    await chip.click();
    console.log('DROP chip removed:', (await page.getByRole('button', { name: /Remove attachment/ }).count()) === 0);
    await dispatchDrop('drop', 'spec-sheet.txt');
    await page.waitForTimeout(200);
    const before2 = bodies.length;
    await ta.fill('Review this');
    await ta.press('Enter');
    for (let i = 0; i < 60 && bodies.length === before2; i++) await page.waitForTimeout(50);
    console.log('DROP request attachments =', JSON.stringify(bodies[before2].attachments));
    await page.waitForTimeout(500);
    console.log('  user bubble shows file:', (await page.getByText('spec-sheet.txt').count()) > 0);

    await page.getByRole('button', { name: 'Open templates and commands' }).click();
    await page.waitForTimeout(300);
    console.log('TOP BAR palette request -> listbox open:', (await page.locator('[role=listbox]').count()) === 1, '| input focused:', await ta.evaluate((e) => document.activeElement === e));
    await browser.close();
  }

  // ---------- 2. dictation with a fake recogniser
  {
    const { browser, page } = await launch(1440, 900);
    await page.addInitScript(FAKE_SR);
    await login(page, 'cfo');
    await waitHome(page);
    const ta = page.getByLabel('Message Spire').first();
    const mic = page.getByRole('button', { name: /Dictate message|Stop dictation/ });
    await ta.fill('Please');
    console.log('DICTATION idle: name=', await mic.getAttribute('aria-label'), 'aria-pressed=', await mic.getAttribute('aria-pressed'));
    await mic.click();
    await page.waitForTimeout(200);
    console.log('DICTATION listening: name=', await mic.getAttribute('aria-label'), 'aria-pressed=', await mic.getAttribute('aria-pressed'), '| status:', JSON.stringify(await page.getByText(/Listening/).allInnerTexts()));
    await page.screenshot({ path: path.join(SHOTS, 'UI-C-mic-listening-1440.png') });
    await page.evaluate(() => window.__sr.say('show me the'));
    await page.evaluate(() => window.__sr.say('show me the inventory'));
    console.log('DICTATION field text:', JSON.stringify(await ta.inputValue()));
    await mic.click();
    await page.waitForTimeout(200);
    console.log('DICTATION stopped: aria-pressed=', await mic.getAttribute('aria-pressed'), '| text kept:', JSON.stringify(await ta.inputValue()));
    await mic.click();
    await page.waitForTimeout(100);
    await page.evaluate(() => window.__sr.onerror({ error: 'not-allowed' }));
    await page.waitForTimeout(200);
    console.log('DICTATION error state:', JSON.stringify(await page.getByText(/blocked/).allInnerTexts()));
    await browser.close();
  }

  // ---------- 3. mic unsupported
  {
    const { browser, page } = await launch(1440, 900);
    await page.addInitScript(NO_SR);
    await login(page, 'cfo');
    await waitHome(page);
    const mic = page.getByRole('button', { name: 'Dictate message' });
    console.log('MIC unsupported: aria-disabled=', await mic.getAttribute('aria-disabled'), '| describedby=', await mic.getAttribute('aria-describedby'));
    await mic.hover();
    await page.waitForTimeout(200);
    console.log('  tooltip on hover:', JSON.stringify(await page.locator('[role=tooltip]').evaluateAll((els) => els.filter((e) => getComputedStyle(e.parentElement).opacity === '1').map((e) => e.textContent))));
    await page.screenshot({ path: path.join(SHOTS, 'UI-C-mic-unsupported-1440.png') });
    await browser.close();
  }

  // ---------- 4. 105 messages, pinned bar
  {
    const { browser, page } = await launch(1440, 900);
    await page.route('**/api/agent/run', quickStream);
    await login(page, 'cfo');
    await waitHome(page);
    const ta = page.getByLabel('Message Spire').first();
    const probe = () =>
      page.evaluate(() => {
        const t = document.querySelector('textarea');
        const r = t.getBoundingClientRect();
        const feed = [...document.querySelectorAll('div')].find((d) => d.scrollHeight > d.clientHeight + 50 && ['auto', 'scroll'].includes(getComputedStyle(d).overflowY));
        return { taBottom: Math.round(r.bottom), taW: Math.round(r.width), vh: innerHeight, bodyScrollH: document.documentElement.scrollHeight, feedScrollTop: feed ? Math.round(feed.scrollTop) : null, feedScrollH: feed ? feed.scrollHeight : null };
      });
    for (let i = 1; i <= 105; i++) {
      await ta.fill('message ' + i);
      await ta.press('Enter');
      if (i === 1 || i === 50 || i === 105) {
        await page.waitForTimeout(400);
        console.log(`105: after ${i} prompts (${i * 2} messages):`, JSON.stringify(await probe()));
      } else await page.waitForTimeout(25);
    }
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(SHOTS, 'UI-C-105-messages-1440.png') });
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
