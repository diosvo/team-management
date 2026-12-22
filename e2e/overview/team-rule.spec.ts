import { expect, type Page, test } from '@playwright/test';

import { STORAGE_STATE } from '../setup/accounts';
import {
  expectTexts,
  expectToast,
  main,
  openPage,
  reloadPage,
  uniqueName,
} from '../setup/helpers';

// The club has a single rule, so the edits run one after another
test.describe.configure({ mode: 'default' });

const editor = (page: Page) => main(page).getByRole('textbox');
const action = (page: Page, name: string) =>
  main(page).getByRole('button', { name, exact: true });

async function addLine(page: Page, line: string) {
  await action(page, 'Edit').click();
  await editor(page).click();
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Enter');
  await page.keyboard.type(line);
}

test('shows the rule read-only with its last update', async ({ page }) => {
  await openPage(page, '/team-rule');

  await expectTexts(editor(page), ['Absence', 'Tournament Participation']);
  await expect(editor(page)).toHaveAttribute('contenteditable', 'false');
  await expect(page.getByText(/^Last updated on /)).toBeVisible();
});

test('discards an edit', async ({ page }) => {
  const line = uniqueName('Bring two balls');
  await openPage(page, '/team-rule');

  await addLine(page, line);
  await action(page, 'Cancel').click();

  await expect(editor(page)).toHaveAttribute('contenteditable', 'false');
  await expect(editor(page)).not.toContainText(line);
});

test('saves an edit that players can read', async ({ browser, page }) => {
  const line = uniqueName('Bring water');
  const context = await browser.newContext({
    storageState: STORAGE_STATE.player,
  });
  const playerPage = await context.newPage();
  await openPage(page, '/team-rule');

  await addLine(page, line);
  await action(page, 'Save').click();
  await expectToast(page, 'Updated rule successfully');
  await openPage(playerPage, '/team-rule');

  await expect(editor(playerPage)).toContainText(line);
  await context.close();
});

test('keeps an edit after a reload', async ({ page }) => {
  const line = uniqueName('Arrive early');
  await openPage(page, '/team-rule');

  await addLine(page, line);
  await action(page, 'Save').click();
  await expectToast(page, 'Updated rule successfully');
  await reloadPage(page);

  await expect(editor(page)).toContainText(line);
});
