const { launch, BASE, SHOTS } = require('./lib');
const sleep = ms => new Promise(r=>setTimeout(r,ms));
const ledgerPosts = (page) => page.evaluate(()=>[...document.querySelectorAll('[aria-label^="ADT-"]')].map(e=>e.getAttribute('aria-label')).filter(l=>/POST/.test(l)).length);
(async () => {
  const { browser, page, logs } = await launch(1440, 900);
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 120000 }); await sleep(1200);
  const send = async (t) => { const ta = page.locator('textarea').first(); await ta.fill(t); await ta.press('Enter'); };
  // standard approval, dblclick confirm
  await send('I want to book time off around the long weekend'); await sleep(6500);
  const before = await ledgerPosts(page);
  await page.getByRole('button', { name: 'Submit request' }).dblclick(); await sleep(3500);
  const after = await ledgerPosts(page);
  console.log('SC-05-like dblclick: POST ledger entries before', before, 'after', after, '(delta', after-before, ')');
  // payload viewer on the new POST
  await page.locator('[aria-label^="ADT-"][aria-label*="POST"]').first().click(); await sleep(500);
  await page.screenshot({ path: SHOTS + '/_p7-payload.png' });
  console.log('Right-pane after clicking ledger entry:', (await page.evaluate(()=>{const t=document.body.innerText;return t.slice(t.indexOf('Immutable')).slice(0,700).replace(/\n+/g,' | ');})));
  // new session for decline
  await page.getByRole('button', { name: /New conversation/ }).click(); await sleep(500);
  await send('I want to book time off around the long weekend'); await sleep(6500);
  const b2 = await ledgerPosts(page);
  await page.getByRole('button', { name: 'Decline' }).click(); await sleep(1500);
  console.log('Decline: POST delta', (await ledgerPosts(page)) - b2, '| text:', await page.evaluate(()=>document.body.innerText.includes('Declined')));
  // destructive (IT)
  await page.getByRole('button', { name: /Switch demo id/i }).click();
  await page.getByRole('button', { name: /Switch to Lina Park/i }).click(); await sleep(600);
  await send('Delete the user account for Jordan'); await sleep(5500);
  console.log('DELETE step1:', (await page.evaluate(()=>{const t=document.body.innerText; const i=t.lastIndexOf('Delete the user'); return t.slice(i,i+420).replace(/\n+/g,' | ');})));
  const opts = await page.evaluate(()=>[...document.querySelectorAll('button,[role=button]')].map(b=>(b.getAttribute('aria-label')||b.innerText||'').trim()).filter(t=>/Jordan/i.test(t)));
  console.log('Options:', opts);
  await page.getByRole('button', { name: /Jordan/ }).first().click(); await sleep(5500);
  await page.screenshot({ path: SHOTS + '/_p7-delete.png' });
  console.log('DELETE step2:', (await page.evaluate(()=>{const t=document.body.innerText; const i=t.lastIndexOf('Destructive'); return t.slice(Math.max(0,i-60),i+520).replace(/\n+/g,' | ');})));
  // links on fleet sources
  await send('Show server fleet status'); await sleep(6500);
  console.log('LINKS:', JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('a,[role=link]')].map(a=>({href:a.getAttribute('href'),target:a.getAttribute('target'),rel:a.getAttribute('rel'),t:a.innerText.slice(0,40)})))));
  // composer features
  const ta = page.locator('textarea').first();
  await ta.click(); await ta.fill('/'); await sleep(500);
  console.log('SLASH PALETTE:', await page.evaluate(()=>{const t=document.body.innerText; return t.slice(t.indexOf('Tools')>-1?t.indexOf('Tools'):t.indexOf('Commands')).slice(0,360).replace(/\n+/g,' | ');}));
  await page.screenshot({ path: SHOTS + '/_p7-slash.png' });
  console.log('mic control present?', await page.evaluate(()=>!![...document.querySelectorAll('[aria-label]')].find(e=>/mic|voice|dictat/i.test(e.getAttribute('aria-label')))));
  console.log('textarea computed:', await page.evaluate(()=>{const e=document.querySelector('textarea'); const c=getComputedStyle(e); return {maxH:c.maxHeight,h:c.height,font:c.fontFamily,ov:c.overflowY};}));
  console.log('LOGS:', logs.filter(l=>!l.includes('DevTools')).slice(0,8));
  await browser.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
