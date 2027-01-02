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

/** Stat cards carry their title as a label, not a heading. */
const statCard = (page: Page, title: string) =>
  page.locator(`.chakra-card__root[aria-label="${title}"]`);

test('sums up the club', async ({ page }) => {
  await openPage(page, '/dashboard');

  await expectTexts(statCard(page, 'Team Summary'), [
    'Active Players',
    'Next Game',
    'Win Rate',
    'Achievements',
  ]);
});

test('shows the next match with its date', async ({ page }) => {
  await openPage(page, '/dashboard');

  const nextMatch = card(page, 'Next Match');
  await expect(nextMatch.getByRole('img', { name: /day, / })).toBeVisible();
  await expect(
    nextMatch.getByRole('link', { name: 'View Matches' }),
  ).toHaveAttribute('href', '/matches');
});

test('lists the coming sessions and matches', async ({ page }) => {
  await openPage(page, '/dashboard');

  const comingUp = card(page, 'Coming Up');
  await expect(comingUp.getByRole('listitem').first()).toBeVisible();
  await expect(
    comingUp.getByRole('link', { name: 'Full Schedule' }),
  ).toHaveAttribute('href', '/training');
});

test('reports the matches, attendance and absence reasons', async ({
  page,
}) => {
  await openPage(page, `/dashboard?${seedRange()}`);

  await expectTexts(statCard(page, 'Period Summary'), [
    'Absence Rate',
    'Win Rate',
  ]);
  await expectTexts(card(page, 'Matches Record'), ['League', 'Friendly']);
  await expect(
    card(page, 'Attendance and Absences').getByRole('application'),
  ).toBeVisible();
  await expect(
    card(page, 'Most Common Absence Reasons').getByRole('listitem').first(),
  ).toBeVisible();
  await expectTexts(card(page, 'Player Attendance Rankings'), [
    'Attendance Stars',
    'Need a Boost',
  ]);
});

test.describe('On a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('switches between the overview and the analytics', async ({ page }) => {
    await openPage(page, '/dashboard');
    await expect(
      page.getByRole('tabpanel', { name: 'Overview' }),
    ).toBeVisible();

    await page.getByRole('tab', { name: 'Analytics' }).click();

    await expect(page).toHaveURL(/tab=analytics/);
    await expect(
      page.getByRole('tabpanel', { name: 'Analytics' }),
    ).toBeVisible();
    await expect(page.getByRole('tabpanel', { name: 'Overview' })).toBeHidden();
  });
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
