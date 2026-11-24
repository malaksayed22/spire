// UI-C: measured visual rules. Hover/focus surface steps, focus ring contrast, tap targets at 375, shadows,
// text contrast across the centre pane, accent usage, mono on IDs/MACs/code/correlation ids, overflow at 375/768/1280.
const { launch, login, waitHome, send } = require('./uiC-env');
const path = require('path');
const SHOTS = path.resolve(__dirname, '../phase2-shots');

const lum = ([r, g, b]) => {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const rgb = (css) => (css.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const INSTALL = `
  window.__bg = (el) => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c; } return 'rgb(15, 23, 42)'; };
`;

const bgOf = (loc) => loc.evaluate((e) => window.__bg(e));

async function surfaceSteps(page, name, loc, keyboardFocus) {
  await page.mouse.move(2, 2);
  await page.waitForTimeout(80);
  const rest = await bgOf(loc);
  await loc.hover();
  await page.waitForTimeout(120);
  const hover = await bgOf(loc);
  await page.mouse.move(2, 2);
  await loc.focus();
  await page.waitForTimeout(120);
  const focus = await bgOf(loc);
  const ring = await loc.evaluate((e) => { const s = getComputedStyle(e); return `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`; });
  await loc.evaluate((e) => e.blur());
  const l = (c) => lum(rgb(c)).toFixed(4);
  console.log(`  ${name.padEnd(34)} rest ${rest} (${l(rest)}) -> hover ${hover} (${l(hover)}) -> focus ${focus} (${l(focus)}) | ring: ${ring} | hover lighter: ${lum(rgb(hover)) > lum(rgb(rest))} | focus lighter than hover: ${lum(rgb(focus)) > lum(rgb(hover))}`);
}

(async () => {
  // ---------- desktop state: table + chart answer, then failure
  const { browser, page } = await launch(1440, 900);
  await page.addInitScript(INSTALL);
  await login(page, 'cfo');
  await waitHome(page);
  await send(page, 'Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies');
  await page.getByRole('figure').first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(800);

  console.log('SURFACE STEPS (hover lighter than rest, focus lighter again):');
  await surfaceSteps(page, 'Button primary (credit note)', page.getByRole('button', { name: /Request credit note/ }));
  await surfaceSteps(page, 'Chip (follow-up)', page.getByRole('group', { name: 'Suggested prompts' }).getByRole('button').first());
  await surfaceSteps(page, 'IconButton (Browse commands)', page.getByRole('button', { name: 'Browse commands' }));
  await surfaceSteps(page, 'Table header sort button', page.getByRole('button', { name: 'Sort by Vendor' }));
  await surfaceSteps(page, 'Evidence figure (currency cell)', page.getByRole('table').first().getByRole('button', { name: /^Show evidence for/ }).first());
  await surfaceSteps(page, 'Composer field (textarea)', page.getByLabel('Message Spire').first());

  // focus ring contrast for inputs
  const ta = page.getByLabel('Message Spire').first();
  await ta.focus();
  const taRing = await ta.evaluate((e) => { const s = getComputedStyle(e); return { style: s.outlineStyle, width: s.outlineWidth, color: s.outlineColor, bg: window.__bg(e.parentElement.parentElement.parentElement) }; });
  console.log(`FOCUS RING composer textarea: ${taRing.style} ${taRing.width} ${taRing.color} vs page ${taRing.bg} = ${ratio(rgb(taRing.color), rgb(taRing.bg)).toFixed(2)}:1`);
  const search = page.getByPlaceholder(/Search/).first();
  if (await search.count()) {
    await search.focus();
    const sr = await search.evaluate((e) => { const s = getComputedStyle(e); return { style: s.outlineStyle, width: s.outlineWidth, color: s.outlineColor, bg: window.__bg(e) }; });
    console.log(`FOCUS RING search input (UI-A): ${sr.style} ${sr.width} ${sr.color} vs ${sr.bg} = ${ratio(rgb(sr.color), rgb(sr.bg)).toFixed(2)}:1`);
  }

  // text contrast of every text element in the centre pane
  const rows = await page.evaluate(() => {
    const out = [];
    const pane = document.querySelector('textarea').closest('div[style*="flex"]');
    const root = document.querySelector('[role=region]') ? document.body : document.body;
    for (const el of root.querySelectorAll('div[dir=auto], span[dir=auto]')) {
      if (!el.textContent.trim() || el.children.length > 0 && el.querySelector('div[dir=auto]')) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || r.left < 259 || r.right > 1095) continue;
      if (el.closest('[aria-disabled=true]')) continue;
      const cs = getComputedStyle(el);
      if (Number(cs.opacity) < 1) continue;
      out.push({ text: el.textContent.trim().slice(0, 28), fg: cs.color, bg: window.__bg(el), family: cs.fontFamily.split(',')[0].replace(/"/g, '') });
    }
    return out;
  });
  const bad = rows.filter((r) => ratio(rgb(r.fg), rgb(r.bg)) < 4.5);
  const min = rows.reduce((m, r) => Math.min(m, ratio(rgb(r.fg), rgb(r.bg))), 99);
  console.log(`TEXT CONTRAST centre pane: ${rows.length} text elements, min ${min.toFixed(2)}:1, below 4.5: ${bad.length}`, JSON.stringify(bad.slice(0, 5)));

  // shadows
  const shadows = await page.evaluate(() => {
    const seen = {};
    for (const el of document.querySelectorAll('*')) {
      const s = getComputedStyle(el);
      for (const k of ['boxShadow', 'textShadow']) if (s[k] && s[k] !== 'none') seen[`${k}: ${s[k]}`] = (seen[`${k}: ${s[k]}`] || 0) + 1;
    }
    return seen;
  });
  console.log('SHADOWS in the DOM (answer screen):', JSON.stringify(shadows));

  // accent usage
  const accent = await page.evaluate(() => {
    const out = {};
    for (const el of document.querySelectorAll('*')) {
      const s = getComputedStyle(el);
      for (const k of ['backgroundColor', 'color', 'borderTopColor', 'outlineColor']) {
        if (['rgb(79, 70, 229)', 'rgb(90, 82, 232)', 'rgb(98, 89, 236)', 'rgb(67, 56, 202)'].includes(s[k]) && (k !== 'borderTopColor' || s.borderTopWidth !== '0px')) {
          const key = `${k} on ${el.getAttribute('role') || el.tagName} "${(el.getAttribute('aria-label') || el.textContent || '').slice(0, 30)}"`;
          out[key] = (out[key] || 0) + 1;
        }
      }
    }
    return out;
  });
  console.log('ACCENT usage in centre + panes (answer screen):', JSON.stringify(accent));

  // mono on ids
  const monos = await page.evaluate(() => {
    const fam = (el) => getComputedStyle(el).fontFamily.split(',')[0].replace(/"/g, '');
    const t = document.querySelector('[role=table]');
    const idx = (l) => [...t.querySelectorAll('[role=columnheader]')].findIndex((h) => h.textContent.includes(l));
    const first = (l) => { const c = t.querySelectorAll('[role=row]')[1].querySelectorAll('[role=cell]')[idx(l)]; const leaf = [...c.querySelectorAll('div')].reverse().find((d) => d.children.length === 0 && d.textContent.trim()); return `${leaf.textContent} -> ${fam(leaf)}`; };
    return { invoiceId: first('Invoice'), exposure: first('Exposure'), counted: first('Counted') };
  });
  console.log('MONO check (invoice table):', JSON.stringify(monos));
  await page.screenshot({ path: path.join(SHOTS, 'UI-C-invoices-1440.png') });

  // failure card + code block
  await page.route('**/api/agent/run', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'internal_error', message: 'boom', correlationId: 'COR-7A1C9E02' } }) }));
  await send(page, 'This will fail');
  await page.getByText('Retry', { exact: true }).waitFor({ timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(600);
  const failure = await page.evaluate(() => {
    const fam = (el) => getComputedStyle(el).fontFamily.split(',')[0].replace(/"/g, '');
    const id = [...document.querySelectorAll('div[dir=auto]')].find((d) => /^(COR|ERR|CLIENT)-/i.test(d.textContent.trim()) || /^[A-Z]+-[0-9A-F]{6,}$/.test(d.textContent.trim()));
    return { text: document.body.innerText.includes('Something did not work'), corr: id ? `${id.textContent} -> ${fam(id)}` : null, undefinedText: /undefined|\[object Object\]/.test(document.body.innerText) };
  });
  console.log('FAILURE card:', JSON.stringify(failure));
  await page.screenshot({ path: path.join(SHOTS, 'UI-C-failure-1440.png') });
  await browser.close();

  // ---------- code block fonts + highlighting (approval payload)
  {
    const { browser, page } = await launch(1440, 900);
    await login(page, 'cfo');
    await waitHome(page);
    await send(page, 'I want to book time off around the long weekend');
    await page.getByRole('alertdialog').waitFor({ timeout: 30000 });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Show request payload' }).click();
    await page.waitForTimeout(300);
    const code = await page.getByLabel('Request payload', { exact: true }).first().evaluate((el) => {
      const spans = [...el.querySelectorAll('div[dir=auto], span')].filter((s) => s.children.length === 0 && s.textContent.trim());
      const colours = new Set(spans.map((s) => getComputedStyle(s).color));
      return { family: getComputedStyle(spans[0]).fontFamily.split(',')[0], distinctTokenColours: colours.size, sample: [...colours].slice(0, 6) };
    });
    console.log('CODE BLOCK (payload disclosure in approval card):', JSON.stringify(code));
    await page.screenshot({ path: path.join(SHOTS, 'UI-C-payload-codeblock-1440.png') });
    await browser.close();
  }

  // ---------- overflow + tap targets
  for (const [w, h] of [[375, 812], [768, 1024], [1280, 800]]) {
    const { browser, page } = await launch(w, h);
    await page.addInitScript(INSTALL);
    await login(page, 'cfo');
    await waitHome(page);
    const empty = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    await send(page, 'Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies');
    await page.getByRole('figure').first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(800);
    const after = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    const small = await page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('button, [role=button], input, textarea, [role=option]')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.bottom < 0 || r.top > innerHeight && false) continue;
        if (r.width < 44 || r.height < 44) out.push(`${el.getAttribute('aria-label') || el.placeholder || el.tagName}:${Math.round(r.width)}x${Math.round(r.height)}`);
      }
      return out;
    });
    console.log(`${w}x${h}: scrollWidth/clientWidth empty ${JSON.stringify(empty)} answer ${JSON.stringify(after)}; controls under 44x44 (${small.length}): ${JSON.stringify(small)}`);
    await page.screenshot({ path: path.join(SHOTS, `UI-C-invoices-${w}.png`) });
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
