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
  row,
  search,
  submit,
  uniqueName,
} from '../setup/helpers';

async function addLocation(page: Page, name: string, address: string) {
  await openList(page, '/locations', name);
  const form = await openDialog(page, 'Add', 'Add Location');
  await form.getByLabel('Name').fill(name);
  await form.getByLabel('Address').fill(address);
  await submit(form, 'Add');
  await expectToast(page, 'Added location successfully');
  await closeDialog(form);
}

test('lists a court with its address', async ({ page }) => {
  await openList(page, '/locations', 'Hoa Viên');

  await expectHeaders(page, ['Name', 'Address', 'Last Updated']);
  await expect(row(page, 'Sân Hoa Viên')).toContainText('02 Lê Đại Hành');
});

test('links a court to Google Maps', async ({ page }) => {
  await openList(page, '/locations', 'Hoa Viên');

  await expect(
    page.getByRole('link', { name: 'Sân Hoa Viên' }),
  ).toHaveAttribute(
    'href',
    /google\.com\/maps\/search\/.*02%20L%C3%AA%20%C4%90%E1%BA%A1i%20H%C3%A0nh/,
  );
});

test('searches by address', async ({ page }) => {
  await openPage(page, '/locations');

  await search(page, 'Quận 7');

  await expectRows(page, {
    shown: ['Trung tâm TDTT Quận 7'],
    hidden: ['Sân Hoa Viên'],
  });
});

test('requires a name and an address', async ({ page }) => {
  await openPage(page, '/locations');

  const form = await openDialog(page, 'Add', 'Add Location');
  await form.getByLabel('Name').fill('Court without address');

  await expect(form.getByRole('button', { name: 'Add' })).toBeDisabled();
});

test('adds a location', async ({ page }) => {
  const name = uniqueName('Court');

  await addLocation(page, name, '1 First Street');

  await expect(row(page, name)).toContainText('1 First Street');
});

test('updates a location', async ({ page }) => {
  const name = uniqueName('Court');
  await addLocation(page, name, '1 First Street');

  await openRow(page, name, '1 First Street');
  const form = dialog(page, 'Update Location');
  await form.getByLabel('Address').fill('2 Second Avenue');
  await submit(form, 'Update');

  await expectToast(page, 'Updated location successfully');
  await expect(row(page, name)).toContainText('2 Second Avenue');
});

test('deletes a location', async ({ page }) => {
  const name = uniqueName('Court');
  await addLocation(page, name, '1 First Street');

  await deleteRow(page, name);

  await expectToast(page, 'Successfully deleted 1 location.');
  await expect(row(page, name)).toHaveCount(0);
});

test('offers a new location when scheduling a match', async ({ page }) => {
  const name = uniqueName('Court');
  await addLocation(page, name, '1 First Street');
  await openPage(page, '/matches');

  const form = await openDialog(page, 'Add', 'Add match');
  const locations = combobox(form, 'Select locations');
  await pickOption(locations, name);

  await expect(locations).toHaveValue(name);
});
