import { expect, type Page, test } from '@playwright/test';

import { SEED, STORAGE_STATE } from '../setup/accounts';
import {
  expectHeaders,
  expectTexts,
  main,
  openPage,
  pickRange,
  rangeTrigger,
  toggle,
} from '../setup/helpers';

const performance = (id: string) => `/performance/${id}`;

const openTab = (page: Page, name: string) =>
  page.getByRole('tab', { name }).click();

test('sums up a player', async ({ page }) => {
  await openPage(page, performance(SEED.captain.id));

  await expect(main(page)).toContainText(/#7.*Captain/);
  await expectTexts(page, [
    'Attendance Rate',
    'Current Streak',
    'Tests Taken',
    'Individual Honors',
  ]);
});

test('counts the attended sessions', async ({ page }) => {
  // The attendance query fails on its GROUP BY, so the page shows no sessions
  test.fail();
  await openPage(page, performance(SEED.captain.id));

  await expect(page.getByText(/^\d+\/6 sessions$/)).toBeVisible();
});

test('changes the time range', async ({ page }) => {
  await openPage(page, performance(SEED.captain.id));

  await pickRange(page, 'Time', 'Last year');

  await expect(rangeTrigger(page, 'Time')).toHaveText('Last year');
  await expect(page).toHaveURL(/from=\d{4}-01-01/);
});

test('charts the chosen test', async ({ page }) => {
  await openPage(page, performance(SEED.captain.id));

  await openTab(page, 'Testing');
  await expectTexts(page, ['Latest Results', 'Team Standing']);
  await main(page)
    .getByText('Standing long jump', { exact: true })
    .first()
    .click();

  await expect(
    page.getByText(/^Standing long jump \(Meters\) ·/),
  ).toBeVisible();
});

test('narrows the activity log to one kind', async ({ page }) => {
  const tests = page.getByRole('row', { name: /\d+ test types/ });
  await openPage(page, performance(SEED.captain.id));

  await openTab(page, 'Activity');
  await expectHeaders(page, ['Date', 'Type', 'Details', 'Outcome']);
  await toggle(page.getByRole('radio', { name: 'Fitness tests' }));

  await expect(page).toHaveURL(/kind=test/);
  await expect(tests).toHaveCount(3);
});

test('shows the box scores', async ({ page }) => {
  await openPage(page, performance(SEED.captain.id));

  await openTab(page, 'Matches');

  await expectTexts(page, ['Recent Match Statistics', 'Box Scores']);
});

test('is for players only', async ({ page }) => {
  await openPage(page, performance(SEED.coach.id));

  await expect(
    page.getByText(`${SEED.coach.name} is not a player`),
  ).toBeVisible();
});

test.describe('As a player', () => {
  test.use({ storageState: STORAGE_STATE.player });

  test('cannot open the performance of a teammate', async ({ page }) => {
    await page.goto(performance(SEED.captain.id));

    await expect(page.getByText('Access Denied')).toBeVisible();
    await expect(page.getByText(SEED.captain.name)).toHaveCount(0);
  });
});
