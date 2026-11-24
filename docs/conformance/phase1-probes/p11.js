const { launch, BASE, SHOTS } = require('./lib');
const sleep = ms => new Promise(r=>setTimeout(r,ms));
(async () => {
  const { browser, page, logs } = await launch(1440, 900);
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 120000 }); await sleep(1200);
  const send = async (t) => { const ta = page.locator('textarea').first(); await ta.fill(t); await ta.press('Enter'); };
  // --- SC-12: collapse right pane, send prompt
  await page.getByRole('button', { name: /Hide control and audit panel/i }).click(); await sleep(400);
  const centreW = await page.evaluate(()=>{const e=[...document.querySelectorAll('div')].find(d=>{const r=d.getBoundingClientRect(); return r.height>=innerHeight-2 && getComputedStyle(d).backgroundColor==='rgb(15, 23, 42)' && r.width>300;}); return Math.round(e.getBoundingClientRect().width);});
  await send('What is our laptop refresh policy?');
  await sleep(500);
  const mid = await page.evaluate(()=>document.body.innerText.replace(/\n+/g,' | ').match(/(Parsing intent|Searching|Querying|Grounding|Synthesizing)[^|]*/)?.[0] || 'NO INDICATOR');
  await page.screenshot({ path: SHOTS + '/_p11-collapsed-running.png' });
  await sleep(4500);
  console.log('SC-12: centre width collapsed =', centreW, 'px (was 835) | inline indicator while right pane collapsed:', mid);
  await page.getByRole('button', { name: /Show control and audit panel/i }).click(); await sleep(500);
  console.log('SC-12: ledger after reopening has entries for this run:', await page.evaluate(()=>[...document.querySelectorAll('[aria-label^="ADT-"]')].map(e=>e.getAttribute('aria-label').split('. ')[0]).slice(0,3)));
  // --- tree: search by message content
  const search = page.getByPlaceholder('Search sessions'); await search.fill('Fri 4 December'); await sleep(400);
  console.log('Search for message content "Fri 4 December":', await page.evaluate(()=>[...document.querySelectorAll('button')].map(b=>b.getAttribute('aria-label')||'').filter(l=>/, \d\d:\d\d$|, (Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(l))));
  await search.fill('laptop'); await sleep(400);
  console.log('Search by title "laptop":', await page.evaluate(()=>[...document.querySelectorAll('button')].map(b=>b.getAttribute('aria-label')||'').filter(l=>/, \d\d:\d\d$|, (Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(l))));
  await search.fill('');
  // --- keyboard tab order & focus ring
  await page.goto(BASE, { waitUntil: 'networkidle' }); await sleep(1000);
  const order = []; 
  for (let i=0;i<14;i++){ await page.keyboard.press('Tab'); order.push(await page.evaluate(()=>{const e=document.activeElement; const c=getComputedStyle(e); return `${(e.getAttribute('aria-label')||e.innerText||e.placeholder||e.tagName).trim().slice(0,30)} [outline:${c.outlineStyle} ${c.outlineWidth} ${c.outlineColor}]`;})); }
  console.log('TAB ORDER:\n ' + order.join('\n '));
  // --- hover lightness on a nav item + chip
  const hov = async (sel) => { const el = page.locator(sel).first(); const before = await el.evaluate(e=>getComputedStyle(e).backgroundColor); await el.hover(); await sleep(250); const after = await el.evaluate(e=>getComputedStyle(e).backgroundColor); return `${before} -> ${after}`; };
  console.log('HOVER Decisions nav:', await hov('button[aria-label="Decisions"]'));
  console.log('HOVER suggestion chip:', await hov('button[aria-label="What is our laptop refresh policy?"]'));
  // --- dead control scan: click each top-level control in home, detect DOM/URL change
  const labels = await page.evaluate(()=>[...document.querySelectorAll('button,[role=button],[role=tab]')].map(b=>b.getAttribute('aria-label')||b.innerText.trim()).filter(Boolean));
  const dead = [];
  for (const l of [...new Set(labels)].slice(0,40)) {
    if (/Switch to|ADT-|sessions$|, \d\d:\d\d$|Mon |Sat |Sun /.test(l)) continue;
    await page.goto(BASE, { waitUntil: 'networkidle' }); await sleep(500);
    const loc = page.locator(`[aria-label="${l.replace(/"/g,'\\"')}"]`).first();
    if (!(await loc.count())) continue;
    const snap = () => page.evaluate(()=>location.href+'|'+document.body.innerText.length+'|'+document.querySelectorAll('*').length+'|'+(document.activeElement?.tagName));
    const b = await snap(); await loc.click({ timeout: 3000 }).catch(()=>{}); await sleep(450); const a = await snap();
    if (a === b) dead.push(l);
  }
  console.log('DEAD (no observable change) candidates:', dead);
  console.log('LOGS:', logs.filter(l=>!l.includes('DevTools')).slice(0,6));
  await browser.close();
})().catch(e => { console.error('FAIL', e.message.slice(0,400)); process.exit(1); });
