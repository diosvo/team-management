import { expect, type Page, test } from '@playwright/test';
import { addDays, startOfWeek } from 'date-fns';

import { STORAGE_STATE } from '../setup/accounts';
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
  isoDay,
  isoIn,
  openDialog,
  openPage,
  openRow,
  pickOption,
  pickRange,
  rangeTrigger,
  resetFilters,
  row,
  submit,
} from '../setup/helpers';

const VENUE = 'Nhà thi đấu Rạch Miễu';
const CREATED = 'Created training session successfully';

/** Creates a session on `day` and opens the list for that day alone. */
async function createSession(page: Page, day: string, status = 'Draft') {
  await openPage(page, `/training?from=${day}&to=${day}`);
  const form = await openDialog(page, 'New Session', 'Create Session');
  await fillDate(form, 'Date', day);
  await form.getByLabel('Start Time').fill('18:00');
  await form.getByLabel('End Time').fill('19:30');
  await pickOption(combobox(form, 'Select locations'), VENUE);
  await chooseRadio(form, 'Type', 'Recovery');
  await chooseRadio(form, 'Status', status);
  await submit(form, 'Create');
  await expectToast(page, CREATED);
  await closeDialog(form);
}

/** Each calendar test owns a week that far ahead. */
function weekAhead(weeks: number) {
  const monday = addDays(
    startOfWeek(new Date(), { weekStartsOn: 1 }),
    weeks * 7,
  );
  return {
    day: isoDay(addDays(monday, 2)),
    url: `/training?view=calendar&from=${isoDay(monday)}&to=${isoDay(addDays(monday, 6))}`,
  };
}

const session = (page: Page) =>
  page.getByRole('button', { name: /^18:00 - 19:30/ });

const panel = (page: Page) =>
  page.getByRole('complementary', { name: 'Conflict panel' });

test('shows the stats and the list', async ({ page }) => {
  await openPage(page, '/training');

  await expectTexts(page, [
    'Completed Sessions',
    'Average Attendance',
    'Total Hours',
  ]);
  await expectHeaders(page, [
    'Date',
    'Type',
    'Time',
    'Location',
    'Status',
    'Checks',
    'Present Rate',
  ]);
});

test('narrows the list to a time range', async ({ page }) => {
  await openPage(page, '/training');

  await pickRange(page, 'Time', 'Last month');

  await expect(rangeTrigger(page, 'Time')).toHaveText('Last month');
  await expect(page).toHaveURL(/from=\d{4}-\d{2}-01/);
});

test('filters by status', async ({ page }) => {
  await openPage(page, '/training');

  await applyFilters(page, ['Completed']);
  await expect(dataRows(page).filter({ hasNotText: 'Completed' })).toHaveCount(
    0,
  );
  await resetFilters(page);

  await expect(page).not.toHaveURL(/status=/);
});

test('needs an end time after the start time', async ({ page }) => {
  await openPage(page, '/training');

  const form = await openDialog(page, 'New Session', 'Create Session');
  await form.getByLabel('Start Time').fill('19:00');
  await form.getByLabel('End Time').fill('18:00');

  await expect(form.getByRole('button', { name: 'Create' })).toBeDisabled();
});

test('creates a session as a draft', async ({ page }) => {
  await createSession(page, isoIn(400));

  await expect(row(page, VENUE)).toContainText(/18:00.*19:30/);
  await expect(row(page, VENUE)).toContainText('Draft');
});

test('updates a session', async ({ page }) => {
  await createSession(page, isoIn(401));

  await openRow(page, VENUE, '18:00');
  const form = dialog(page, 'Update Session');
  await form.getByLabel('End Time').fill('20:00');
  await submit(form, 'Update');

  await expectToast(page, 'Updated training session successfully');
  await expect(row(page, VENUE)).toContainText('20:00');
});

test('deletes a session', async ({ page }) => {
  await createSession(page, isoIn(402));

  await deleteRow(page, VENUE);

  await expectToast(page, 'Successfully deleted 1 session.');
  await expect(row(page, VENUE)).toHaveCount(0);
});

test('switches between the list and the calendar', async ({ page }) => {
  await openPage(page, '/training');

  await page.getByRole('button', { name: 'Calendar view' }).click();
  await expect(page.getByRole('region', { name: /^Monday/ })).toBeVisible();
  await page.getByRole('button', { name: 'List view' }).click();

  await expect(page.getByRole('table')).toBeVisible();
});

test('explains why two sessions clash', async ({ page }) => {
  const { day, url } = weekAhead(60);
  await createSession(page, day);
  await createSession(page, day);
  await openPage(page, url);

  await session(page).first().click();

  await expect(session(page)).toHaveCount(2);
  await expect(panel(page)).toContainText(
    'Overlaps another recovery session (18:00-19:30)',
  );
  await expect(
    panel(page).getByRole('button', { name: 'Publish anyway...' }),
  ).toBeVisible();
});

test('publishes a clashing week only with a reason', async ({ page }) => {
  const { day, url } = weekAhead(62);
  await createSession(page, day);
  await createSession(page, day);
  await openPage(page, url);

  await page.getByRole('button', { name: 'Publish week (2)' }).click();
  const form = dialog(page, 'Publish Sessions');
  await expect(
    form.getByRole('button', { name: 'Publish anyway' }),
  ).toBeDisabled();
  await form.getByLabel('Override reason').fill('Shared court');
  await submit(form, 'Publish anyway');
  await expectToast(page, 'Published 2 sessions');
  await session(page).first().click();

  await expect(panel(page)).toContainText(
    'Published with override: Shared court',
  );
});

test('reaches the players once published', async ({ browser, page }) => {
  const day = isoIn(403);
  const context = await browser.newContext({
    storageState: STORAGE_STATE.player,
  });
  const playerPage = await context.newPage();
  await createSession(page, day, 'Scheduled');

  await openPage(playerPage, `/training?from=${day}&to=${day}`);

  await expect(row(playerPage, VENUE)).toContainText('Scheduled');
  await context.close();
});

test('leads from a completed session to its attendance', async ({ page }) => {
  await openPage(page, '/training');
  await applyFilters(page, ['Completed']);

  await dataRows(page).first().getByRole('link').first().click();

  await expect(page).toHaveURL(/\/attendance\?from=/);
  await expect(dataRows(page)).toHaveCount(10);
});
