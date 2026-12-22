import { expect, type Page, test } from '@playwright/test';

import { SEED } from '../setup/accounts';
import {
  combobox,
  expectToast,
  main,
  openPage,
  pickOption,
  pickOptions,
  reloadPage,
  submit,
} from '../setup/helpers';

// Both edits use the only kind of match left without a box score
test.describe.configure({ mode: 'default' });

const stat = (page: Page, name: string) =>
  page.getByRole('spinbutton', { name: `${name} for ${SEED.player.name}` });

async function recordPoints(page: Page, points: string) {
  await openPage(page, '/matches/stats');
  await pickOption(combobox(page, 'Match'), /Not recorded/);
  await pickOptions(combobox(page, 'Select players'), [SEED.player.name]);
  await stat(page, 'Points').fill(points);
  await stat(page, 'Rebounds').fill('7');
}

test('needs a match before anything else', async ({ page }) => {
  await openPage(page, '/matches/stats');

  await expect(page.getByText('No players on the sheet')).toBeVisible();
  await expect(combobox(page, 'Select players')).toBeDisabled();
  await expect(main(page).getByRole('button', { name: 'Save' })).toBeDisabled();
});

test('shows the sheet of a recorded match', async ({ page }) => {
  await openPage(page, '/matches/stats');

  await pickOption(combobox(page, 'Match'), /10 recorded/);

  await expect(
    page.getByRole('spinbutton', { name: /^Points for / }),
  ).toHaveCount(10);
});

test('takes a player off the sheet', async ({ page }) => {
  await recordPoints(page, '12');

  await page
    .getByRole('button', { name: `Remove "${SEED.player.name}"?` })
    .click();

  await expect(page.getByText('No players on the sheet')).toBeVisible();
});

test('keeps the saved stats after a reload', async ({ page }) => {
  await recordPoints(page, '21');

  await submit(main(page), 'Save');
  await expectToast(page, 'Saved box score for 1 player');
  await reloadPage(page);

  await expect(stat(page, 'Points')).toHaveValue('21');
  await expect(stat(page, 'Rebounds')).toHaveValue('7');
});
