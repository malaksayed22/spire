import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { DEMO_PASSWORD } from './api-helpers';
import type { PersonaId } from './api-helpers';

const PERSONA_LABEL: Record<PersonaId, string> = {
  ceo: 'Maya Chen, Chief Executive Officer',
  cfo: 'Omar Haddad, Chief Financial Officer',
  it: 'Lina Park, IT Operations Lead',
};

const signIn = async (page: Page, personaId: PersonaId) => {
  await page.goto('/login');
  await page.getByRole('radio', { name: PERSONA_LABEL[personaId] }).click();
  await page.getByRole('textbox', { name: 'Password' }).fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(messageBox(page)).toBeVisible();
};

/** A combobox while the command palette is open and a textbox otherwise, so it is found by its label. */
const messageBox = (page: Page) => page.getByLabel('Message Spire');

const approvalDialog = (page: Page) => page.getByRole('alertdialog');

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
