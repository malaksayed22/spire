// Destructive approval password, approval state restored after reload, persona switch, mode toggle,
// server-side search, stale token, unknown route, blocked storage, login errors.
const { launch, login, waitHome, send, BASE, API } = require('./lib');

const SHOTS = __dirname;

(async () => {
  // ---- login errors + login screen ----
  {
    const { browser, page } = await launch();
    await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
    console.log('LOGIN title:', await page.title(), '| radios:', await page.getByRole('radio').count(), '| password labelled:', await page.getByLabel('Password', { exact: true }).count(), '| hint shown:', await page.getByText('spire-demo').count() > 0);
    await page.screenshot({ path: SHOTS + '/_login.png' });
    await login(page, 'cfo', 'wrong-password');
    await page.getByText('That password is not correct for this account.').waitFor({ timeout: 15000 });
    console.log('WRONG PASSWORD: stays on', page.url(), '| inline error shown | token stored =', await page.evaluate(() => localStorage.getItem('spire.token')));
    await page.getByLabel('Password', { exact: true }).fill('spire-demo');
    await page.getByLabel('Password', { exact: true }).press('Enter');
    await waitHome(page);
    console.log('KEYBOARD SUBMIT (Enter in password field): ->', page.url());
    await browser.close();
  }

  // ---- IT: destructive approval ----
  {
    const { browser, page } = await launch();
    await login(page, 'it');
    await waitHome(page);
    const gate = [];
    page.on('response', (r) => { const m = /\/actions\/([^/]+)\/(challenge|execute|decline)$/.exec(r.url()); if (m) gate.push(`${m[2]} ${r.status()}`); });
    await send(page, 'Delete the user account for Jordan');
    // The agent asks which Jordan (disambiguation); choosing an option sends a directive, not a new prompt.
    const option = page.getByRole('button', { name: /Jordan Alvarez/ });
    await option.waitFor({ timeout: 30000 });
    let directiveBody = null;
    page.on('request', (r) => { if (r.url().endsWith('/api/agent/run')) directiveBody = r.postData(); });
    await option.click();
    const pw = page.getByLabel('Confirm your password');
    await pw.waitFor({ timeout: 30000 });
    console.log('DISAMBIGUATION choice request: directive =', JSON.stringify(JSON.parse(directiveBody).directive), '| prompt =', JSON.parse(directiveBody).prompt);
    const confirm = page.getByRole('button', { name: 'Delete account', exact: true });
    console.log('DESTRUCTIVE card: confirm disabled until password typed =', await confirm.isDisabled());
    await pw.fill('not-my-password');
    await confirm.click();
    await page.getByText('That password is not correct. Nothing was changed.').waitFor({ timeout: 15000 });
    console.log('WRONG CONFIRM PASSWORD: inline error shown, card still pending; gate =', JSON.stringify(gate));
    await pw.fill('spire-demo');
    await confirm.click();
    await page.getByText(/Committed ·/).waitFor({ timeout: 20000 });
    console.log('RIGHT PASSWORD: committed; gate =', JSON.stringify(gate));
    await page.waitForTimeout(1500);

    // reload: approval state, steps and blocks restored from the server
    const url = page.url();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText(/Committed ·/).waitFor({ timeout: 30000 });
    console.log('RELOAD restores approval state:', await page.getByText(/Committed ·/).innerText(), '|', url.replace(BASE, ''));
    console.log('RELOAD steps in right pane:', JSON.stringify((await page.locator('body').innerText()).split('\n').filter((l) => /^(Parsing intent|Done|Approved)$/.test(l)).slice(0, 4)));

    // search is server-side
    const searches = [];
    page.on('request', (r) => { if (r.url().includes('/api/conversations?q=')) searches.push(decodeURIComponent(r.url().split('?q=')[1])); });
    await page.getByLabel('Search sessions').fill('jordan');
    await page.waitForTimeout(1200);
    console.log('SEARCH requests to server:', JSON.stringify(searches), '| result rows:', await page.getByRole('button', { name: /Delete the user account/ }).count());

    // persona switch from the card
    await page.getByRole('button', { name: /Switch demo identity/ }).click();
    await page.getByRole('button', { name: /Switch to Maya Chen/ }).click();
    await page.getByText('Mode: Read-only').waitFor({ timeout: 20000 });
    await page.waitForURL(BASE + '/', { timeout: 20000 });
    const text = await page.locator('body').innerText();
    console.log('SWITCH to ceo: url', page.url().replace(BASE, ''), '| greeting has Maya:', /Maya/.test(text), '| IT conversation hidden:', !/Delete the user account/.test(text), '| menu has Fleet:', /Fleet Management/.test(text));

    // mode toggle is a real switch
    const sw = page.getByRole('switch').first();
    console.log('MODE switch aria-checked:', await sw.getAttribute('aria-checked'), '| title:', (await sw.getAttribute('title')) || '(none)');
    await sw.click();
    await page.getByText('Mode: Executing').waitFor({ timeout: 10000 });
    console.log('MODE toggled -> aria-checked:', await sw.getAttribute('aria-checked'));
    await sw.click();
    await page.getByText('Mode: Read-only').waitFor({ timeout: 10000 });

    // unknown route + role-gate-free shell
    await page.goto(BASE + '/no-such-page', { waitUntil: 'domcontentloaded' });
    await page.getByText('Page not found').first().waitFor({ timeout: 20000 });
    console.log('UNKNOWN ROUTE: url', page.url().replace(BASE, ''), '| title:', await page.title(), '| home link:', await page.getByRole('link', { name: /Back to the Playground/ }).count());
    await browser.close();
  }

  // ---- stale token, blocked storage ----
  {
    const { browser, page } = await launch();
    await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.evaluate(() => localStorage.setItem('spire.token', 'stale-token-value'));
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/login', { timeout: 20000 });
    console.log('STALE TOKEN: / ->', page.url().replace(BASE, ''), '| token cleared:', await page.evaluate(() => localStorage.getItem('spire.token')));
    await browser.close();
  }
  {
    const { browser, ctx, page, logs } = await launch();
    await ctx.addInitScript(() => {
      const blocked = () => { throw new Error('storage blocked'); };
      Object.defineProperty(window, 'localStorage', { get: blocked });
      Object.defineProperty(window, 'sessionStorage', { get: blocked });
    });
    await login(page, 'cfo');
    await waitHome(page);
    console.log('BLOCKED STORAGE: signed in and usable at', page.url().replace(BASE, ''), '| page errors:', JSON.stringify(logs.filter((l) => l.startsWith('[pageerror]'))));
    await browser.close();
  }
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
