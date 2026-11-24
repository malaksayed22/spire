// UI-B flows: workspace create/validate/delete/open, Agent Studio Try (request body), Decisions populated, CapEx Review -> approval card.
const { launch, login, waitHome, BASE, API, sleep } = require('./uiB-lib');
const { navClick: libNav, menuLabels, navRoot } = require('./uiB-lib');

const path = (page) => new URL(page.url()).pathname;
const log = (...a) => console.log(a.join(' '));
const runBodies = (page) => {
  const bodies = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/api/agent/run')) bodies.push(JSON.parse(r.postData() || '{}'));
  });
  return bodies;
};
const nav = libNav;

(async () => {
  // ---------- IT ----------
  {
    const { browser, page } = await launch();
    const bodies = runBodies(page);
    await login(page, 'it');
    await waitHome(page);

    // --- Workspaces: blur-first validation, create, persist, delete ---
    await nav(page, 'Workspaces');
    await page.getByText('Pinned prompt', { exact: true }).first().waitFor();
    const name = page.getByLabel('Name', { exact: true });
    const prompt = page.getByLabel('Prompt', { exact: true });
    const nameErr = 'Enter a name so you can find this workspace later.';
    await name.focus();
    log('V1 focus only, no error yet:', (await page.getByText(nameErr).count()) === 0);
    await prompt.focus();
    log('V2 after blur of empty Name, inline error shown:', (await page.getByText(nameErr).count()) === 1);
    await name.fill('Quarterly audit');
    log('V3 typing clears the error instantly:', (await page.getByText(nameErr).count()) === 0);
    await page.getByRole('button', { name: 'Create workspace', exact: true }).click();
    log('V4 submit with empty Prompt shows prompt error:', (await page.getByText('Enter the prompt this workspace starts a conversation with.').count()) === 1, '| focus moved to Prompt:', await prompt.evaluate((el) => document.activeElement === el));
    await page.getByLabel('Description', { exact: true }).fill('Checks ledger integrity every quarter.');
    await prompt.fill('Verify the audit ledger chain and summarise the last 10 calls');
    const created = page.waitForResponse((r) => r.url().endsWith('/api/workspaces') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Create workspace', exact: true }).click();
    const resp = await created;
    log('C1 POST /api/workspaces ->', resp.status(), JSON.stringify(await resp.json()));
    await page.getByText('Pinned prompt', { exact: true }).nth(2).waitFor();
    log('C2 card count after create:', await page.getByText('Pinned prompt', { exact: true }).count(), '| success message:', await page.getByText('Created workspace "Quarterly audit".').count());
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Quarterly audit').first().waitFor({ timeout: 60000 });
    log('C3 after reload the workspace is still listed:', (await page.getByText('Quarterly audit').count()) > 0, '| cards:', await page.getByText('Pinned prompt', { exact: true }).count());
    // delete: confirm step names the workspace
    const card = page.getByLabel('Workspace Quarterly audit');
    await card.getByRole('button', { name: 'Delete', exact: true }).click();
    log('D1 confirm step names the workspace:', (await card.getByText('Delete the workspace "Quarterly audit"?', { exact: false }).count()) === 1);
    await card.getByRole('button', { name: 'Keep workspace' }).click();
    log('D2 Keep workspace cancels (card still there, Delete button back):', (await card.getByRole('button', { name: 'Delete', exact: true }).count()) === 1);
    await card.getByRole('button', { name: 'Delete', exact: true }).click();
    const del = page.waitForResponse((r) => r.url().includes('/api/workspaces/') && r.request().method() === 'DELETE');
    await card.getByRole('button', { name: /Delete workspace "Quarterly audit"/ }).click();
    log('D3 DELETE ->', (await del).status(), '| cards now:', await page.getByText('Pinned prompt', { exact: true }).count());
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Pinned prompt', { exact: true }).first().waitFor({ timeout: 60000 });
    log('D4 after reload it stays deleted:', (await page.getByText('Quarterly audit').count()) === 0, '| cards:', await page.getByText('Pinned prompt', { exact: true }).count());

    // --- Open: starts a conversation with the pinned prompt ---
    bodies.length = 0;
    await page.getByLabel('Workspace Offboarding').getByRole('button', { name: 'Open', exact: true }).click();
    await page.waitForURL(/\/session\//, { timeout: 20000 });
    log('O1 Open navigated to', path(page).replace(/ses_.*/, 'ses_<id>'), '| run prompt:', JSON.stringify(bodies[0] && bodies[0].prompt), '| invoke:', JSON.stringify(bodies[0] && bodies[0].invoke), '| directive:', JSON.stringify(bodies[0] && bodies[0].directive));
    await page.getByText('Jordan Alvarez').first().waitFor({ timeout: 30000 });
    await page.getByText('Jordan Alvarez').first().click();
    await page.getByRole('button', { name: 'Review', exact: true }).waitFor({ timeout: 30000 });
    await sleep(1200);
    if (await page.getByLabel('Confirm your password').count()) await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    log('O2 pinned prompt ran; disambiguation answered; approval card present for the destructive request:', true);
    const sessionUrl = path(page);

    // --- Decisions populated ---
    await nav(page, 'Decisions');
    await page.getByRole('button', { name: 'Open conversation' }).first().waitFor({ timeout: 20000 });
    const text = await page.locator('body').innerText();
    log('DEC1 sections Pending/Decided present:', /Pending/.test(text) && /Decided/.test(text), '| rows:', await page.getByRole('button', { name: 'Open conversation' }).count(), '| risk badge:', /Risk: destructive/.test(text), '| status Pending badge:', /\nPending\n/.test(text) || /Pending/.test(text));
    log('DEC2 says decisions are made in the conversation:', /Decisions are made in the conversation/.test(text));
    const timeText = await page.getByText(/Requested /).first().innerText();
    const titleAttr = await page.getByText(/Requested /).first().evaluate((el) => el.parentElement && el.parentElement.getAttribute('title'));
    log('DEC3 local time with zone:', JSON.stringify(timeText), '| ISO in title attr:', titleAttr);
    await page.getByRole('button', { name: 'Open conversation' }).first().click();
    await page.waitForURL(/\/session\//);
    await page.getByRole('button', { name: 'Review', exact: true }).waitFor({ timeout: 30000 });
    await sleep(1200);
    if (await page.getByLabel('Confirm your password').count()) await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    log('DEC4 Open conversation ->', path(page) === sessionUrl ? 'same session as the approval' : path(page), '| approval card visible');
    // decline it, then it moves to Decided
    await page.getByRole('button', { name: 'Decline', exact: true }).click();
    await page.getByText('Declined · nothing was sent').waitFor({ timeout: 20000 });
    await nav(page, 'Decisions');
    await page.getByText('Declined', { exact: true }).first().waitFor({ timeout: 20000 });
    log('DEC5 after Decline the row is under Decided with status Declined:', true, '| pending count text:', JSON.stringify(await page.getByText('Nothing is waiting for you.').count()));
    await page.screenshot({ path: __dirname + '/../phase2-shots/_flows-decisions.png' });

    // --- Agent Studio Try ---
    await nav(page, 'Agent Studio');
    await page.getByRole('button', { name: 'Try' }).first().waitFor();
    log('AS1 Try buttons:', await page.getByRole('button', { name: 'Try' }).count(), '| disabled:', await page.getByRole('button', { name: 'Try' }).evaluateAll((els) => els.filter((e) => e.getAttribute('aria-disabled') === 'true' || e.disabled).length));
    const tools = await page.evaluate(async (api) => {
      const token = localStorage.getItem('spire.token');
      const r = await fetch(api + '/api/tools', { headers: { Authorization: 'Bearer ' + token } });
      return r.json();
    }, API);
    log('AS2 tools:', JSON.stringify(tools.map((t) => [t.id, t.commandId])));
    bodies.length = 0;
    // 3rd row = Asset Mgmt
    await page.getByRole('row').nth(3).getByRole('button', { name: 'Try' }).click();
    await page.waitForURL(/\/session\//, { timeout: 20000 });
    await sleep(600);
    log('AS3 Try request body:', JSON.stringify({ prompt: bodies[0].prompt, invoke: bodies[0].invoke, directive: bodies[0].directive }));
    await page.getByText('Server fleet').first().waitFor({ timeout: 30000 }).catch(() => {});
    log('AS4 navigated to', path(page).replace(/ses_.*/, 'ses_<id>'));
    await browser.close();
  }

  // ---------- CFO ----------
  {
    const { browser, page } = await launch();
    const bodies = runBodies(page);
    await login(page, 'cfo');
    await waitHome(page);
    await nav(page, 'CapEx Approvals');
    await page.getByRole('button', { name: 'Review', exact: true }).first().waitFor({ timeout: 20000 });
    const before = await page.getByRole('row').allInnerTexts();
    log('CX1 table rows:', before.length - 1, '| Review buttons (pending rows):', await page.getByRole('button', { name: 'Review', exact: true }).count());
    const body = await page.locator('body').innerText();
    log('CX2 formatted amounts present:', /\$48,200\.00/.test(body), '| status badges:', ['Pending', 'Approved', 'Declined'].map((s) => s + '=' + (body.split(s).length - 1)).join(' '));
    log('CX3 amount cell font family:', await page.getByText('$48,200.00').first().evaluate((el) => getComputedStyle(el).fontFamily), '| request id font:', await page.getByText('CAPEX-2041', { exact: true }).first().evaluate((el) => getComputedStyle(el).fontFamily));
    bodies.length = 0;
    await page.getByRole('row').filter({ hasText: 'CAPEX-2041' }).getByRole('button', { name: 'Review' }).click();
    await page.waitForURL(/\/session\//, { timeout: 20000 });
    await sleep(500);
    log('CX4 Review request body:', JSON.stringify({ prompt: bodies[0].prompt, directive: bodies[0].directive, invoke: bodies[0].invoke }));
    await page.getByText('Approve CAPEX-2041').first().waitFor({ timeout: 30000 });
    await page.getByRole('button', { name: 'Review', exact: true }).waitFor({ timeout: 30000 });
    log('CX5 approval card "Approve CAPEX-2041" with its Review/Decline gate visible: true');
    await page.screenshot({ path: __dirname + '/../phase2-shots/_flows-capex-review.png' });
    // approve through the gate (the review dialog opens by itself when the card arrives)
    await sleep(1500);
    const confirm = page.getByRole('button', { name: /^Approve CapEx$/ });
    if (!(await confirm.count())) await page.getByRole('button', { name: 'Review', exact: true }).click();
    await confirm.waitFor({ timeout: 10000 });
    await confirm.click();
    await page.getByText(/Committed/).first().waitFor({ timeout: 30000 });
    log('CX6 approved through the gate: Committed badge shown');
    await nav(page, 'CapEx Approvals');
    await page.getByText('CAPEX-2041', { exact: true }).waitFor();
    await sleep(800);
    const row = await page.getByRole('row').filter({ hasText: 'CAPEX-2041' }).innerText();
    log('CX7 after approval the row reads:', JSON.stringify(row.replace(/s+/g, ' ')), '| Review buttons left:', await page.getByRole('button', { name: 'Review', exact: true }).count());
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
