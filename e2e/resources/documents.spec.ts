import { expect, type Page, test } from '@playwright/test';

import { STORAGE_STATE } from '../setup/accounts';
import {
  applyFilters,
  chooseRadio,
  closeDialog,
  dialog,
  expectToast,
  main,
  openDialog,
  openList,
  openPage,
  submit,
  toggle,
  uniqueName,
} from '../setup/helpers';

const driveLink = () =>
  `https://drive.google.com/file/d/${crypto.randomUUID()}/view`;

const card = (page: Page, title: string) =>
  main(page).locator('.chakra-card__root').filter({ hasText: title });

async function addDocument(
  page: Page,
  { title, url = driveLink() }: { title: string; url?: string },
) {
  await openList(page, '/documents', title);
  const form = await openDialog(page, 'Add', 'Add Document');
  await form.getByLabel('Title').fill(title);
  await form.getByLabel('Google Drive link').fill(url);
  await chooseRadio(form, 'Type', 'Tactic');
  await submit(form, 'Add');
  await expectToast(page, 'Added document successfully');
  await closeDialog(form);
}

test('accepts only Google Drive links', async ({ page }) => {
  await openPage(page, '/documents');

  const form = await openDialog(page, 'Add', 'Add Document');
  await form.getByLabel('Title').fill('Playbook');
  await form.getByLabel('Google Drive link').fill('https://example.com/file');

  await expect(form.getByRole('button', { name: 'Add' })).toBeDisabled();
});

test('adds a document that members can open but not edit', async ({
  browser,
  page,
}) => {
  const title = uniqueName('Zone defence');
  const context = await browser.newContext({
    storageState: STORAGE_STATE.player,
  });
  const playerPage = await context.newPage();
  await addDocument(page, { title });

  await openList(playerPage, '/documents', title);

  await expect(
    playerPage.getByRole('button', { name: `Play ${title}` }),
  ).toBeVisible();
  await expect(
    playerPage.getByRole('button', { name: `Edit ${title}` }),
  ).toBeHidden();
  await context.close();
});

test('refuses a link that is already listed', async ({ page }) => {
  const url = driveLink();
  await addDocument(page, { title: uniqueName('Zone defence'), url });

  const form = await openDialog(page, 'Add', 'Add Document');
  await form.getByLabel('Title').fill(uniqueName('Same file'));
  await form.getByLabel('Google Drive link').fill(url);
  await submit(form, 'Add');

  await expectToast(page, 'This Drive link is already in the list.');
});

test('filters by type', async ({ page }) => {
  const title = uniqueName('Zone defence');
  await addDocument(page, { title });

  await applyFilters(page, ['Album']);
  await expect(card(page, title)).toHaveCount(0);
  await applyFilters(page, ['Tactic']);

  await expect(card(page, title)).toBeVisible();
});

test('updates a document', async ({ page }) => {
  const title = uniqueName('Zone defence');
  await addDocument(page, { title });

  await page.getByRole('button', { name: `Edit ${title}` }).click();
  const form = dialog(page, 'Update Document');
  await form.getByLabel('Title').fill(`${title} v2`);
  await submit(form, 'Update');

  await expectToast(page, 'Updated document successfully');
  await expect(card(page, `${title} v2`)).toBeVisible();
});

test('deletes a document', async ({ page }) => {
  const title = uniqueName('Zone defence');
  await addDocument(page, { title });

  await toggle(
    card(page, title).getByRole('checkbox', { name: 'Select document' }),
  );
  await page.getByRole('button', { name: 'Delete', exact: true }).click();

  await expectToast(page, 'Successfully deleted 1 document.');
  await expect(card(page, title)).toHaveCount(0);
});
