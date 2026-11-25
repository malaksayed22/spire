import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

import type { PersonaId } from './api-helpers';

const PERSONA_LABEL: Record<PersonaId, string> = {
  ceo: 'Maya Chen, Chief Executive Officer',
  cfo: 'Omar Haddad, Chief Financial Officer',
  it: 'Lina Park, IT Operations Lead',
};

const FIRST_NAME: Record<PersonaId, string> = { ceo: 'Maya', cfo: 'Omar', it: 'Lina' };

const accountMenuButton = (page: Page) => page.getByRole('button', { name: /^Account menu/ });

/** There is no sign-in page: the app opens as the default persona, and the account menu switches to another. */
const signIn = async (page: Page, personaId: PersonaId) => {
  await page.goto('/');
  await expect(messageBox(page)).toBeVisible();
  const account = accountMenuButton(page);
  if ((await account.getAttribute('aria-label'))?.includes(FIRST_NAME[personaId])) return;

  await account.click();
  await page.getByRole('menuitem', { name: 'Switch demo identity' }).click();
  await page.getByRole('menuitemradio', { name: PERSONA_LABEL[personaId] }).click();
  await expect(account).toHaveAttribute('aria-label', new RegExp(FIRST_NAME[personaId]));
  await expect(messageBox(page)).toBeVisible();
};

/** A combobox while the command palette is open and a textbox otherwise, so it is found by its label. */
const messageBox = (page: Page) => page.getByLabel('Message Spire');

const approvalDialog = (page: Page) => page.getByRole('alertdialog');

test.describe('UI-00 no sign-in page', () => {
  test('opens straight into the playground as the default persona', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { name: /^(Morning|Afternoon|Evening), Omar/ })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/');
    await expect(page.getByLabel('Password')).toHaveCount(0);
  });

  test('has no sign-out entry in the account menu or settings', async ({ page }) => {
    await signIn(page, 'cfo');
    await accountMenuButton(page).click();
    await expect(page.getByRole('menuitem', { name: 'Switch demo identity' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Sign out' })).toHaveCount(0);
    await page.keyboard.press('Escape');

    await page.goto('/settings');

    await expect(page.getByText('Chief Financial Officer', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
  });

  test('a session the server no longer knows is replaced without asking', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('spire.token', 'not-a-real-token'));

    await page.goto('/');

    await expect(messageBox(page)).toBeVisible();
    await expect(page.getByRole('heading', { name: /^(Morning|Afternoon|Evening), Omar/ })).toBeVisible();
  });

  test('the old /login address leads nowhere special', async ({ page }) => {
    await page.goto('/login');

    await expect(page.getByLabel('Password')).toHaveCount(0);
    await expect(page.getByRole('radio')).toHaveCount(0);
  });
});

/** How far the bottom of the message box may sit above the bottom of the window (the hint line lives below it). */
const BAR_BOTTOM_ALLOWANCE = 130;

const barBottomGap = async (page: Page): Promise<number> => {
  const box = await messageBox(page).boundingBox();
  if (!box) throw new Error('the message box has no layout');
  return page.viewportSize()!.height - (box.y + box.height);
};

test.describe('UI-04 playground follows the design principles', () => {
  test('the command bar is pinned to the bottom of the plane, with the suggestions as chips just above it', async ({ page }) => {
    await signIn(page, 'cfo');
    const chips = page.getByRole('group', { name: 'Suggested prompts' }).getByRole('button');
    await expect(chips).toHaveCount(3);

    const inputBox = await messageBox(page).boundingBox();
    const rowBox = await page.getByRole('group', { name: 'Suggested prompts' }).boundingBox();
    expect(await barBottomGap(page)).toBeLessThan(BAR_BOTTOM_ALLOWANCE);
    // The chips may wrap onto two lines; as a block they end just above the bar.
    expect(inputBox && rowBox && rowBox.y + rowBox.height <= inputBox.y && inputBox.y - (rowBox.y + rowBox.height) < 40).toBe(true);
  });

  test('the command bar spans the centre column rather than a narrow card', async ({ page }) => {
    await signIn(page, 'cfo');

    const left = await page.getByRole('complementary', { name: 'Context and discovery plane' }).boundingBox();
    const right = await page.getByRole('complementary', { name: 'Control and audit plane' }).boundingBox();
    const row = await page.getByRole('group', { name: 'Suggested prompts' }).boundingBox();
    const input = await messageBox(page).boundingBox();
    if (!left || !right || !row || !input) throw new Error('a plane or the command bar has no layout');

    const centreWidth = right.x - (left.x + left.width);
    expect(row.width).toBeGreaterThan(centreWidth * 0.9);
    // The text field ends where the bar ends: the bar's own width is the chip row's width.
    expect(Math.abs(input.x + input.width - (row.x + row.width))).toBeLessThan(2);
  });

  test('the greeting is set in the sans-serif used for conversation', async ({ page }) => {
    await signIn(page, 'cfo');

    const family = await page.getByRole('heading', { name: /^(Morning|Afternoon|Evening), Omar/ }).evaluate((node) => {
      const text = node.querySelector('div') ?? node;
      return getComputedStyle(text).fontFamily;
    });

    expect(family).toMatch(/Inter/);
    expect(family).not.toMatch(/Instrument/);
  });

  test('a suggestion sends its prompt, and the bar stays at the bottom afterwards', async ({ page }) => {
    await signIn(page, 'cfo');

    await page.getByRole('button', { name: 'What is our laptop refresh policy?' }).click();

    await expect(page).toHaveURL(/\/session\//);
    await expect(page.getByText('What is our laptop refresh policy?').first()).toBeVisible();
    expect(await barBottomGap(page)).toBeLessThan(BAR_BOTTOM_ALLOWANCE);
  });

  test('fits a phone-width window without sideways scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await signIn(page, 'cfo');

    const inputBox = await messageBox(page).boundingBox();
    expect(inputBox && inputBox.x >= 0 && inputBox.x + inputBox.width <= 375).toBe(true);
    expect(await barBottomGap(page)).toBeLessThan(BAR_BOTTOM_ALLOWANCE);
    await expect(page.getByRole('button', { name: 'Cross-reference our physical MacBook inventory against Q3 vendor invoices and show discrepancies' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  });
});

const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Context and discovery plane' });

const RAIL_WIDTH = 80;

/** The rail is 80px wide including the plane's own 1px border, so the plane measures 79 or 80. */
const expectRail = async (pane: Locator) => {
  await expect.poll(async () => (await pane.boundingBox())?.width ?? 0).toBeLessThanOrEqual(RAIL_WIDTH);
  expect((await pane.boundingBox())?.width ?? 0).toBeGreaterThan(RAIL_WIDTH - 4);
};

test.describe('UI-05 sidebar, open and collapsed', () => {
  test('open: brand header, role menu, session memory, and the persona and mode at the foot', async ({ page }) => {
    await signIn(page, 'cfo');
    const pane = sidebar(page);

    await expect(pane.getByRole('heading', { name: 'Spire' })).toBeVisible();
    await expect(pane.getByRole('button', { name: 'Collapse sidebar' })).toBeVisible();
    for (const name of ['Playground', 'Workspaces', 'Decisions', 'Agent Studio', 'CapEx Approvals']) {
      await expect(pane.getByRole('link', { name })).toBeVisible();
    }
    await expect(pane.getByRole('link', { name: 'Playground' })).toHaveAttribute('aria-current', 'page');
    await expect(pane.getByText('Session Memory')).toBeVisible();

    const paneBox = await pane.boundingBox();
    const persona = await pane.getByRole('button', { name: /^Omar Haddad.*Switch demo identity/ }).boundingBox();
    const mode = await pane.getByRole('switch', { name: 'Executing mode' }).boundingBox();
    const nav = await pane.getByRole('navigation', { name: 'Main navigation' }).boundingBox();
    if (!paneBox || !persona || !mode || !nav) throw new Error('a sidebar part has no layout');
    expect(persona.y + persona.height).toBeGreaterThan(paneBox.y + paneBox.height - 40);
    expect(mode.y).toBeLessThan(persona.y);
    expect(nav.y + nav.height).toBeLessThan(mode.y);
  });

  test('collapsing leaves a narrow rail of icons over labels, and expanding restores the full sidebar', async ({ page }) => {
    await signIn(page, 'cfo');
    const pane = sidebar(page);
    const openWidth = (await pane.boundingBox())?.width ?? 0;
    expect(openWidth).toBeGreaterThan(240);

    await pane.getByRole('button', { name: 'Collapse sidebar' }).click();

    await expectRail(pane);
    await expect(pane.getByRole('button', { name: 'Expand sidebar' })).toBeVisible();
    await expect(pane.getByText('Session Memory')).toHaveCount(0);
    for (const name of ['Playground', 'Workspaces', 'Decisions', 'Agent Studio', 'CapEx Approvals']) {
      await expect(pane.getByRole('link', { name })).toBeVisible();
    }
    await expect(pane.getByRole('link', { name: 'Playground' })).toHaveAttribute('aria-current', 'page');
    await expect(pane.getByRole('switch', { name: 'Executing mode' })).toBeVisible();

    await pane.getByRole('button', { name: 'Expand sidebar' }).click();

    await expect.poll(async () => (await pane.boundingBox())?.width ?? 0).toBeGreaterThan(240);
    await expect(pane.getByText('Session Memory')).toBeVisible();
  });

  test('no rail label is cut off', async ({ page }) => {
    await signIn(page, 'cfo');
    await sidebar(page).getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect(sidebar(page).getByRole('button', { name: 'Expand sidebar' })).toBeVisible();

    const clipped = await sidebar(page)
      .getByRole('navigation', { name: 'Main navigation' })
      .evaluate((nav) =>
        [...nav.querySelectorAll('[role="link"]')]
          .map((link) => {
            const text = [...link.querySelectorAll('div[dir="auto"]')].pop();
            return text && text.scrollWidth > text.clientWidth ? text.textContent : null;
          })
          .filter(Boolean),
      );

    expect(clipped).toEqual([]);
  });

  test('the top bar button and the rail avatar also work the sidebar', async ({ page }) => {
    await signIn(page, 'cfo');
    const pane = sidebar(page);

    await page.getByRole('button', { name: 'Toggle left rail' }).click();
    await expectRail(pane);

    await pane.getByRole('button', { name: /Expand the sidebar to switch demo identity/ }).click();
    await expect.poll(async () => (await pane.boundingBox())?.width ?? 0).toBeGreaterThan(240);
  });

  test('the persona card at the foot opens upwards and switches identity', async ({ page }) => {
    await signIn(page, 'cfo');
    const pane = sidebar(page);
    const card = pane.getByRole('button', { name: /^Omar Haddad.*Switch demo identity/ });

    await card.click();
    const option = pane.getByRole('button', { name: /^Switch to Lina Park/ });
    await expect(option).toBeVisible();
    const cardBox = await card.boundingBox();
    const optionBox = await option.boundingBox();
    expect(cardBox && optionBox && optionBox.y < cardBox.y).toBe(true);

    await option.click();

    await expect(page.getByRole('heading', { name: /^(Morning|Afternoon|Evening), Lina/ })).toBeVisible();
  });

  test('on a phone the sidebar is a slide-over with the full layout and no collapse chevron', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await signIn(page, 'cfo');

    await page.getByRole('button', { name: 'Open navigation' }).click();

    const pane = sidebar(page);
    await expect(pane.getByRole('heading', { name: 'Spire' })).toBeVisible();
    await expect(pane.getByRole('link', { name: 'CapEx Approvals' })).toBeVisible();
    await expect(pane.getByRole('button', { name: 'Collapse sidebar' })).toHaveCount(0);
  });
});

test.describe('UI-01 command palette opens from the top bar', () => {
  test('puts a slash in the message box, focuses it and lists the commands', async ({ page }) => {
    await signIn(page, 'cfo');

    await page.getByRole('button', { name: 'Open templates and commands' }).click();

    await expect(messageBox(page)).toHaveValue('/');
    await expect(messageBox(page)).toBeFocused();
    await expect(page.getByText('Reconcile invoices')).toBeVisible();
  });

  test('opens again after the palette was dismissed', async ({ page }) => {
    await signIn(page, 'cfo');
    const open = page.getByRole('button', { name: 'Open templates and commands' });

    await open.click();
    await expect(messageBox(page)).toHaveValue('/');
    await messageBox(page).fill('');
    await open.click();

    await expect(messageBox(page)).toHaveValue('/');
    await expect(messageBox(page)).toBeFocused();
  });
});

test.describe('UI-02 approval dialog', () => {
  const requestLeave = async (page: Page) => {
    await signIn(page, 'cfo');
    await messageBox(page).fill('I want to book time off around the long weekend');
    await messageBox(page).press('Enter');
  };

  test('opens by itself, traps the page behind it, and Escape returns focus to Review', async ({ page }) => {
    await requestLeave(page);

    const dialog = approvalDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await expect(page.locator('#root')).toHaveAttribute('inert', '');

    await page.keyboard.press('Escape');

    await expect(dialog).toBeHidden();
    await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
    await expect(page.getByRole('button', { name: 'Review' })).toBeFocused();
  });

  test('Review reopens the dialog after it was cancelled', async ({ page }) => {
    await requestLeave(page);
    await expect(approvalDialog(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(approvalDialog(page)).toBeHidden();

    await page.getByRole('button', { name: 'Review' }).click();

    await expect(approvalDialog(page)).toBeVisible();
  });

  test('cancelling sends nothing to the system of record', async ({ page }) => {
    const writes: string[] = [];
    page.on('request', (request) => {
      if (/\/api\/actions\/[^/]+\/execute/.test(request.url())) writes.push(request.url());
    });
    await requestLeave(page);
    await expect(approvalDialog(page)).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(approvalDialog(page)).toBeHidden();

    expect(writes).toEqual([]);
  });
});

test.describe('UI-03 page data loading', () => {
  test('CapEx loads its requests for the CFO', async ({ page }) => {
    await signIn(page, 'cfo');

    await page.goto('/capex');

    await expect(page.getByRole('heading', { name: 'CapEx Approvals' })).toBeVisible();
    await expect(page.getByText('CAPEX-2041')).toBeVisible();
  });

  test('a failed load shows the error state and Retry loads the data', async ({ page }) => {
    await signIn(page, 'cfo');
    let failures = 1;
    await page.route('**/api/capex', async (route) => {
      if (failures > 0) {
        failures -= 1;
        await route.abort('failed');
        return;
      }
      await route.continue();
    });

    await page.goto('/capex');
    await expect(page.getByText('The server could not be reached', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Retry' }).click();

    await expect(page.getByText('CAPEX-2041')).toBeVisible();
    await expect(page.getByText('The server could not be reached', { exact: true })).toBeHidden();
  });

  test('switching identity on a data page does not keep the previous persona\'s rows', async ({ page }) => {
    await signIn(page, 'it');
    await page.goto('/fleet');
    await expect(page.getByText('sv-ruh-01')).toBeVisible();

    await page.getByRole('button', { name: /^Account menu/ }).click();
    await page.getByRole('menuitem', { name: 'Switch demo identity' }).click();
    await page.getByRole('menuitemradio', { name: PERSONA_LABEL.ceo }).click();

    await expect(page.getByRole('heading', { name: /^Evening, Maya/ })).toBeVisible();
    await expect(page.getByText('sv-ruh-01')).toBeHidden();
  });

  test('Fleet loads for IT', async ({ page }) => {
    await signIn(page, 'it');

    await page.goto('/fleet');

    await expect(page.getByRole('heading', { name: 'Fleet Management' })).toBeVisible();
    await expect(page.getByText('sv-ruh-01')).toBeVisible();
  });
});
