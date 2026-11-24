const { launch, BASE, SHOTS } = require('./lib');
const sleep = ms => new Promise(r=>setTimeout(r,ms));
(async () => {
  const { browser, page, logs } = await launch(1440, 900);
  const net = [];
  page.on('request', r => { if (r.method()!=='GET' || !r.url().includes('localhost:8082')) net.push(`${r.method()} ${r.url().slice(0,90)}`); });
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 120000 }); await sleep(1200);
  const send = async (t) => { const ta = page.locator('textarea').first(); await ta.fill(t); await ta.press('Enter'); };
  // ---- SC-05-ish: standard approval (CEO time off)
  await send('I want to book time off around the long weekend'); await sleep(6500);
  await page.screenshot({ path: SHOTS + '/_p6-approval.png' });
  const info = await page.evaluate(() => {
    const t=document.body.innerText; const i=t.lastIndexOf('I want to book'); 
    const dlg = document.querySelector('[role=dialog],[role=alertdialog],[aria-modal=true]');
    return { block: t.slice(i,i+520).replace(/\n+/g,' | '), dialog: !!dlg };
  });
  console.log('APPROVAL:', JSON.stringify(info));
  const ledgerBefore = await page.evaluate(()=>document.querySelectorAll('[aria-label^="ADT-"]').length);
  // Esc key / focus trap test
  await page.keyboard.press('Escape'); await sleep(200);
  const confirm = page.getByRole('button', { name: /confirm|approve|book/i }).filter({ hasNotText: /Show|Hide/ }).last();
  console.log('Confirm candidate:', await confirm.getAttribute('aria-label').catch(()=>null), '|', await confirm.innerText().catch(()=>null));
  await confirm.dblclick({ delay: 0 }).catch(e=>console.log('dblclick err', e.message.slice(0,80)));
  await sleep(3000);
  const ledgerAfter = await page.evaluate(()=>[...document.querySelectorAll('[aria-label^="ADT-"]')].map(e=>e.getAttribute('aria-label')).slice(0,6));
  console.log('LEDGER before count', ledgerBefore, 'after (top6):', ledgerAfter);
  console.log('POSTs counted by double click -> ledger "POST" entries added:', ledgerAfter.filter(l=>/POST/.test(l)).length, '| NETWORK:', net);
  // ---- ledger click -> payload viewer
  const entry = page.locator('[aria-label^="ADT-"]').filter({ hasText: /POST|write/i }).first();
  const e2 = (await entry.count()) ? entry : page.locator('[aria-label^="ADT-"]').first();
  await e2.click(); await sleep(500);
  await page.screenshot({ path: SHOTS + '/_p6-payload.png' });
  const pay = await page.evaluate(() => {
    const pre = [...document.querySelectorAll('*')].filter(e=>/"|\{|<methodCall/.test(e.innerText||'') && e.children.length>=0 && getComputedStyle(e).fontFamily.includes('JetBrains'));
    const spans = new Set(); document.querySelectorAll('[class]').forEach(()=>{}); 
    // token colours inside any mono element containing JSON-ish text
    const colours = new Set(); pre.forEach(e=>{ e.querySelectorAll('*').forEach(c=>colours.add(getComputedStyle(c).color)); colours.add(getComputedStyle(e).color); });
    const t=document.body.innerText;
    return { monoJsonish: pre.length, distinctColours: [...colours].slice(0,12), editControls: [...document.querySelectorAll('button,[role=button]')].map(b=>(b.getAttribute('aria-label')||b.innerText||'')).filter(s=>/edit|delete|remove|undo|clear/i.test(s)), snippet: t.slice(t.indexOf('Payload')).slice(0,380).replace(/\n+/g,' | ') };
  });
  console.log('PAYLOAD VIEW:', JSON.stringify(pay));
  // ---- sources link attrs
  const links = await page.evaluate(()=>[...document.querySelectorAll('a')].map(a=>({href:a.getAttribute('href'),target:a.target,rel:a.rel,t:a.innerText.slice(0,30)})));
  console.log('LINKS on page:', JSON.stringify(links));
  // ---- right pane toggle / shortcut / persistence
  const tog = page.getByRole('button', { name: /Hide control and audit panel/i });
  console.log('Toggle title/aria-keyshortcuts:', await tog.getAttribute('aria-keyshortcuts'), await tog.getAttribute('title'));
  await tog.click(); await sleep(400);
  const wAfter = await page.evaluate(()=>document.body.innerText.includes('Control & audit'));
  console.log('Right pane visible after toggle?', wAfter);
  await page.reload({ waitUntil: 'networkidle' }); await sleep(1500);
  console.log('After reload: right pane visible?', await page.evaluate(()=>document.body.innerText.includes('Control & audit')), '| sessions list:', await page.evaluate(()=>[...document.querySelectorAll('button')].map(b=>b.getAttribute('aria-label')||'').filter(l=>/, \d\d:\d\d$|, (Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(l))));
  console.log('localStorage keys:', await page.evaluate(()=>Object.keys(localStorage)), 'sessionStorage:', await page.evaluate(()=>Object.keys(sessionStorage)), 'indexedDB dbs:', await page.evaluate(async()=> (indexedDB.databases? (await indexedDB.databases()).map(d=>d.name):'n/a')));
  console.log('LOGS:', logs.filter(l=>!l.includes('DevTools')).slice(0,8));
  await browser.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
