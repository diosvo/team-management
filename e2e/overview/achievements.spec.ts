import { expect, type Page, test } from '@playwright/test';

import { SEED } from '../setup/accounts';
import {
  closeDialog,
  combobox,
  dialog,
  expectTexts,
  expectToast,
  openDialog,
  openList,
  openPage,
  pickOption,
  reloadPage,
  row,
  submit,
  uniqueName,
} from '../setup/helpers';

const honor = (page: Page, title: string) =>
  page
    .locator('.group')
    .filter({ has: page.getByText(title, { exact: true }) });

async function recordCustomHonor(page: Page, title: string) {
  await openPage(page, '/achievements');
  const form = await openDialog(page, 'Record', 'Add Achievement');
  await pickOption(combobox(form, 'Type'), 'Custom');
  await form.getByPlaceholder('Fair Play Award').fill(title);
  await submit(form, 'Add');
  await expectToast(page, 'Recorded achievement successfully');
  await closeDialog(form);
}

test('tells the honors of the club, its players and its leagues', async ({
  page,
}) => {
  await openPage(page, '/achievements');

  await expectTexts(page, [
    'Runner-up',
    '3rd Place',
    'MVP',
    'Standalone honor',
  ]);
  await expect(page.getByText(`${SEED.captain.name} •`)).toBeVisible();
});

test('needs a title only for a custom honor', async ({ page }) => {
  await openPage(page, '/achievements');

  const form = await openDialog(page, 'Record', 'Add Achievement');
  const add = form.getByRole('button', { name: 'Add' });
  await expect(add).toBeEnabled();
  await pickOption(combobox(form, 'Type'), 'Custom');

  await expect(add).toBeDisabled();
});

test('records a custom honor', async ({ page }) => {
  const title = uniqueName('Spirit Award');

  await recordCustomHonor(page, title);

  await expect(honor(page, title)).toContainText('Standalone honor');
});

test('records an individual honor from an ended league', async ({ page }) => {
  await openList(page, '/leagues', 'District 11 Amateur Cup');

  await row(page, 'District 11 Amateur Cup')
    .getByRole('link', { name: 'Record achievement' })
    .click();
  const form = dialog(page, 'Add Achievement');
  await pickOption(combobox(form, 'Type'), 'Top Scorer');
  await expect(form.getByRole('button', { name: 'Add' })).toBeDisabled();
  await pickOption(combobox(form, 'Select players'), SEED.player.name);
  await submit(form, 'Add');

  await expectToast(page, 'Recorded achievement successfully');
});

test('updates an honor', async ({ page }) => {
  const title = uniqueName('Spirit Award');
  await recordCustomHonor(page, title);

  await honor(page, title)
    .getByRole('button', { name: 'Edit achievement' })
    .click();
  const form = dialog(page, 'Update Achievement');
  await form.getByPlaceholder('Comment...').fill('Voted by the fans.');
  await submit(form, 'Update');

  await expectToast(page, 'Updated achievement successfully');
  await reloadPage(page);
  await honor(page, title)
    .getByRole('button', { name: 'Edit achievement' })
    .click();
  await expect(form.getByPlaceholder('Comment...')).toHaveValue(
    'Voted by the fans.',
  );
});

test('deletes an honor', async ({ page }) => {
  const title = uniqueName('Spirit Award');
  await recordCustomHonor(page, title);

  await honor(page, title)
    .getByRole('button', { name: 'Delete achievement' })
    .click();

  await expectToast(page, 'Deleted achievement successfully');
  await expect(honor(page, title)).toHaveCount(0);
});
