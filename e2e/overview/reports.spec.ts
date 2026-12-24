import { expect, type Page, test } from '@playwright/test';

import { SEED } from '../setup/accounts';
import {
  combobox,
  deleteRow,
  dialog,
  expectTexts,
  expectToast,
  listOptions,
  openDialog,
  openPage,
  openRow,
  pickOption,
  pickOptions,
  row,
  submit,
  toggle,
} from '../setup/helpers';

// A club has one schedule per report, so these tests run one after another
test.describe.configure({ mode: 'default' });

const MONTHLY = 'Monthly · last month, on the 1st';
const YEARLY = 'Yearly · last year, on 1 January';

const schedule = (page: Page, name: string) =>
  row(page, name).getByRole('checkbox', { name: 'Enable schedule' });
const runNow = (page: Page, name: string) =>
  row(page, name).getByRole('button', { name: 'Run now' });

async function addYearlySchedule(page: Page) {
  await openPage(page, '/reports');
  const form = await openDialog(page, 'New Schedule', 'Add Report Schedule');
  await pickOption(combobox(form, 'Report'), YEARLY);
  await pickOptions(combobox(form, 'Select recipients'), [SEED.coach.name]);
  await submit(form, 'Add');
  await expectToast(page, 'Added report schedule successfully');
}

async function deleteYearlySchedule(page: Page) {
  await deleteRow(page, YEARLY);
  await expectToast(page, 'Deleted 1 schedule(s) successfully');
}

test('shows the schedules and the history', async ({ page }) => {
  await openPage(page, '/reports');

  await expectTexts(page, ['Report Schedules', 'Report History']);
  await expect(row(page, MONTHLY)).toContainText('1 recipient(s)');
  await expect(schedule(page, MONTHLY)).toBeChecked();
});

test('pauses and resumes a schedule', async ({ page }) => {
  await openPage(page, '/reports');

  await toggle(schedule(page, MONTHLY));
  await expectToast(page, 'Schedule disabled successfully');
  await expect(runNow(page, MONTHLY)).toBeDisabled();
  await expect(schedule(page, MONTHLY)).toBeEnabled();
  await toggle(schedule(page, MONTHLY));

  await expectToast(page, 'Schedule enabled successfully');
  await expect(runNow(page, MONTHLY)).toBeEnabled();
});

test('logs a manual run in the history', async ({ page }) => {
  // Without a PDF renderer the server retries for about 25 seconds
  test.slow();
  await openPage(page, '/reports');

  await runNow(page, MONTHLY).click();

  await expect(row(page, /Last month Failed .*Manual/).first()).toBeVisible({
    timeout: 60_000,
  });
});

test('offers only the reports that are not scheduled yet', async ({ page }) => {
  await openPage(page, '/reports');

  const form = await openDialog(page, 'New Schedule', 'Add Report Schedule');
  await combobox(form, 'Report').click();

  await expect(listOptions(page)).toHaveText([YEARLY]);
});

test('adds and deletes a schedule', async ({ page }) => {
  const newSchedule = page.getByRole('button', { name: 'New Schedule' });

  await addYearlySchedule(page);
  await expect(row(page, YEARLY)).toContainText('1 recipient(s)');
  await expect(newSchedule).toBeDisabled();
  await deleteYearlySchedule(page);

  await expect(row(page, YEARLY)).toHaveCount(0);
  await expect(newSchedule).toBeEnabled();
});

test('updates the recipients of a schedule', async ({ page }) => {
  await addYearlySchedule(page);

  await openRow(page, YEARLY, '1 recipient(s)');
  const form = dialog(page, 'Update Report Schedule');
  await pickOptions(combobox(form, 'Select recipients'), [SEED.captain.name]);
  await submit(form, 'Update');

  await expectToast(page, 'Updated report schedule successfully');
  await expect(row(page, YEARLY)).toContainText('2 recipient(s)');
  await deleteYearlySchedule(page);
});
