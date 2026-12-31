import { expect, type Page, test } from '@playwright/test';

import {
  closeDialog,
  combobox,
  deleteRow,
  dialog,
  expectToast,
  openDialog,
  openPage,
  openRow,
  pickOption,
  row,
  seedRange,
  submit,
  uniqueName,
} from '../setup/helpers';

const VENUE = 'Sân Hoa Viên';

async function addTemplate(page: Page, name: string) {
  await openPage(page, '/training/templates');
  const form = await openDialog(page, 'Add', 'Add Template');
  await form.getByLabel('Name').fill(name);
  await pickOption(combobox(form, 'Type'), 'Recovery');
  await submit(form, 'Monday');
  await submit(form, 'Wednesday');
  await form.getByLabel('Start Time').fill('06:00');
  await form.getByLabel('End Time').fill('07:00');
  await pickOption(combobox(form, 'Select locations'), VENUE);
  await submit(form, 'Add');
  await expectToast(page, 'Created session template');
  await closeDialog(form);
}

async function openGenerator(page: Page, name: string) {
  await submit(row(page, name), 'Generate');
  return dialog(page, `Generate from ${name}`);
}

async function generateSessions(page: Page, name: string) {
  const form = await openGenerator(page, name);
  await form.getByRole('button', { name: /^Create [1-9]\d* drafts?$/ }).click();
  await expectToast(page, /^Created \d+ draft session/);
}

test('adds a weekly template', async ({ page }) => {
  const name = uniqueName('Recovery');

  await addTemplate(page, name);

  await expect(row(page, name)).toContainText(
    new RegExp(`Recovery.*Wed.*06:00.*07:00.*Every week.*${VENUE}.*Active`),
  );
});

test('needs at least one day to repeat on', async ({ page }) => {
  await openPage(page, '/training/templates');

  const form = await openDialog(page, 'Add', 'Add Template');
  await form.getByLabel('Name').fill('No day');
  await submit(form, 'Monday');

  await expect(form.getByRole('button', { name: 'Add' })).toBeDisabled();
});

test('generates sessions that show up in the training list', async ({
  page,
}) => {
  const name = uniqueName('Recovery');
  await addTemplate(page, name);

  await generateSessions(page, name);
  await openPage(page, `/training?type=recovery&status=draft&${seedRange()}`);

  await expect(row(page, '06:00 → 07:00').first()).toContainText(VENUE);
});

test('skips the weeks already generated', async ({ page }) => {
  const name = uniqueName('Recovery');
  await addTemplate(page, name);
  await generateSessions(page, name);

  const form = await openGenerator(page, name);

  await expect(form.getByText(/^\d+ already generated$/)).toBeVisible();
  await expect(
    form.getByRole('button', { name: 'Create 0 drafts' }),
  ).toBeDisabled();
});

test('leads from generating sessions to the calendar', async ({ page }) => {
  const name = uniqueName('Recovery');
  await addTemplate(page, name);

  const form = await openGenerator(page, name);
  await form.getByRole('link', { name: 'Open calendar' }).click();

  await expect(page).toHaveURL('/training?view=calendar');
});

test('carries an edit over to the upcoming sessions', async ({ page }) => {
  const name = uniqueName('Recovery');
  await addTemplate(page, name);
  await generateSessions(page, name);

  await openRow(page, name, name);
  const form = dialog(page, 'Update Template');
  await form.getByLabel('Start Time').fill('06:30');
  await expect(form.getByText(/You changed: start time\./)).toBeVisible();
  await submit(form, 'Update');

  await expectToast(page, /^Updated template and \d+ upcoming session/);
  await expect(row(page, name)).toContainText('06:30');
});

test('deletes a template', async ({ page }) => {
  const name = uniqueName('Recovery');
  await addTemplate(page, name);

  await deleteRow(page, name);

  await expectToast(page, /^Successfully deleted 1/);
  await expect(row(page, name)).toHaveCount(0);
});
