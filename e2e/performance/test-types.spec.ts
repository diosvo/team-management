import { expect, type Page, test } from '@playwright/test';

import { SEED } from '../setup/accounts';
import {
  applyFilters,
  chooseRadio,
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
  pickOptions,
  reloadPage,
  resetFilters,
  row,
  search,
  submit,
  uniqueName,
} from '../setup/helpers';

const PATH = '/periodic-testing/test-types';

async function addTestType(page: Page, name: string) {
  await openList(page, PATH, name);
  const form = await openDialog(page, 'Add', 'Add Test Type');
  await form.getByLabel('Name').fill(name);
  await chooseRadio(form, 'Unit', 'Meters');
  await chooseRadio(form, 'Progress', 'Higher is better');
  await form.getByLabel('Target').fill('0.65');
  await submit(form, 'Add');
  await expectToast(page, /successfully/i);
  await closeDialog(form);
}

test('lists each test with its unit, direction and target', async ({
  page,
}) => {
  await openList(page, PATH, '20m sprint');

  await expectHeaders(page, [
    'Name',
    'Unit',
    'Progress',
    'Target',
    'Last Updated',
  ]);
  await expect(row(page, '20m sprint')).toContainText(
    /Seconds.*Lower is better.*3\.2/,
  );
});

test('filters by unit', async ({ page }) => {
  await openPage(page, PATH);

  await applyFilters(page, ['Seconds']);
  await expectRows(page, { shown: ['20m sprint'], hidden: ['Beep test'] });
  await resetFilters(page);

  await expect(page).not.toHaveURL(/unit=/);
});

test('searches by name', async ({ page }) => {
  await openPage(page, PATH);

  await search(page, 'sprint');

  await expectRows(page, { shown: ['20m sprint'], hidden: ['Beep test'] });
});

test('adds a test type', async ({ page }) => {
  const name = uniqueName('Vertical jump');

  await addTestType(page, name);

  await expect(row(page, name)).toContainText(
    /Meters.*Higher is better.*0\.65/,
  );
});

test('refuses a duplicate name', async ({ page }) => {
  const name = uniqueName('Vertical jump');
  await addTestType(page, name);

  const form = await openDialog(page, 'Add', 'Add Test Type');
  await form.getByLabel('Name').fill(name);
  await submit(form, 'Add');

  await expectToast(page, /already|duplicate/i);
  await closeDialog(form);
  await expect(row(page, name)).toHaveCount(1);
});

test('updates the direction and clears the target', async ({ page }) => {
  const name = uniqueName('Vertical jump');
  await addTestType(page, name);

  await openRow(page, name, 'Meters');
  const form = dialog(page, 'Update Test Type');
  await chooseRadio(form, 'Progress', 'Lower is better');
  await form.getByLabel('Target').fill('');
  await submit(form, 'Update');

  await expectToast(page, 'Test type updated successfully');
  await expect(row(page, name)).toContainText('Lower is better');
  await expect(row(page, name)).not.toContainText('0.65');
});

test('deletes an unused test type', async ({ page }) => {
  const name = uniqueName('Vertical jump');
  await addTestType(page, name);

  await deleteRow(page, name);

  await expectToast(page, /^Successfully deleted 1/);
  await expect(row(page, name)).toHaveCount(0);
});

test('keeps a test type that has results', async ({ page }) => {
  await openList(page, PATH, 'Beep test');

  await deleteRow(page, 'Beep test');

  await expectToast(page, /Type is being in use/);
  await reloadPage(page);
  await expect(row(page, 'Beep test')).toBeVisible();
});

test('offers a new test type when adding results', async ({ page }) => {
  const name = uniqueName('Vertical jump');
  await addTestType(page, name);
  await openPage(page, '/periodic-testing/add-result');

  await pickOptions(combobox(page, 'Select players'), [SEED.player.name]);
  await pickOptions(combobox(page, 'Select types'), [name]);

  await expect(
    page.getByRole('spinbutton', { name: `${name} for ${SEED.player.name}` }),
  ).toBeVisible();
});
