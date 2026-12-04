import { expect, type Locator, type Page, test } from '@playwright/test';
import { addDays, addWeeks, format, startOfWeek } from 'date-fns';

import { fillDate, uniqueName } from '../setup/helpers';

/**
 * E2E coverage:
 * - Generates draft sessions from a weekly template
 * - Applies template edits to upcoming sessions
 * - Displays scheduling conflicts
 * - Publishes the week with an override reason
 *
 * Sessions use the `recovery` type, allowing cleanup by type.
 */
test.describe.configure({ mode: 'serial' });

const TEMPLATE = uniqueName('E2E Recovery');
const VENUE = 'Sân Hoa Viên';
const iso = (date: Date) => format(date, 'yyyy-MM-dd');

// Generating two weeks always covers next week's Wednesday.
const nextMonday = startOfWeek(addWeeks(new Date(), 1), { weekStartsOn: 1 });
const NEXT_WEEK = `from=${iso(nextMonday)}&to=${iso(addDays(nextMonday, 6))}`;

const NEXT_WEDNESDAY = iso(addDays(nextMonday, 2));

async function pickVenue(dialog: Locator) {
  const page = dialog.page();
  await dialog.getByRole('combobox', { name: 'Select locations' }).click();
  // Chakra keeps the portal'd list aria-hidden behind the modal.
  await page
    .locator('[role=listbox][data-state=open]')
    .getByRole('option', { includeHidden: true, name: new RegExp(`^${VENUE}`) })
    .click();
}

const templateRow = (page: Page) =>
  page.getByRole('row').filter({ hasText: TEMPLATE });

async function deleteRecoverySessions(page: Page) {
  await page.goto(
    `/training?type=recovery&from=${iso(new Date())}&to=${iso(addWeeks(new Date(), 8))}`,
  );
  const rows = page.getByRole('checkbox', { name: 'Select row' });
  await page.waitForLoadState('networkidle');
  if ((await rows.count()) === 0) return;

  await page
    .getByRole('checkbox', { name: 'Select all rows' })
    .click({ force: true });
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText(/Successfully deleted/)).toBeVisible();
}

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage({
    storageState: 'playwright/.auth/admin.json',
  });
  await deleteRecoverySessions(page);
  await page.close();
});

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage({
    storageState: 'playwright/.auth/admin.json',
  });
  await deleteRecoverySessions(page);

  // Every template this spec ever created, including ones from a crashed run.
  await page.goto('/training/templates');
  await page.waitForLoadState('networkidle');
  const rows = page.getByRole('row').filter({ hasText: 'E2E Recovery' });
  const count = await rows.count();
  for (let i = 0; i < count; i++) {
    await rows
      .nth(i)
      .getByRole('checkbox', { name: 'Select row' })
      .click({ force: true });
  }
  if (count > 0) {
    await page.getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText(/Successfully deleted/)).toBeVisible();
  }
  await page.close();
});

test('adds a weekly template', async ({ page }) => {
  await page.goto('/training/templates');
  await expect(page).toHaveTitle(/Session Templates/);

  await page.getByRole('button', { name: 'Add' }).click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('heading', { name: 'Add Template' }),
  ).toBeVisible();

  await dialog.getByLabel('Name').fill(TEMPLATE);
  await dialog.getByText('Recovery', { exact: true }).click();
  await dialog.getByRole('combobox', { name: 'Day' }).click();
  await page
    .locator('[role=listbox][data-state=open]')
    .getByRole('option', { includeHidden: true, name: 'Wednesday' })
    .click();
  await dialog.getByLabel('Start Time').fill('06:00');
  await dialog.getByLabel('End Time').fill('07:00');
  await pickVenue(dialog);
  await dialog.getByRole('button', { name: 'Add' }).click();

  await expect(page.getByText('Created session template')).toBeVisible();
  // Add dialogs stay open for the next entry.
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(templateRow(page)).toContainText('Wednesday 06:00-07:00');
  await expect(templateRow(page)).toContainText('Weekly');
});

test('generates drafts and skips weeks already generated', async ({ page }) => {
  await page.goto('/training/templates');
  await templateRow(page).getByRole('button', { name: 'Generate' }).click();

  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('heading', { name: `Generate from ${TEMPLATE}` }),
  ).toBeVisible();

  const weeks = dialog.getByRole('spinbutton');
  await weeks.fill('2');
  await weeks.blur();

  // Nothing else books the venue at 06:00.
  await expect(dialog.getByText('Clear').first()).toBeVisible();

  const create = dialog.getByRole('button', { name: /^Create \d+ drafts?$/ });
  await expect(create).toBeEnabled();
  await create.click();
  await expect(page.getByText(/^Created \d+ draft sessions?$/)).toBeVisible();

  // A second run has nothing new to create.
  await templateRow(page).getByRole('button', { name: 'Generate' }).click();
  await page.getByRole('spinbutton').fill('2');
  await page.getByRole('spinbutton').blur();
  await expect(page.getByText(/already generated/)).toBeVisible();
  await expect(
    page.getByRole('dialog').getByRole('button', { name: 'Create 0 drafts' }),
  ).toBeDisabled();
});

test('carries template edits over to upcoming sessions', async ({ page }) => {
  await page.goto('/training/templates');
  await templateRow(page).getByRole('cell').nth(1).click();

  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Start Time').fill('06:30');

  await expect(dialog.getByText('What changed?')).toBeVisible();
  await expect(dialog.getByText(/You changed: start time\./)).toBeVisible();
  await expect(
    dialog.getByRole('checkbox', { name: 'Apply these changes to them' }),
  ).toBeChecked();

  await dialog.getByRole('button', { name: 'Update' }).click();
  await expect(
    page.getByText(/^Updated template and \d+ upcoming sessions?$/),
  ).toBeVisible();
});

test('explains a clash in the conflict panel', async ({ page }) => {
  // A second recovery session at the same slot double-books the team.
  await page.goto('/training');
  await page.getByRole('button', { name: 'New Session' }).click();
  const dialog = page.getByRole('dialog');
  await fillDate(page, 'Date', NEXT_WEDNESDAY);
  await dialog.getByLabel('Start Time').fill('06:30');
  await dialog.getByLabel('End Time').fill('07:00');
  await dialog.getByText('Recovery', { exact: true }).click();
  await pickVenue(dialog);
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(
    page.getByText('Created training session successfully'),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();

  await page.goto(`/training?view=calendar&${NEXT_WEEK}&type=recovery`);
  const cards = page.getByRole('button', { name: /06:30 - 07:00.*Recovery/ });
  await expect(cards).toHaveCount(2);
  await cards.first().click();

  const panel = page.getByRole('complementary', { name: 'Conflict panel' });
  await expect(panel.getByText('Session checks')).toBeVisible();
  await expect(
    panel.getByText(/Overlaps another recovery session \(06:30-07:00\)/),
  ).toBeVisible();
  await expect(
    panel.getByText('Draft: not published to the team yet.'),
  ).toBeVisible();
  await expect(
    panel.getByRole('button', { name: 'Publish anyway...' }),
  ).toBeVisible();
});

test('publishes the week with an override reason', async ({ page }) => {
  await page.goto(`/training?view=calendar&${NEXT_WEEK}&type=recovery`);

  await page.getByRole('button', { name: /^Publish week \(\d+\)$/ }).click();

  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('heading', { name: 'Publish Sessions' }),
  ).toBeVisible();
  await expect(dialog.getByText(/with blocking conflicts/)).toBeVisible();

  const publish = dialog.getByRole('button', { name: 'Publish anyway' });
  await expect(publish).toBeDisabled();

  await dialog.getByLabel('Override reason').fill('E2E: shared slot');
  await publish.click();

  await expect(page.getByText(/^Published \d+ sessions?$/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: /06:30 - 07:00.*Recovery/ }).first(),
  ).toContainText('Scheduled');

  await page
    .getByRole('button', { name: /06:30 - 07:00.*Recovery/ })
    .first()
    .click();
  await expect(
    page.getByText('Published with override: E2E: shared slot'),
  ).toBeVisible();
});
