const { launch, BASE, SHOTS } = require('./lib');
const sleep = ms => new Promise(r=>setTimeout(r,ms));
(async () => {
  const { browser, page, logs } = await launch(1440, 900);
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 120000 }); await sleep(1200);
  await page.getByRole('button', { name: /Switch demo id/i }).click();
  await page.getByRole('button', { name: /Switch to Omar Haddad/i }).click(); await sleep(600);
  const send = async (t) => { const ta = page.locator('textarea').first(); await ta.fill(t); await ta.press('Enter'); };
  await send('Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies'); await sleep(7000);
  const rows0 = await page.evaluate(()=>document.querySelectorAll('[role=row]').length);
  // SC-02 via chip
  await page.getByRole('button', { name: 'Actually, just show me the ones in the Dubai office' }).click(); await sleep(6500);
  const sc02 = await page.evaluate(()=>{const t=document.body.innerText; const i=t.lastIndexOf('Actually, just show'); return {text:t.slice(i,i+900).replace(/\n+/g,' | '), rowRoles: document.querySelectorAll('[role=row]').length};});
  console.log('rows before follow-up', rows0, '| SC-02:', JSON.stringify(sc02));
  await page.screenshot({ path: SHOTS + '/_p10-sc02.png' });
  // citations in right pane
  console.log('SOURCES pane:', await page.evaluate(()=>{const t=document.body.innerText; return t.slice(t.lastIndexOf('Sources')).slice(0,500).replace(/\n+/g,' | ');}));
  console.log('Anchors:', JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('a,[role=link]')].map(a=>({tag:a.tagName,href:a.getAttribute('href'),target:a.getAttribute('target'),rel:a.getAttribute('rel'),t:a.innerText.slice(0,40)})))));
  // failure
  await page.getByRole('button', { name: /New conversation/ }).click(); await sleep(500);
  await send('Show payroll'); await sleep(7500);
  console.log('FAILURE card:', await page.evaluate(()=>{const t=document.body.innerText; const i=t.lastIndexOf('Show payroll'); return t.slice(i,i+520).replace(/\n+/g,' | ');}));
  await page.screenshot({ path: SHOTS + '/_p10-failure.png' });
  // unknown prompt
  await page.getByRole('button', { name: /New conversation/ }).click(); await sleep(500);
  await send('Which asset ID AST-1042 is assigned to whom?'); await sleep(6500);
  console.log('ASSET-ID prompt ->', await page.evaluate(()=>{const t=document.body.innerText; const i=t.lastIndexOf('AST-1042'); return t.slice(i,i+520).replace(/\n+/g,' | ');}));
  console.log('LOGS:', logs.filter(l=>!l.includes('DevTools')).slice(0,6));
  await browser.close();
})().catch(e => { console.error('FAIL', e.message.slice(0,300)); process.exit(1); });
