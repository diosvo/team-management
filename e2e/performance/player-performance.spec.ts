import { expect, type Page, test } from '@playwright/test';

import { SEED, STORAGE_STATE } from '../setup/accounts';
import {
  expectTexts,
  main,
  openPage,
  pickRange,
  rangeTrigger,
  seedRange,
} from '../setup/helpers';

const performance = (id: string) => `/profile/${id}?section=performance`;

const openTab = (page: Page, name: string) =>
  page.getByRole('tab', { name }).click();

test('sums up a player', async ({ page }) => {
  await openPage(page, performance(SEED.captain.id));

  await expect(main(page)).toContainText(/Captain.*#7/);
  await expectTexts(page, [
    'Attendance Rate',
    'Current Streak',
    'Tests Taken',
    'Individual Honors',
  ]);
});

test('counts the attended sessions', async ({ page }) => {
  await openPage(page, `${performance(SEED.captain.id)}&${seedRange()}`);

  await expect(page.getByText(/^[1-9]\d*\/[1-9]\d* sessions$/)).toBeVisible();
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
  await expectTexts(page, ['Latest Results', 'Progress Over Time']);
  await main(page)
    .getByText('Standing long jump', { exact: true })
    .first()
    .click();

  await expect(
    page.getByText(/^Standing long jump \(Meters\) ·/),
  ).toBeVisible();
});

test('narrows the activity log to one kind', async ({ page }) => {
  const tests = main(page)
    .getByRole('listitem')
    .filter({ hasText: /\d+ test types/ });
  await openPage(page, `${performance(SEED.captain.id)}&${seedRange()}`);

  await openTab(page, 'Activity');
  await page.getByRole('button', { name: 'Fitness tests' }).click();

  await expect(page).toHaveURL(/kind=test/);
  await expect(tests).toHaveCount(3);
});

test('shows the box scores', async ({ page }) => {
  await openPage(page, performance(SEED.captain.id));

  await openTab(page, 'Matches');

  await expectTexts(page, ['Recent Match Statistics', 'Scouting']);
});

test('is for players only', async ({ page }) => {
  await openPage(page, performance(SEED.coach.id));

  await expect(
    page.getByRole('heading', { name: SEED.coach.name }),
  ).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(0);
});

test.describe('As a captain', () => {
  test.use({ storageState: STORAGE_STATE.captain });

  test('sees the performance of a teammate', async ({ page }) => {
    await openPage(page, performance(SEED.player.id));

    await expectTexts(page, ['Attendance Rate', 'Tests Taken']);
  });
});

test.describe('As a player', () => {
  test.use({ storageState: STORAGE_STATE.player });

  test('cannot see the performance of a teammate', async ({ page }) => {
    await openPage(page, performance(SEED.captain.id));

    await expect(
      page.getByRole('heading', { name: SEED.captain.name }),
    ).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(0);
    await expect(page.getByText('Attendance Rate')).toHaveCount(0);
  });
});
