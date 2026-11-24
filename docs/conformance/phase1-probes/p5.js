const { launch, BASE, SHOTS } = require('./lib');
const sleep = ms => new Promise(r=>setTimeout(r,ms));
(async () => {
  const { browser, page, logs } = await launch(1440, 900);
  const net = [];
  page.on('request', r => { if (r.method()!=='GET' || !r.url().includes('localhost:8082')) net.push(`${r.method()} ${r.url().slice(0,90)}`); });
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 120000 }); await sleep(1200);
  await page.getByRole('button', { name: /Switch demo id/i }).click();
  await page.getByRole('button', { name: /Switch to Lina Park/i }).click(); await sleep(600);
  const send = async (t) => { const ta = page.locator('textarea').first(); await ta.fill(t); await ta.press('Enter'); };
  // --- SC-08 / DP-18: 50 rows
  await send('Show server fleet status'); await sleep(6000);
  const tbl = await page.evaluate(() => {
    const roles = {}; document.querySelectorAll('[role]').forEach(e => roles[e.getAttribute('role')] = (roles[e.getAttribute('role')]||0)+1);
    const heads = [...document.querySelectorAll('[aria-sort]')].map(h=>h.getAttribute('aria-sort')+':'+h.innerText.trim());
    const sortBtns = [...document.querySelectorAll('button,[role=button]')].filter(b=>/sort/i.test(b.getAttribute('aria-label')||'')).map(b=>b.getAttribute('aria-label')+' | '+(b.getAttribute('aria-sort')||''));
    return { roles, heads, sortBtns: sortBtns.slice(0,12), rowCount: document.querySelectorAll('[role=row]').length };
  });
  console.log('FLEET TABLE:', JSON.stringify(tbl));
  await page.screenshot({ path: SHOTS + '/_p5-fleet.png' });
  // click a sort header
  const hdr = page.locator('[aria-label*="Sort"], [aria-label*="sort"]').first();
  if (await hdr.count()) {
    const firstCell = () => page.evaluate(() => { const r=[...document.querySelectorAll('[role=row]')]; return r[1]?.innerText.replace(/\n+/g,' | ').slice(0,80); });
    const before = await firstCell(); await hdr.click(); await sleep(300); const asc = await firstCell(); await hdr.click(); await sleep(300); const desc = await firstCell();
    console.log('SORT first row  before:', before, '\n asc:', asc, '\n desc:', desc, '\n aria-sort now:', await page.evaluate(()=>[...document.querySelectorAll('[aria-sort]')].map(h=>h.getAttribute('aria-sort'))));
  } else console.log('NO SORT CONTROL FOUND by aria-label');
  // --- Sources / citations
  const right = await page.evaluate(() => { const t=document.body.innerText; return t.slice(t.indexOf('Sources')).slice(0,300).replace(/\n+/g,' | '); });
  console.log('RIGHT SOURCES (fleet):', right);
  // --- SC-03 replace the server
  await send('Replace the server'); await sleep(5000);
  console.log('REPLACE SERVER block text:', (await page.evaluate(()=>{const t=document.body.innerText; const i=t.lastIndexOf('Replace the server'); return t.slice(i, i+500).replace(/\n+/g,' | ');})));
  await page.screenshot({ path: SHOTS + '/_p5-replace.png' });
  console.log('NETWORK so far (non-GET/non-local):', net);
  // choices
  const btns = await page.evaluate(() => [...document.querySelectorAll('button,[role=button]')].map(b=>(b.getAttribute('aria-label')||b.innerText||'').trim().replace(/\n/g,' ').slice(0,60)).filter(t=>t&&!/ADT-|Switch|Sort|sessions|Playground|Fleet|Asset|Offboarding|New conv|Hide|Browse|Attach|Send/.test(t)));
  console.log('ACTION BUTTONS visible:', btns);
  console.log('LOGS:', logs.filter(l=>!l.includes('DevTools')).slice(0,8));
  await browser.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
