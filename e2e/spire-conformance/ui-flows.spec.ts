import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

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

test.describe('UI-04 playground suggestions', () => {
  test('sit under the message box as cards, and one sends its prompt', async ({ page }) => {
    await signIn(page, 'cfo');
    const cards = page.getByRole('group', { name: 'Suggested prompts' }).getByRole('button');
    await expect(cards).toHaveCount(3);

    const inputBox = await messageBox(page).boundingBox();
    const firstCard = await cards.first().boundingBox();
    expect(inputBox && firstCard && firstCard.y > inputBox.y + inputBox.height).toBe(true);

    await page.getByRole('button', { name: 'What is our laptop refresh policy?' }).click();

    await expect(page.getByText('What is our laptop refresh policy?').first()).toBeVisible();
    await expect(page).toHaveURL(/\/session\//);
  });

  test('stay inside the screen on a phone-width window', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await signIn(page, 'cfo');

    const cards = page.getByRole('group', { name: 'Suggested prompts' }).getByRole('button');
    await expect(cards).toHaveCount(3);
    for (const card of await cards.all()) {
      const box = await card.boundingBox();
      expect(box && box.x >= 0 && box.x + box.width <= 375).toBe(true);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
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
