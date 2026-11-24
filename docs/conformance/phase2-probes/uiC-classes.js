// UI-C: the three visual classes (computed values), persona suggestion chips for three roles, hero command bar.
const { launch, login, waitHome, send } = require('./uiC-env');

(async () => {
  for (const persona of ['ceo', 'cfo', 'it']) {
    const { browser, page } = await launch(1440, 900);
    await login(page, persona);
    await waitHome(page);
    const chips = await page.getByRole('group', { name: 'Suggested prompts' }).getByRole('button').allInnerTexts();
    const bar = await page.getByLabel('Message Spire').first().evaluate((e) => ({ placeholder: e.getAttribute('placeholder'), w: Math.round(e.getBoundingClientRect().width) }));
    console.log(`CHIPS ${persona}:`, JSON.stringify(chips), '| hero bar', JSON.stringify(bar));
    if (persona === 'cfo') {
      await send(page, 'Show our MacBook Pro inventory');
      await page.getByRole('button', { name: 'Generate PO' }).waitFor({ timeout: 30000 });
      await page.waitForTimeout(500);
      const classes = await page.evaluate(() => {
        const cs = (el) => { const s = getComputedStyle(el); return { background: s.backgroundColor, border: `${s.borderTopWidth} ${s.borderTopColor}`, font: s.fontFamily.split(',')[0].replace(/"/g, ''), color: s.color }; };
        const textLeaf = (needle, minTop = -99999, minLeft = 600) => [...document.querySelectorAll('div[dir=auto]')].find((d) => d.textContent.trim() === needle && d.getBoundingClientRect().top > minTop && d.getBoundingClientRect().left > minLeft);
        const bubble = textLeaf('Show our MacBook Pro inventory').parentElement;
        const bubbleRow = bubble.parentElement.getBoundingClientRect();
        const time = [...document.querySelectorAll('div[dir=auto]')].find((d) => /^\d\d:\d\d$/.test(d.textContent.trim()) && d.getBoundingClientRect().left > 700);
        const ai = textLeaf('AI', -9999, 0);
        const card = document.querySelector('[role=table]').parentElement;
        const prose = [...document.querySelectorAll('div[dir=auto]')].find((d) => d.textContent.startsWith('You have'));
        return {
          'HUMAN INPUT (user bubble)': { ...cs(bubble), textFont: cs(textLeaf('Show our MacBook Pro inventory')).font, alignedRight: Math.round(bubble.getBoundingClientRect().right) === Math.round(bubbleRow.right), timeBeneath: time ? { text: time.textContent, below: time.getBoundingClientRect().top >= bubble.getBoundingClientRect().bottom, font: cs(time).font } : null },
          'MACHINE GENERATION (assistant card)': { ...cs(card), proseFont: prose ? cs(prose).font : null, avatar: { text: ai && ai.textContent, left: Math.round(ai.getBoundingClientRect().left) } },
        };
      });
      console.log('VISUAL CLASSES (computed):', JSON.stringify(classes, null, 1));
      // system state: run a slow run and sample the pill
      await page.evaluate(() => {});
    }
    await browser.close();
  }
  {
    const { browser, page } = await launch(1440, 900);
    await login(page, 'cfo');
    await waitHome(page);
    await send(page, 'I want to book time off around the long weekend');
    await page.waitForTimeout(450);
    const pill = await page.evaluate(() => {
      const el = [...document.querySelectorAll('[role=status][aria-live=polite]')].find((e) => e.textContent.includes('…'));
      if (!el) return null;
      const s = getComputedStyle(el); const t = getComputedStyle(el.querySelector('div[dir=auto]'));
      return { text: el.textContent, background: s.backgroundColor, border: `${s.borderTopWidth} ${s.borderTopColor}`, font: t.fontFamily.split(',')[0].replace(/"/g, ''), color: t.color };
    });
    console.log('SYSTEM STATE (pending step pill):', JSON.stringify(pill));
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
