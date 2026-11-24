const { launch, BASE, SHOTS } = require('./lib');
const sleep = ms => new Promise(r=>setTimeout(r,ms));
(async () => {
  const { browser, page } = await launch(1440, 900);
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 120000 }); await sleep(1200);
  const ta = page.locator('textarea').first();
  const bar = () => page.evaluate(()=>{const t=document.querySelector('textarea'); let e=t; for(let i=0;i<6&&e.parentElement;i++) e=e.parentElement; const r=t.getBoundingClientRect(); return {taBottom:Math.round(r.bottom), taW:Math.round(r.width), vh:innerHeight, feedMsgs:document.body.innerText.split('I could not match').length-1};});
  const t0 = Date.now();
  for (let i=1;i<=105;i++) {
    await ta.fill('hello '+i); await ta.press('Enter');
    await page.waitForFunction(()=>!document.querySelector('textarea').readOnly, null, { timeout: 15000 }).catch(()=>{});
    await sleep(60);
    if (i===1 || i===50 || i===105) console.log(`after ${i}:`, JSON.stringify(await bar()), `${((Date.now()-t0)/1000).toFixed(0)}s`);
  }
  await page.screenshot({ path: SHOTS + '/_p12-105msgs.png' });
  await browser.close();
})().catch(e => { console.error('FAIL', e.message.slice(0,300)); process.exit(1); });
