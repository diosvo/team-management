import { expect, type Page, test } from '@playwright/test';

import {
  closeDialog,
  combobox,
  deleteRow,
  dialog,
  expectHeaders,
  expectRows,
  expectToast,
  openDialog,
  openList,
  openPage,
  openRow,
  pickOption,
  reloadPage,
  row,
  search,
  submit,
  uniqueName,
} from '../setup/helpers';

const RIVAL = 'CLB Bóng rổ Phú Nhuận';

async function addTeam(page: Page, name: string, year: string) {
  await openList(page, '/teams', name);
  const form = await openDialog(page, 'Add', 'Add Team');
  await form.getByLabel('Name').fill(name);
  await form.getByLabel('Establish Year').fill(year);
  await submit(form, 'Add');
  await expectToast(page, 'Added team successfully');
  await closeDialog(form);
}

test('lists the opponents without the club itself', async ({ page }) => {
  await openPage(page, '/teams');

  await expectHeaders(page, ['Name', 'Email', 'Established', 'Last Updated']);
  await search(page, 'Saigon Rovers');

  await expect(page.getByText('No teams found')).toBeVisible();
});

test('searches by name', async ({ page }) => {
  await openPage(page, '/teams');

  await search(page, 'Thủ Đức');

  await expectRows(page, { shown: ['CLB Bóng rổ Thủ Đức'], hidden: [RIVAL] });
});

test('searches by email', async ({ page }) => {
  await openPage(page, '/teams');

  await search(page, 'bongro.cantho');

  await expectRows(page, { shown: ['CLB Bóng rổ Cần Thơ'], hidden: [RIVAL] });
});

for (const { field, value } of [
  { field: 'Email', value: 'not-an-email' },
  { field: 'Establish Year', value: '1990' },
]) {
  test(`refuses "${value}" as ${field}`, async ({ page }) => {
    await openPage(page, '/teams');

    const form = await openDialog(page, 'Add', 'Add Team');
    await form.getByLabel('Name').fill('Invalid team');
    await form.getByLabel(field).fill(value);

    await expect(form.getByRole('button', { name: 'Add' })).toBeDisabled();
  });
}

test('adds a team', async ({ page }) => {
  const name = uniqueName('Opponents');

  await addTeam(page, name, '2020');

  await expect(row(page, name)).toContainText('2020');
});

test('updates a team', async ({ page }) => {
  const name = uniqueName('Opponents');
  await addTeam(page, name, '2020');

  await openRow(page, name, '2020');
  const form = dialog(page, 'Update Team');
  await form.getByLabel('Establish Year').fill('2018');
  await submit(form, 'Update');

  await expectToast(page, 'Updated team successfully');
  await expect(row(page, name)).toContainText('2018');
});

test('deletes a team without matches', async ({ page }) => {
  const name = uniqueName('Opponents');
  await addTeam(page, name, '2020');

  await deleteRow(page, name);

  await expectToast(page, 'Successfully deleted 1 team.');
  await expect(row(page, name)).toHaveCount(0);
});

test('keeps a team that has matches', async ({ page }) => {
  await openList(page, '/teams', RIVAL);

  await deleteRow(page, RIVAL);

  await expectToast(page, /This team appears in \d+ match\(es\)/);
  await reloadPage(page);
  await expect(row(page, RIVAL)).toBeVisible();
});

test('offers a new team as an opponent for a match', async ({ page }) => {
  const name = uniqueName('Opponents');
  await addTeam(page, name, '2020');
  await openPage(page, '/matches');

  const form = await openDialog(page, 'Add', 'Add match');
  const opponents = combobox(form, 'Select opponents');
  await pickOption(opponents, name);

  await expect(opponents).toHaveValue(name);
});
