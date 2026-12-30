import { expect, type Page, test } from '@playwright/test';

import {
  closeDialog,
  dialog,
  expectHeaders,
  expectToast,
  openDialog,
  openList,
  openPage,
  openRow,
  row,
  submit,
  uniqueName,
} from '../setup/helpers';

async function renameLocation(page: Page, from: string, to: string) {
  await openList(page, '/locations', from);
  const added = await openDialog(page, 'Add', 'Add Location');
  await added.getByLabel('Name').fill(from);
  await added.getByLabel('Address').fill('1 First Street');
  await submit(added, 'Add');
  await expectToast(page, 'Added location successfully');
  await closeDialog(added);
  await openRow(page, from, '1 First Street');
  const updated = dialog(page, 'Update Location');
  await updated.getByLabel('Name').fill(to);
  await submit(updated, 'Update');
  await expectToast(page, 'Updated location successfully');
}

test('records who changed what, with the values before and after', async ({
  page,
}) => {
  const before = uniqueName('Court');
  const after = uniqueName('Arena');
  await renameLocation(page, before, after);

  await openPage(page, '/audit-logs');
  await expectHeaders(page, [
    'When',
    'Who',
    'Page',
    'Action',
    'Record',
    'Outcome',
    'Changes',
  ]);
  const entry = row(page, /Me Locations Edit .* Success name/).first();
  await entry.getByRole('button', { name: 'name' }).click();

  const changes = dialog(page).getByRole('row', { name: /^name/i });
  await expect(changes).toContainText(before);
  await expect(changes).toContainText(after);
});

test('finds nothing for an unknown record', async ({ page }) => {
  await openList(page, '/audit-logs', 'no-such-record');

  await expect(
    page.getByText('Nothing recorded in these dates.'),
  ).toBeVisible();
});

test('filters by an action, and removes the filter above the table', async ({
  page,
}) => {
  const name = uniqueName('Gym');
  await renameLocation(page, name, uniqueName('Hall'));
  await openPage(page, '/audit-logs');

  await page.getByRole('button', { name: 'Filters' }).click();
  const filters = dialog(page, 'Advanced Filters');
  await filters.getByRole('searchbox').fill('locations');
  await filters.getByText('Edit', { exact: false }).click();
  await filters.getByRole('button', { name: /^Show \d+ entr/ }).click();

  await expect(page).toHaveURL(/action=locations\.edit/);
  await expect(row(page, /Locations Create/)).toHaveCount(0);

  await page
    .getByRole('button', { name: 'Remove filter: Locations · Edit' })
    .click();

  await expect(page).not.toHaveURL(/action=/);
  await expect(row(page, /Locations Create/).first()).toBeVisible();
});
