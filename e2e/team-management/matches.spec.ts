import { expect, type Page, test } from '@playwright/test';

import {
  applyFilters,
  chooseRadio,
  closeDialog,
  combobox,
  dataRows,
  deleteRow,
  dialog,
  expectHeaders,
  expectTexts,
  expectToast,
  fillDate,
  openDialog,
  openPage,
  openRow,
  pickOption,
  pickRange,
  rangeTrigger,
  resetFilters,
  row,
  search,
  seedRange,
  submit,
  uniqueDay,
} from '../setup/helpers';

const OPPONENT = 'CLB Bóng rổ Đà Lạt';
const VENUE = 'Nhà thi đấu Phú Thọ';

/** Schedules a match on `day` and opens the list for that day alone. */
async function scheduleMatch(page: Page, day: string) {
  await openPage(page, `/matches?from=${day}&to=${day}`);
  const form = await openDialog(page, 'Add', 'Add match');
  await pickOption(combobox(form, 'Select opponents'), OPPONENT);
  await fillDate(form, 'Date', day);
  await form.getByLabel('Time').fill('19:00');
  await pickOption(combobox(form, 'Select locations'), VENUE);
  await submit(form, 'Add');
  await expectToast(page, 'Added match successfully');
  await closeDialog(form);
}

test('shows the stats and the list', async ({ page }) => {
  await openPage(page, '/matches');

  await expectTexts(page, [
    'Total Matches',
    'Avg Win Rate',
    'Avg Points/Game',
    'Win Streak',
  ]);
  await expectHeaders(page, [
    'Opponent',
    'League',
    'Status',
    'Score',
    'Result',
    'Location',
    'Date',
  ]);
});

test('filters by type and status', async ({ page }) => {
  await openPage(page, `/matches?${seedRange()}`);

  await applyFilters(page, ['Friendly', 'Completed']);
  await expect(page).toHaveURL(/match_type=friendly/);
  await expect(page.getByRole('cell', { name: 'Scheduled' })).toHaveCount(0);
  await resetFilters(page);

  await expect(page).not.toHaveURL(/match_type=|status=/);
});

test('searches by opponent', async ({ page }) => {
  await openPage(page, `/matches?${seedRange()}`);

  await search(page, 'Phú Nhuận');

  await expect(dataRows(page).filter({ hasNotText: 'Phú Nhuận' })).toHaveCount(
    0,
  );
  await expect(row(page, 'Phú Nhuận').first()).toBeVisible();
});

test('narrows the list to a time range', async ({ page }) => {
  await openPage(page, '/matches');

  await pickRange(page, 'Time', 'Last year');

  await expect(rangeTrigger(page, 'Time')).toHaveText('Last year');
  await expect(page).toHaveURL(/from=\d{4}-01-01/);
});

test('schedules a match without a score', async ({ page }) => {
  const day = uniqueDay();

  await scheduleMatch(page, day);

  await expect(row(page, OPPONENT)).toContainText('Scheduled');
  await expect(row(page, OPPONENT)).toContainText(VENUE);
});

test('asks for the score once a match is completed', async ({ page }) => {
  await openPage(page, '/matches');

  const form = await openDialog(page, 'Add', 'Add match');
  await expect(form.getByLabel('Our Score')).toHaveCount(0);
  await chooseRadio(form, 'Status', 'Completed');

  await expect(form.getByLabel('Our Score')).toBeVisible();
  await expect(form.getByLabel('Their Score')).toBeVisible();
});

test('records the result of a match', async ({ page }) => {
  await scheduleMatch(page, uniqueDay());

  await openRow(page, OPPONENT, 'Scheduled');
  const form = dialog(page, 'Update match');
  await chooseRadio(form, 'Status', 'Completed');
  await form.getByRole('spinbutton', { name: 'Our Score' }).fill('82');
  await form.getByRole('spinbutton', { name: 'Their Score' }).fill('71');
  await submit(form, 'Update');

  await expectToast(page, 'Updated match successfully');
  await expect(row(page, OPPONENT)).toContainText(/Win.*82 - 71/);
});

test('deletes a match', async ({ page }) => {
  await scheduleMatch(page, uniqueDay());

  await deleteRow(page, OPPONENT);

  await expectToast(page, 'Successfully deleted 1 match.');
  await expect(row(page, OPPONENT)).toHaveCount(0);
});

test('leads from a played match to its box score', async ({ page }) => {
  await openPage(page, `/matches?${seedRange()}`);

  await page.getByRole('link', { name: 'Record box score' }).first().click();

  await expect(page).toHaveURL(/\/matches\/stats\?match=[\w-]{36}/);
  await expect(combobox(page, 'Match')).not.toHaveText('Pick a played match');
});
