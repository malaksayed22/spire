const { launch, BASE, SHOTS } = require('./lib');
const planes = () => {
  const vw = innerWidth;
  // left/right docks have a 1px border and bg #131c30; centre = flex:1 between
  const cands = [...document.querySelectorAll('div')].filter(e => { const r=e.getBoundingClientRect(); const cs=getComputedStyle(e); return r.height>=innerHeight-2 && r.width>150 && r.width<vw*0.8 && cs.backgroundColor==='rgb(19, 28, 48)'; });
  const L = cands.find(e=>e.getBoundingClientRect().x<5), R = cands.find(e=>e.getBoundingClientRect().x>vw*0.5);
  const C = [...document.querySelectorAll('div')].find(e=>{const r=e.getBoundingClientRect(); return r.height>=innerHeight-2 && Math.abs(r.x-(L?L.getBoundingClientRect().width:0))<3 && r.width>300 && getComputedStyle(e).backgroundColor==='rgb(15, 23, 42)';});
  const w = e => e ? +(e.getBoundingClientRect().width/vw*100).toFixed(1) : null;
  return { vw, left: w(L), centre: w(C), right: w(R), scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth };
};
(async () => {
  for (const [w,h] of [[1280,800],[1440,900],[1920,1080],[1100,800],[768,1024],[375,812]]) {
    const { browser, page } = await launch(w,h);
    await page.goto(BASE, { waitUntil: 'networkidle', timeout: 120000 });
    await page.waitForTimeout(1200);
    const m = await page.evaluate(planes);
    const small = await page.evaluate(() => [...document.querySelectorAll('button,[role=button],input,textarea,[role=tab]')].filter(e=>{const r=e.getBoundingClientRect(); return r.width>0 && (r.width<44||r.height<44);}).map(e=>`${(e.getAttribute('aria-label')||e.innerText||e.placeholder||e.tagName).trim().slice(0,28)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`).slice(0,12));
    console.log(`${w}x${h}`, JSON.stringify(m), 'small targets:', JSON.stringify(small));
    if (w===375||w===768) await page.screenshot({ path: `${SHOTS}/_p4-${w}.png` });
    await browser.close();
  }
  // routes
  const { browser, page } = await launch(1440,900);
  for (const path of ['/', '/workspaces', '/decisions', '/history', '/agent-studio', '/fleet', '/capex', '/login', '/session/does-not-exist', '/nope']) {
    const res = await page.goto(BASE + path, { waitUntil: 'networkidle', timeout: 60000 }).catch(e=>null);
    await page.waitForTimeout(700);
    const t = await page.evaluate(() => document.body.innerText.slice(0,260).replace(/\n+/g,' | '));
    console.log(`ROUTE ${path} -> title="${await page.title()}" url=${page.url().replace(BASE,'')} :: ${t.slice(0,150)}`);
  }
  await browser.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
