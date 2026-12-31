import { expect, type Page, test } from '@playwright/test';

import { STORAGE_STATE } from '../setup/accounts';
import {
  dialog,
  expectTexts,
  openPage,
  pickRange,
  rangeTrigger,
  seedRange,
} from '../setup/helpers';

const card = (page: Page, title: string) =>
  page
    .locator('.chakra-card__root')
    .filter({ has: page.getByRole('heading', { name: title, exact: true }) });

test('sums up the club', async ({ page }) => {
  await openPage(page, '/dashboard');

  await expect(card(page, 'Overview')).toContainText(/of playing together/);
  await expectTexts(card(page, 'Overview'), [
    'Next Game',
    'Active Players',
    'Win Rate',
    'Achievements',
  ]);
});

for (const { title, caption } of [
  { title: 'Upcoming Sessions', caption: 'Next 3 training sessions' },
  { title: 'Upcoming Matches', caption: 'Next 3 scheduled games' },
]) {
  test(`lists three ${title.toLowerCase()} with their venue`, async ({
    page,
  }) => {
    await openPage(page, '/dashboard');

    await expect(card(page, title)).toContainText(caption);
    await expect(card(page, title).getByRole('link')).toHaveCount(3);
  });
}

test('charts the matches, attendance and absence reasons', async ({ page }) => {
  await openPage(page, `/dashboard?${seedRange()}`);

  for (const title of [
    'Matches Record',
    'Attendance Rate Trend',
    'Most Common Absence Reasons',
  ]) {
    await expect(card(page, title).getByRole('application')).toBeVisible();
  }
  await expectTexts(card(page, 'Player Attendance Rankings'), [
    'Attendance Stars',
    'Need a Boost',
  ]);
});

test('narrows the analytics to a time range', async ({ page }) => {
  await openPage(page, '/dashboard');

  await pickRange(page, 'Time', 'This month');

  await expect(rangeTrigger(page, 'Time')).toHaveText('This month');
  await expect(page).toHaveURL(/from=\d{4}-\d{2}-01/);
});

test('opens bulk attendance for an admin', async ({ page }) => {
  await openPage(page, '/dashboard');

  await page.getByRole('button', { name: 'Mark Attendance' }).click();

  await expect(dialog(page, 'Mark Bulk Attendance')).toBeVisible();
});

test.describe('As a player', () => {
  test.use({ storageState: STORAGE_STATE.player });

  test('opens a leave request', async ({ page }) => {
    await openPage(page, '/dashboard');

    await page.getByRole('button', { name: 'Submit Leave' }).click();

    await expect(dialog(page, 'Submit Leave Request')).toBeVisible();
  });
});
