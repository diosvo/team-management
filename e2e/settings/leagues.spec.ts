import { expect, type Page, test } from '@playwright/test';

import { SEED } from '../setup/accounts';
import {
  applyFilters,
  closeDialog,
  combobox,
  deleteRow,
  dialog,
  expectRows,
  expectToast,
  fillDate,
  isoIn,
  openDialog,
  openList,
  openPage,
  openRow,
  pickOptions,
  reloadPage,
  resetFilters,
  row,
  search,
  submit,
  uniqueName,
} from '../setup/helpers';

const ONGOING = 'Autumn Cup';
const UPCOMING = 'Spring Invitational';
const ENDED = 'Saigon Open';

const SAVED = 'League information saved successfully.';

async function addUpcomingLeague(page: Page, name: string) {
  await openList(page, '/leagues', name);
  const form = await openDialog(page, 'Add', 'Add League');
  await form.getByLabel('Name').fill(name);
  await fillDate(form, 'Start Date', isoIn(90));
  await fillDate(form, 'End Date', isoIn(120));
  await pickOptions(combobox(form, 'Select players'), [
    SEED.captain.name,
    SEED.player.name,
  ]);
  await submit(form, 'Add');
  await expectToast(page, SAVED);
  await closeDialog(form);
}

for (const { name, status, recordable } of [
  { name: ONGOING, status: 'Ongoing', recordable: false },
  { name: UPCOMING, status: 'Upcoming', recordable: false },
  { name: ENDED, status: 'Ended', recordable: true },
]) {
  test(`${recordable ? 'offers' : 'offers no'} achievement for an ${status.toLowerCase()} league`, async ({
    page,
  }) => {
    await openList(page, '/leagues', name);

    await expect(row(page, name)).toContainText(status);
    await expect(
      row(page, name).getByRole('link', { name: 'Record achievement' }),
    ).toHaveCount(recordable ? 1 : 0);
  });
}

test('filters by status', async ({ page }) => {
  await openPage(page, '/leagues');

  await applyFilters(page, ['Upcoming']);
  await expectRows(page, { shown: [UPCOMING], hidden: [ENDED] });
  await resetFilters(page);

  await expect(page).not.toHaveURL(/status=/);
});

test('searches by name', async ({ page }) => {
  await openPage(page, '/leagues');

  await search(page, 'Summer');

  await expectRows(page, {
    shown: ['Saigon Summer League'],
    hidden: [ONGOING],
  });
});

test('opens a started league as read-only', async ({ page }) => {
  await openList(page, '/leagues', ONGOING);

  await openRow(page, ONGOING, ONGOING);

  const form = dialog(page);
  await expect(form.getByText('Readonly')).toBeVisible();
  await expect(form.getByLabel('Name')).toBeDisabled();
  await expect(form.getByRole('button', { name: 'Update' })).toHaveCount(0);
});

test('adds an upcoming league with its players', async ({ page }) => {
  const name = uniqueName('Cup');

  await addUpcomingLeague(page, name);

  await expect(row(page, name)).toContainText('Upcoming');
  await expect(
    row(page, name).getByRole('cell', { name: '2', exact: true }),
  ).toBeVisible();
});

test('refuses an end date before the start date', async ({ page }) => {
  await openPage(page, '/leagues');

  const form = await openDialog(page, 'Add', 'Add League');
  await form.getByLabel('Name').fill('Backwards cup');
  await fillDate(form, 'Start Date', isoIn(90));
  await fillDate(form, 'End Date', isoIn(60));

  await expect(form.getByRole('button', { name: 'Add' })).toBeDisabled();
});

test('updates an upcoming league', async ({ page }) => {
  const name = uniqueName('Cup');
  await addUpcomingLeague(page, name);

  await openRow(page, name, name);
  const form = dialog(page, /^Update League/);
  await form.getByPlaceholder('Comment...').fill('Moved to another venue');
  await submit(form, 'Update');
  await expectToast(page, SAVED);
  await reloadPage(page);
  await openRow(page, name, name);

  await expect(form.getByPlaceholder('Comment...')).toHaveValue(
    'Moved to another venue',
  );
});

test('deletes a league', async ({ page }) => {
  const name = uniqueName('Cup');
  await addUpcomingLeague(page, name);

  await deleteRow(page, name);

  await expectToast(page, 'Successfully deleted 1 league.');
  await expect(row(page, name)).toHaveCount(0);
});
