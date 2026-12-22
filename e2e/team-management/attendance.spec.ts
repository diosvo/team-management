import { expect, type Page, test } from '@playwright/test';

import { SEED, STORAGE_STATE } from '../setup/accounts';
import { latestCompletedSessionDay } from '../setup/db';
import {
  applyFilters,
  combobox,
  dataRows,
  deleteRow,
  expectHeaders,
  expectTexts,
  expectToast,
  fillDate,
  openDialog,
  openPage,
  pickOption,
  pickRange,
  rangeTrigger,
  resetFilters,
  row,
  search,
  selectRow,
  submit,
  uniqueDay,
} from '../setup/helpers';

const openDay = (page: Page, day: string) =>
  openPage(page, `/attendance?from=${day}&to=${day}`);

const openLatestSession = async (page: Page) =>
  openDay(page, await latestCompletedSessionDay());

async function markAbsent(page: Page, day: string, reason: string) {
  await openPage(page, '/attendance');
  const form = await openDialog(
    page,
    'Mark Attendance',
    'Mark Bulk Attendance',
  );
  await fillDate(form, 'Date', day);
  await pickOption(combobox(form, 'Select players'), SEED.player.name);
  await form.getByPlaceholder('...', { exact: true }).fill(reason);
  await submit(form, 'Submit');
  await expectToast(page, 'Submitted leave requests for 1 player.');
  await expect(form).toBeHidden();
}

async function requestLeave(page: Page, day: string, reason: string) {
  await openPage(page, '/attendance');
  const form = await openDialog(
    page,
    'Submit Leave Request',
    'Submit Leave Request',
  );
  await fillDate(form, 'Date', day);
  await form.getByLabel('Reason').fill(reason);
  const sent = page.waitForResponse(
    (response) => response.request().method() === 'POST',
  );
  await submit(form, 'Submit');
  await sent;
}

test('sums up the latest session', async ({ page }) => {
  await openLatestSession(page);

  await expectTexts(page, ['On Time', 'Late Entry', 'Absent', 'Present Rate']);
  await expectHeaders(page, [
    'Date',
    'Name',
    'Status',
    'Reason',
    'Last Updated',
  ]);
  await expect(dataRows(page)).toHaveCount(10);
});

test('filters by status from a stat card', async ({ page }) => {
  await openLatestSession(page);

  await page.getByRole('button', { name: /^On Time/ }).click();

  await expect(page).toHaveURL(/status=on_time/);
  await expect(dataRows(page).filter({ hasNotText: 'On Time' })).toHaveCount(0);
});

test('filters by status in the drawer', async ({ page }) => {
  await openLatestSession(page);

  await applyFilters(page, ['Absent']);
  await expect(dataRows(page).filter({ hasNotText: 'Absent' })).toHaveCount(0);
  await resetFilters(page);

  await expect(dataRows(page)).toHaveCount(10);
});

test('searches by player', async ({ page }) => {
  await openLatestSession(page);

  await search(page, 'Khang');

  await expect(dataRows(page)).toHaveCount(1);
  await expect(row(page, SEED.captain.name)).toBeVisible();
});

test('goes back to today', async ({ page }) => {
  await openLatestSession(page);

  await pickRange(page, 'Date', 'Today');

  await expect(rangeTrigger(page, 'Date')).toHaveText('Today');
});

test('marks a player absent and jumps to that day', async ({ page }) => {
  const day = uniqueDay();

  await markAbsent(page, day, 'Family wedding');

  await expect(page).toHaveURL(new RegExp(`from=${day}`));
  await expect(row(page, SEED.player.name)).toContainText(
    /Absent.*Family wedding/,
  );
});

test('changes the status of a record', async ({ page }) => {
  await markAbsent(page, uniqueDay(), 'Traffic');

  await selectRow(page, SEED.player.name);
  await page.getByRole('button', { name: 'Late', exact: true }).click();

  await expectToast(page, 'Updated 1 attendance record successfully');
  await expect(row(page, SEED.player.name)).toContainText('Late');
});

test('deletes a record', async ({ page }) => {
  await markAbsent(page, uniqueDay(), 'Wrong day');

  await deleteRow(page, SEED.player.name);

  await expectToast(page, /deleted 1 attendance record/i);
  await expect(row(page, SEED.player.name)).toHaveCount(0);
});

test.describe('As a player', () => {
  test.use({ storageState: STORAGE_STATE.player });

  test('requests leave, which counts as absent', async ({ page }) => {
    const day = uniqueDay();

    await requestLeave(page, day, 'Midterm exams');
    await openDay(page, day);

    await expect(row(page, SEED.player.name)).toContainText(
      /Absent.*Midterm exams/,
    );
  });

  test('keeps the first request for a day', async ({ page }) => {
    const day = uniqueDay();
    await requestLeave(page, day, 'First reason');

    await requestLeave(page, day, 'Second reason');
    await openDay(page, day);

    await expect(row(page, SEED.player.name)).toContainText('First reason');
    await expect(page.getByText('Second reason')).toHaveCount(0);
  });
});
