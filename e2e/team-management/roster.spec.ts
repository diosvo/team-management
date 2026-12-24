import { expect, test } from '@playwright/test';

import { SEED, STORAGE_STATE } from '../setup/accounts';
import {
  applyFilters,
  expectHeaders,
  expectRows,
  main,
  openList,
  openPage,
  reloadPage,
  resetFilters,
  row,
  search,
} from '../setup/helpers';

const INACTIVE = 'Lâm Tấn Phát';

test('lists the members with their role and position', async ({ page }) => {
  await openList(page, '/roster', SEED.captain.name);

  await expectHeaders(page, [
    'No.',
    'Name',
    'Email',
    'State',
    'Roles',
    'Position',
  ]);
  await expect(row(page, SEED.captain.name)).toContainText(
    `${SEED.captain.email}Active`,
  );
});

test('filters by state', async ({ page }) => {
  await openPage(page, '/roster');

  await applyFilters(page, ['Inactive']);
  await expectRows(page, { shown: [INACTIVE], hidden: [SEED.captain.name] });
  await resetFilters(page);

  await expect(page).not.toHaveURL(/state=/);
});

test('filters by role', async ({ page }) => {
  await openPage(page, '/roster');

  await applyFilters(page, ['Coach']);

  await expectRows(page, {
    shown: [SEED.coach.name],
    hidden: [SEED.captain.name],
  });
});

test('keeps the search after a reload', async ({ page }) => {
  await openPage(page, '/roster');

  await search(page, 'Khang');
  await expect(page).toHaveURL(/q=Khang/);
  await reloadPage(page);

  await expect(main(page).getByRole('searchbox')).toHaveValue('Khang');
  await expectRows(page, {
    shown: [SEED.captain.name],
    hidden: [SEED.player.name],
  });
});

test('offers no performance page for a coach', async ({ page }) => {
  await openList(page, '/roster', SEED.coach.name);

  const coach = row(page, SEED.coach.name);

  await expect(coach.getByRole('link', { name: 'View profile' })).toBeVisible();
  await expect(
    coach.getByRole('link', { name: 'View performance' }),
  ).toHaveCount(0);
});

test.describe('As a player', () => {
  test.use({ storageState: STORAGE_STATE.player });

  test('lists teammates without the row links', async ({ page }) => {
    await openList(page, '/roster', SEED.captain.name);

    await expect(row(page, SEED.captain.name)).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'View performance' }),
    ).toHaveCount(0);
  });
});
