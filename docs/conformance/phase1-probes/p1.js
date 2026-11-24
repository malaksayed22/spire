const { launch, BASE, SHOTS } = require('./lib');
(async () => {
  const { browser, page, logs } = await launch(1440, 900);
  const reqs = [];
  page.on('request', r => reqs.push(`${r.method()} ${r.url().slice(0,110)}`));
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForTimeout(2500);
  const info = await page.evaluate(() => {
    const cs = (el, p) => el ? getComputedStyle(el)[p] : null;
    const all = [...document.querySelectorAll('*')];
    // find the three planes by their widths/borders
    const vw = innerWidth;
    const rects = all.filter(e => { const r = e.getBoundingClientRect(); return r.height > innerHeight*0.9 && r.width > 150 && r.width < vw*0.9; })
      .map(e => { const r = e.getBoundingClientRect(); return { tag: e.tagName, x: Math.round(r.x), w: Math.round(r.width), pct: +(r.width/vw*100).toFixed(1), bg: getComputedStyle(e).backgroundColor, role: e.getAttribute('role') }; });
    return {
      title: document.title, lang: document.documentElement.lang,
      bodyBg: cs(document.body,'backgroundColor'), bodyFont: cs(document.body,'fontFamily'),
      scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
      url: location.href,
      buttons: [...document.querySelectorAll('[role=button],button,a,[role=menuitem],[role=tab],[role=checkbox],input,textarea')].map(e => `${e.tagName}|${e.getAttribute('role')||''}|${(e.getAttribute('aria-label')||e.innerText||e.placeholder||'').trim().slice(0,50).replace(/\n/g,' ')}`),
      rects,
      fontsLoaded: [...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family+' '+f.weight),
      fontsAll: [...document.fonts].map(f=>f.family+' '+f.weight+':'+f.status),
      bodyText: document.body.innerText.slice(0, 1400),
    };
  });
  console.log(JSON.stringify(info, null, 1));
  console.log('LOGS', logs.slice(0,15));
  console.log('NON-LOCAL REQS', reqs.filter(r => !r.includes('localhost')).slice(0,15));
  await page.screenshot({ path: SHOTS + '/_p1-initial-desktop.png' });
  await browser.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
