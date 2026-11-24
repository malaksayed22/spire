const { launch, BASE, SHOTS } = require('./lib');
const sleep = ms => new Promise(r=>setTimeout(r,ms));
(async () => {
  const { browser, page } = await launch(1440, 900);
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 120000 }); await sleep(1200);
  await page.getByRole('button', { name: /Switch demo id/i }).click();
  await page.getByRole('button', { name: /Switch to Omar Haddad/i }).click(); await sleep(600);
  const ta = page.locator('textarea').first();
  await ta.fill('Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies'); await ta.press('Enter'); await sleep(6500);
  const r = await page.evaluate(() => {
    const parse = c => c.match(/[\d.]+/g).map(Number);
    const lum = ([r,g,b]) => { const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)}; return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b); };
    const bgOf = el => { while (el) { const c=getComputedStyle(el).backgroundColor; const p=parse(c); if (c!=='rgba(0, 0, 0, 0)' && (p[3]===undefined||p[3]>0.9)) return p.slice(0,3); el=el.parentElement; } return [15,23,42]; };
    const contrast = el => { const fg=parse(getComputedStyle(el).color).slice(0,3), bg=bgOf(el); const a=lum(fg)+0.05,b=lum(bg)+0.05; return +(Math.max(a,b)/Math.min(a,b)).toFixed(2); };
    const leaf = [...document.querySelectorAll('*')].filter(e=>e.children.length===0 && (e.innerText||'').trim());
    const pick = (re) => leaf.filter(e=>re.test(e.innerText.trim())).slice(0,3).map(e=>({t:e.innerText.trim().slice(0,22), mono:/JetBrains/.test(getComputedStyle(e).fontFamily), font:getComputedStyle(e).fontFamily.slice(0,40)}));
    const mono = e=>/JetBrains/.test(getComputedStyle(e).fontFamily);
    const out = {
      currency: pick(/^\$[\d,]+$/), invoiceIds: pick(/^INV-/), adt: pick(/ADT-\d+/), ledgerTime: pick(/^\[\d\d:\d\d:\d\d\]/),
      plainNumbersInTable: pick(/^-?\d{1,3}$/), statusCell: pick(/^(Short|Matched|Surplus)/), prose: pick(/^Compared 6/),
    };
    // lowest contrast among visible text
    const rows = leaf.map(e=>({t:e.innerText.trim().slice(0,28), c:contrast(e), col:getComputedStyle(e).color, bg:bgOf(e).join(',')})).sort((a,b)=>a.c-b.c).slice(0,6);
    out.lowestContrast = rows;
    // backgrounds of surfaces
    const bgs = {}; document.querySelectorAll('*').forEach(e=>{const c=getComputedStyle(e).backgroundColor; if(c!=='rgba(0, 0, 0, 0)') bgs[c]=(bgs[c]||0)+1;}); out.backgrounds = bgs;
    // shadows
    const sh = new Set(); document.querySelectorAll('*').forEach(e=>{const s=getComputedStyle(e).boxShadow; if(s&&s!=='none') sh.add(s);}); out.shadows=[...sh];
    // accent usages computed
    const acc = [...document.querySelectorAll('*')].filter(e=>['rgb(79, 70, 229)','rgb(129, 140, 248)','rgb(165, 180, 252)'].some(c=>{const s=getComputedStyle(e); return s.backgroundColor===c||s.color===c||s.borderTopColor===c||s.outlineColor===c;})).map(e=>(e.getAttribute('aria-label')||e.innerText||e.tagName).slice(0,30));
    out.accentElements = acc.slice(0,12);
    out.userSelect = getComputedStyle(document.querySelector('[dir=auto]')||document.body).userSelect;
    out.msgUserSelect = (()=>{const e=leaf.find(x=>/^Compared 6/.test(x.innerText)); return e?getComputedStyle(e).userSelect:null;})();
    return out;
  });
  console.log(JSON.stringify({backgrounds:r.backgrounds, shadows:r.shadows, accentElements:r.accentElements, userSelect:r.userSelect, msgUserSelect:r.msgUserSelect}));
  await page.screenshot({ path: SHOTS + '/_p9-cfo.png' });
  await browser.close();
})().catch(e => { console.error('FAIL', e.message.slice(0,300)); process.exit(1); });
