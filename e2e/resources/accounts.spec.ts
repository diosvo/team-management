import { expect, type Page, test } from '@playwright/test';

import { SEED, SPARE } from '../setup/accounts';
import {
  closeDialog,
  deleteRow,
  dialog,
  expectHeaders,
  expectRows,
  expectToast,
  openDialog,
  openList,
  openPage,
  openRow,
  row,
  search,
  selectRow,
  submit,
  uniqueName,
} from '../setup/helpers';

async function addMemberWithoutEmail(page: Page, name: string) {
  await openList(page, '/accounts', name);
  const form = await openDialog(page, 'Add', 'Add Members');
  await form.getByRole('textbox', { name: 'Fullname' }).fill(name);
  await submit(form, 'Add member');
  await expectToast(page, `Added ${name}`);
  await closeDialog(form);
}

test('lists the accounts with their sign-in status', async ({ page }) => {
  await openPage(page, '/accounts');

  await expectHeaders(page, [
    'Name',
    'Email',
    'Role',
    'Status',
    'Sessions',
    'Last sign-in',
    'Added',
  ]);
  await search(page, SEED.coach.email);

  await expect(row(page, SEED.coach.name)).toContainText(/Coach.*Activated/);
});

test('leaves out selecting your own account', async ({ page }) => {
  await openList(page, '/accounts', SEED.admin.email);

  await expect(
    row(page, SEED.admin.name).getByRole('checkbox', { name: 'Select row' }),
  ).toBeDisabled();
});

test('adds several members who show up on the roster', async ({ page }) => {
  const [first, second] = [uniqueName('Twin'), uniqueName('Twin')];
  await openList(page, '/accounts', 'Twin');

  const form = await openDialog(page, 'Add', 'Add Members');
  await form.getByRole('textbox', { name: 'Fullname' }).fill(first);
  await submit(form, 'Add another');
  await form.getByRole('textbox', { name: 'Fullname' }).last().fill(second);
  await submit(form, 'Add 2 members');

  await expectToast(page, /^Added 2 members/);
  await closeDialog(form);
  await openList(page, '/roster', 'Twin');

  await expectRows(page, { shown: [first, second], hidden: [] });
});

test('refuses an email that another account uses', async ({ page }) => {
  await openPage(page, '/accounts');

  const form = await openDialog(page, 'Add', 'Add Members');
  await form.getByRole('textbox', { name: 'Fullname' }).fill('Copycat');
  await form.getByRole('textbox', { name: 'Email' }).fill(SEED.coach.email);
  await submit(form, 'Add member');

  await expect(
    form.getByRole('img', {
      name: 'This email is already used by another account',
    }),
  ).toBeVisible();
});

test('updates the name of an account', async ({ page }) => {
  const name = `${SPARE.account.name} Jr`;
  await openList(page, '/accounts', SPARE.account.email);

  await openRow(page, SPARE.account.email, SPARE.account.email);
  const form = dialog(page, 'Update Account');
  await form.getByLabel('Full name').fill(name);
  await submit(form, 'Update');

  await expectToast(page, 'Updated account successfully');
  await expect(row(page, SPARE.account.email)).toContainText(name);
});

test('deletes an unused account with a reason', async ({ page }) => {
  const name = uniqueName('Member');
  await addMemberWithoutEmail(page, name);

  await deleteRow(page, name);
  const form = dialog(page, 'Delete account');
  await expect(form.getByRole('button', { name: 'Delete' })).toBeDisabled();
  await form.getByLabel('Reason').fill('Added by mistake');
  await submit(form, 'Delete');

  await expectToast(page, 'Successfully deleted 1 account.');
  await expect(row(page, name)).toHaveCount(0);
});

test('keeps a member who has history', async ({ page }) => {
  await openList(page, '/accounts', SEED.captain.email);

  await deleteRow(page, SEED.captain.name);
  const form = dialog(page, 'Delete account');
  await form.getByLabel('Reason').fill('Left the club');
  await submit(form, 'Delete');

  await expectToast(page, /has recorded history, so they can’t be deleted/);
  await expect(row(page, SEED.captain.name)).toBeVisible();
});

test('offers the bulk actions for selected accounts', async ({ page }) => {
  await openList(page, '/accounts', SPARE.account.email);

  await selectRow(page, SPARE.account.email);

  for (const name of ['Send password link', 'Sign out everywhere']) {
    await expect(page.getByRole('button', { name })).toBeEnabled();
  }
});
