const { launch, BASE, SHOTS } = require('./lib');
const sleep = ms => new Promise(r=>setTimeout(r,ms));
const ledger = (page) => page.evaluate(()=>[...document.querySelectorAll('[aria-label^="ADT-"]')].map(e=>e.getAttribute('aria-label').split('. ')[0]));
(async () => {
  const { browser, page, logs } = await launch(1440, 900);
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 120000 }); await sleep(1200);
  const send = async (t) => { const ta = page.locator('textarea').first(); await ta.fill(t); await ta.press('Enter'); };
  await send('I want to book time off around the long weekend'); await sleep(6500);
  const before = await ledger(page);
  console.log('BEFORE decline:', before);
  await page.getByRole('button', { name: 'Decline' }).click(); await sleep(2500);
  const after = await ledger(page);
  console.log('AFTER decline :', after);
  console.log('New entries from Decline:', after.filter(x=>!before.includes(x)));
  console.log('Declined badge:', await page.evaluate(()=>document.body.innerText.includes('Declined · nothing was sent')));
  // composer features on fresh session
  await page.getByRole('button', { name: /New conversation/ }).click(); await sleep(600);
  const ta = page.locator('textarea').first();
  await ta.click(); await ta.fill('/'); await sleep(600);
  await page.screenshot({ path: SHOTS + '/_p8-slash.png' });
  console.log('SLASH text:', await page.evaluate(()=>{const t=document.body.innerText; const i=t.indexOf('Show'); return [...document.querySelectorAll('[role=listbox],[role=option],[role=menu],[role=menuitem]')].map(e=>(e.getAttribute('aria-label')||e.innerText).trim().replace(/\n+/g,' - ').slice(0,70)).slice(0,14);}));
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await sleep(400);
  console.log('after ArrowDown x2 + Enter, textarea value:', await ta.inputValue());
  await page.keyboard.press('Escape');
  // multi-line + growth
  await ta.fill(''); await ta.fill('line1\nline2\nline3\nline4\nline5\nline6\nline7\nline8\nline9\nline10\nline11\nline12');
  console.log('textarea box:', await page.evaluate(()=>{const e=document.querySelector('textarea'); const r=e.getBoundingClientRect(); const c=getComputedStyle(e); return {h:Math.round(r.height), overflowY:c.overflowY, maxH:c.maxHeight, scrollH:e.scrollHeight};}));
  // font checks after SC-01 as CFO
  await ta.fill('');
  console.log('has mic:', await page.evaluate(()=>!![...document.querySelectorAll('[aria-label]')].find(e=>/mic|voice|dictat|speech/i.test(e.getAttribute('aria-label')))));
  // drag-drop surface
  console.log('dropzone present in DOM (ondrop handlers):', await page.evaluate(()=>{ return !![...document.querySelectorAll('*')].find(e=>e.getAttribute('data-dropzone')) }), '(see fileSupport.web.ts)');
  // reduced motion
  const { browser: b2, ctx: c2, page: p2 } = await (async()=>{ const l = await launch(1440,900); return l; })();
  await c2.close?.(); await b2.close();
  console.log('LOGS:', logs.filter(l=>!l.includes('DevTools')).slice(0,6));
  await browser.close();
})().catch(e => { console.error('FAIL', e.message.slice(0,300)); process.exit(1); });
