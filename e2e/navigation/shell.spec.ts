import type { Page } from '@playwright/test';

import { SEED, SEED_PASSWORD, STORAGE_STATE } from '../setup/accounts';
import {
  chooseAccountMenu,
  dialog,
  mainNav,
  openPage,
  signIn,
} from '../setup/helpers';
import { expect, test } from '../setup/test';

async function searchPages(page: Page, query: string) {
  await page.getByRole('button', { name: 'Search pages' }).click();
  const palette = dialog(page, 'Search pages');
  await palette
    .getByRole('textbox')
    .or(palette.getByRole('combobox'))
    .fill(query);
  return palette;
}

test.describe('Signed in as admin', () => {
  test.use({ storageState: STORAGE_STATE.admin });

  test('the search palette opens the best match with Enter', async ({
    page,
  }) => {
    await openPage(page, '/dashboard');

    await searchPages(page, 'locations');
    await page.keyboard.press('Enter');

    await expect(page).toHaveURL('/locations');
  });

  test('the search palette searches within a page', async ({ page }) => {
    await openPage(page, '/dashboard');

    const palette = await searchPages(page, 'roster khang');
    await palette
      .getByRole('option', { name: /^Roster/ })
      .last()
      .click();

    await expect(page).toHaveURL('/roster?q=khang');
    await expect(
      page.getByRole('row', { name: SEED.captain.name }),
    ).toBeVisible();
  });

  test('Ctrl K toggles the search palette', async ({ page }) => {
    await openPage(page, '/dashboard');

    await page.keyboard.press('Control+k');
    await expect(dialog(page, 'Search pages')).toBeVisible();
    await page.keyboard.press('Control+k');

    await expect(dialog(page, 'Search pages')).toBeHidden();
  });

  test('the account menu opens their own profile', async ({ page }) => {
    await openPage(page, '/dashboard');

    await chooseAccountMenu(page, 'Profile');

    await expect(page).toHaveURL(`/profile/${SEED.admin.id}`);
  });

  test('the account menu switches the app to Vietnamese', async ({ page }) => {
    await openPage(page, '/dashboard');

    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menuitemcheckbox').click();

    await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  });

  test('the feedback form needs a title and a description', async ({
    page,
  }) => {
    await openPage(page, '/dashboard');

    await chooseAccountMenu(page, 'Feedback');
    const form = dialog(page);
    const send = form.getByRole('button', { name: 'Send' });
    await expect(send).toBeDisabled();
    await form.getByLabel('Title').fill('Schedule is hard to read');
    await form.getByLabel('Description').fill('The dates overlap on my phone.');

    await expect(send).toBeEnabled();
  });

  test('collapsing the sidebar keeps its links', async ({ page }) => {
    await openPage(page, '/dashboard');

    await page.getByRole('button', { name: 'Collapse menu' }).click();
    await mainNav(page).getByRole('link', { name: 'Matches' }).click();

    await expect(page).toHaveURL('/matches');
    await expect(
      page.getByRole('button', { name: 'Expand menu' }),
    ).toBeVisible();
  });

  test('the drawer navigates on a phone and closes itself', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openPage(page, '/dashboard');

    await page.getByRole('button', { name: 'Open navigation' }).click();
    await mainNav(page).getByRole('link', { name: 'Roster' }).click();

    await expect(page).toHaveURL('/roster');
    await expect(mainNav(page)).toBeHidden();
  });
});

test.describe('Signed in as a player', () => {
  test.use({ storageState: STORAGE_STATE.player });

  test('the account menu opens their own performance', async ({ page }) => {
    await openPage(page, '/dashboard');

    await chooseAccountMenu(page, 'Performance');

    await expect(page).toHaveURL(
      `/profile/${SEED.player.id}?section=performance`,
    );
    await expect(
      page.getByRole('tab', { name: 'Performance' }),
    ).toHaveAttribute('aria-selected', 'true');
  });

  test('the search palette leaves out pages they cannot open', async ({
    page,
  }) => {
    await openPage(page, '/dashboard');

    const palette = await searchPages(page, 'audit logs');

    await expect(
      palette.getByRole('option', { name: /^Audit Logs/ }),
    ).toHaveCount(0);
  });
});

test.describe('Signing out', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('Log Out ends the session', async ({ page }) => {
    await openPage(page, '/login');
    await signIn(page, SEED.coach.email, SEED_PASSWORD);
    await expect(page).toHaveURL('/dashboard');

    await chooseAccountMenu(page, 'Log Out');
    await expect(page).toHaveURL('/login');
    await page.goto('/roster');

    await expect(page).toHaveURL('/login');
  });
});
