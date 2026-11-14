import { expect, type Page, test } from '@playwright/test';

import {
  fillDate,
  testCheckboxFilter,
  testCheckboxFilterReset,
  testDeleteWithCheckbox,
  testEmptyState,
  testSearchWithQueryParams,
  testTableHeaders,
} from '../setup/helpers';
import { DialogPOM, TablePOM } from '../setup/pom';

test.beforeEach(async ({ page }) => {
  await page.goto('/training');
});

test.describe('Training Sessions Page', () => {
  test('has correct title', async ({ page }) => {
    await expect(page).toHaveTitle(/Training Sessions/);
  });

  test('displays stats cards', async ({ page }) => {
    await expect(page.getByText('Completed Sessions')).toBeVisible();
    await expect(page.getByText('Average Attendance')).toBeVisible();
    await expect(page.getByText('Total Hours')).toBeVisible();
  });

  test('renders the table with headers', async ({ page }) => {
    await testTableHeaders(page, [
      'Date',
      'Time',
      'Type',
      'Location',
      'Status',
      'Checks',
      'Present Rate',
    ]);
  });

  test('displays empty state when no sessions found', async ({ page }) => {
    await testEmptyState(
      page,
      'NonExistentLocation12345',
      'No training sessions found',
    );
  });

  test('links to the session templates', async ({ page }) => {
    await page.getByRole('button', { name: 'Training pages' }).click();
    await page.getByRole('link', { name: 'Templates' }).click();
    await expect(page).toHaveURL(/\/training\/templates/);
    await expect(
      page.getByRole('heading', { level: 2, name: /Session Templates/ }),
    ).toBeVisible();
  });
});

test.describe('Training Sessions - Search and Filtering', () => {
  test('filters sessions by location and updates query params', async ({
    page,
  }) => {
    await testSearchWithQueryParams(page, 'Stadium', /q=Stadium/);
  });

  test('filters sessions by status', async ({ page }) => {
    await testCheckboxFilter(page, 'Status', 'Scheduled', /status=/);
  });

  test('filters sessions by draft status', async ({ page }) => {
    await testCheckboxFilter(page, 'Status', 'Draft', /status=draft/);
  });

  test('filters sessions by type', async ({ page }) => {
    await testCheckboxFilter(page, 'Type', 'Fitness', /type=fitness/);
  });

  test('opens on this year and filters sessions by date range', async ({
    page,
  }) => {
    const trigger = page.getByRole('button', { name: /^Time:/ });
    await expect(trigger).toHaveAccessibleName('Time: This year');

    await trigger.click();
    await page.getByRole('button', { name: 'Last month' }).click();

    await expect(page).toHaveURL(/from=\d{4}-\d{2}-\d{2}/);
    await expect(page).toHaveURL(/to=\d{4}-\d{2}-\d{2}/);
    await expect(trigger).toHaveAccessibleName('Time: Last month');
  });

  test('clears filters when reset is clicked', async ({ page }) => {
    await testCheckboxFilterReset(page, 'Status', 'Completed', /status=/);
  });
});

test.describe('Training Sessions - Pagination', () => {
  test('navigates to next page and updates query params', async ({ page }) => {
    await new TablePOM(page).navigateToNextPage();
  });
});

test.describe('New Training Session', () => {
  test('opens dialog and displays form', async ({ page }) => {
    await page.getByRole('button', { name: 'New Session' }).click();

    const dialog = page.getByRole('dialog');
    await expect(
      dialog.getByRole('heading', { name: 'Create Session' }),
    ).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: 'Date' })).toBeVisible();
    await expect(dialog.getByLabel('Start Time')).toBeVisible();
    await expect(dialog.getByLabel('End Time')).toBeVisible();
    await expect(dialog.getByText('Minimum Players')).toBeVisible();
    await expect(dialog.getByLabel('Notes / Objective')).toBeVisible();
  });

  test('defaults new sessions to a training draft', async ({ page }) => {
    await page.getByRole('button', { name: 'New Session' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('radio', { name: 'Training' })).toBeChecked();
    await expect(dialog.getByRole('radio', { name: 'Draft' })).toBeChecked();
  });

  test('validates time range (end time after start time)', async ({ page }) => {
    await page.getByRole('button', { name: 'New Session' }).click();

    await fillDate(page, 'Date', '2026-12-31');
    await page.getByLabel('Start Time').fill('18:00');
    await page.getByLabel('End Time').fill('16:00');

    await new DialogPOM(page).expectSubmitDisabled('Create');
  });

  test('closes dialog on close', async ({ page }) => {
    const dialog = new DialogPOM(page);
    await dialog.open('New Session');
    await dialog.close();
  });
});

test.describe('Update Training Session', () => {
  // The time cell: date, location and checks cells hold their own controls.
  // Skeleton rows render first; a data row has a selection checkbox.
  const openFirstSession = (page: Page) =>
    page
      .getByRole('row')
      .filter({ has: page.getByRole('checkbox', { name: 'Select row' }) })
      .first()
      .getByRole('cell')
      .nth(2)
      .click();

  test('opens dialog when clicking a table row', async ({ page }) => {
    await openFirstSession(page);
    await expect(
      page.getByRole('heading', { name: 'Update Session' }),
    ).toBeVisible();
  });

  test('pre-fills form with existing session data', async ({ page }) => {
    await openFirstSession(page);
    await expect(page.getByRole('textbox', { name: 'Date' })).not.toHaveValue(
      '',
    );
  });
});

test.describe('Delete Training Session', () => {
  test('selects and deletes sessions via checkboxes', async ({ page }) => {
    await testDeleteWithCheckbox(page, 'E2E', /Successfully deleted.*session/i);
  });
});

test.describe('Training Session Display', () => {
  test('displays time range in correct format', async ({ page }) => {
    const firstRow = new TablePOM(page).firstDataRow();
    await expect(firstRow.getByRole('cell').nth(2)).toHaveText(
      /\d{2}:\d{2}.*\d{2}:\d{2}/,
    );
  });

  test('displays present rate with tooltip', async ({ page }) => {
    const firstRow = new TablePOM(page).firstDataRow();
    const presentRate = firstRow.getByRole('cell').last().getByText(/\d+%/);
    await expect(presentRate).toBeVisible();

    await presentRate.hover();

    const tooltip = page.getByRole('tooltip');
    await expect(tooltip).toContainText(/On Time: \d+/);
    await expect(tooltip).toContainText(/Late: \d+/);
  });

  test('clicking date navigates to attendance for that day', async ({
    page,
  }) => {
    const dateLink = new TablePOM(page)
      .firstDataRow()
      .getByRole('link')
      .first();
    await expect(dateLink).toHaveAttribute(
      'href',
      /\/attendance\?from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}/,
    );
  });
});

test.describe('Training Sessions - Views', () => {
  test('switches between list and calendar views', async ({ page }) => {
    await page.getByRole('button', { name: 'Calendar view' }).click();
    await expect(page).toHaveURL(/view=calendar/);
    await expect(
      page.getByRole('complementary', { name: 'Conflict panel' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'List view' }).click();
    await expect(page).not.toHaveURL(/view=calendar/);
    await expect(
      page.getByRole('columnheader', { name: 'Checks' }),
    ).toBeVisible();
  });
});
