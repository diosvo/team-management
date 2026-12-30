import { expect, type Page, test } from '@playwright/test';

import { SEED } from '../setup/accounts';
import {
  applyFilters,
  chooseRadio,
  closeDialog,
  combobox,
  dataRows,
  deleteRow,
  dialog,
  expectHeaders,
  expectRows,
  expectTexts,
  expectToast,
  openDialog,
  openList,
  openPage,
  openRow,
  pickOption,
  pickRange,
  rangeTrigger,
  resetFilters,
  row,
  search,
  submit,
  uniqueName,
} from '../setup/helpers';

async function addAsset(page: Page, name: string) {
  await openList(page, '/assets', name);
  const form = await openDialog(page, 'Add', 'Add Item');
  await form.getByLabel('Name').fill(name);
  await form.getByRole('spinbutton', { name: 'Quantity' }).fill('12');
  await chooseRadio(form, 'Category', 'Training');
  await chooseRadio(form, 'Condition', 'Fair');
  await pickOption(combobox(form, 'Select owner'), SEED.captain.name);
  await form.getByRole('textbox', { name: 'Note' }).fill('Keep cold.');
  await submit(form, 'Add');
  await expectToast(page, 'Added asset successfully');
  await closeDialog(form);
}

test('shows the stats and the assigned member', async ({ page }) => {
  await openPage(page, '/assets');

  await expectTexts(page, ['Total Quantity', 'Need Replacement', 'Outdated']);
  await expectHeaders(page, [
    'Name',
    'Category',
    'Quantity',
    'Condition',
    'Assigned To',
    'Acquired Date',
    'Last Updated',
    'Note',
  ]);
  await search(page, 'Tactics board');

  await expect(row(page, 'Tactics board')).toContainText(SEED.coach.name);
});

test('filters by condition from a stat card', async ({ page }) => {
  await openPage(page, '/assets');

  await page.getByRole('button', { name: /^Need Replacement/ }).click();
  await expectRows(page, {
    shown: ['Agility ladders'],
    hidden: ['Tactics board'],
  });
  await page.getByRole('button', { name: /^Total Quantity/ }).click();

  await expect(page).not.toHaveURL(/condition=/);
});

test('filters by category', async ({ page }) => {
  await openPage(page, '/assets');

  await applyFilters(page, ['Training']);
  await expectRows(page, {
    shown: ['Training cones'],
    hidden: ['Tactics board'],
  });
  await resetFilters(page);

  await expect(page).not.toHaveURL(/category=/);
});

test('filters by acquired date', async ({ page }) => {
  await openPage(page, '/assets');

  await pickRange(page, 'Acquired Date', 'This year');
  await expect(page).toHaveURL(/from=\d{4}-01-01/);
  await page.getByRole('button', { name: 'Clear Acquired Date' }).click();

  await expect(rangeTrigger(page, 'Acquired Date')).toHaveText(/All time/);
  await expect(page).not.toHaveURL(/from=/);
});

test('searches by name', async ({ page }) => {
  await openPage(page, '/assets');

  await search(page, 'jersey');

  await expectRows(page, {
    shown: ['Home jerseys'],
    hidden: ['Tactics board'],
  });
});

test('adds an asset assigned to a member', async ({ page }) => {
  const name = uniqueName('Water bottles');

  await addAsset(page, name);

  await expect(row(page, name)).toContainText(
    new RegExp(`Training.*12.*Fair.*${SEED.captain.name}`),
  );
});

test('refuses a duplicate name', async ({ page }) => {
  const name = uniqueName('Water bottles');
  await addAsset(page, name);

  const form = await openDialog(page, 'Add', 'Add Item');
  await form.getByLabel('Name').fill(name);
  await form.getByRole('textbox', { name: 'Note' }).fill('Same bottles.');
  await submit(form, 'Add');

  await expectToast(page, /already|duplicate/i);
  await closeDialog(form);
  await expect(dataRows(page)).toHaveCount(1);
});

test('updates an asset', async ({ page }) => {
  const name = uniqueName('Water bottles');
  await addAsset(page, name);

  await openRow(page, name, name);
  const form = dialog(page, 'Update Item');
  await form.getByRole('spinbutton', { name: 'Quantity' }).fill('20');
  await chooseRadio(form, 'Condition', 'Poor');
  await submit(form, 'Update');

  await expectToast(page, 'Updated asset successfully');
  await expect(row(page, name)).toContainText(/20.*Poor/);
});

test('deletes an asset', async ({ page }) => {
  const name = uniqueName('Water bottles');
  await addAsset(page, name);

  await deleteRow(page, name);

  await expectToast(page, 'Successfully deleted 1 asset.');
  await expect(row(page, name)).toHaveCount(0);
});
