import { expect, type Locator, type Page, test } from '@playwright/test';

import { SEED, STORAGE_STATE } from '../setup/accounts';
import {
  combobox,
  expectToast,
  main,
  openPage,
  pickOption,
  pickOptions,
  reloadPage,
  row,
  submit,
} from '../setup/helpers';

const LEAGUE = 'Autumn Cup';
const EXPORTS = ['CSV', 'PDF', 'Save'];

const preview = (page: Page) =>
  page
    .locator('.chakra-card__root')
    .filter({ has: page.getByRole('heading', { name: 'Preview' }) });

async function register(page: Page) {
  await openPage(page, '/registration');
  await main(page).getByRole('button', { name: 'Select all' }).click();
  await pickOption(combobox(page, 'Select leagues'), LEAGUE);
}

async function downloadName(scope: Locator, button: string) {
  const [download] = await Promise.all([
    scope.page().waitForEvent('download'),
    submit(scope, button),
  ]);
  return download.suggestedFilename();
}

test('has nothing to export at first', async ({ page }) => {
  await openPage(page, '/registration');

  await expect(page.getByText('Nothing to preview yet')).toBeVisible();
  for (const name of EXPORTS) {
    await expect(preview(page).getByRole('button', { name })).toBeDisabled();
  }
});

test('selects and clears the active players', async ({ page }) => {
  await openPage(page, '/registration');

  await main(page).getByRole('button', { name: 'Select all' }).click();
  await expect(page.getByText(/^[1-9]\d* selected$/)).toBeVisible();
  await submit(main(page), 'Clear');

  await expect(page.getByText('0 selected')).toBeVisible();
});

test('previews the chosen player for the league', async ({ page }) => {
  await openPage(page, '/registration');

  await pickOptions(combobox(page, 'Select players'), [SEED.captain.name]);
  await pickOption(combobox(page, 'Select leagues'), LEAGUE);

  await expect(
    preview(page).getByRole('cell', { name: SEED.captain.name }),
  ).toBeVisible();
  for (const name of EXPORTS) {
    await expect(preview(page).getByRole('button', { name })).toBeEnabled();
  }
});

for (const format of ['CSV', 'PDF']) {
  test(`downloads the registration as ${format}`, async ({ page }) => {
    await register(page);

    const filename = await downloadName(preview(page), format);

    expect(filename).toMatch(new RegExp(`\\.${format}$`, 'i'));
    await expectToast(page, `${format} downloaded`);
  });
}

test('keeps a saved registration after a reload', async ({ page }) => {
  await register(page);

  await submit(preview(page), 'Save');
  await expectToast(page, 'Registration saved');
  await reloadPage(page);

  await expect(row(page, LEAGUE)).toBeVisible();
});

test('filters the saved registrations', async ({ page }) => {
  await register(page);
  await submit(preview(page), 'Save');
  await expect(row(page, LEAGUE)).toBeVisible();

  await page.getByPlaceholder('Filter by name...').fill('No such league');

  await expect(row(page, LEAGUE)).toHaveCount(0);
});

test('downloads and removes a saved registration', async ({ page }) => {
  await register(page);
  await submit(preview(page), 'Save');

  const filename = await downloadName(row(page, LEAGUE), 'Download');
  await submit(row(page, LEAGUE), 'Remove');

  expect(filename).toMatch(/\.pdf$/);
  await expectToast(page, 'Registration removed');
  await expect(row(page, LEAGUE)).toHaveCount(0);
});

test.describe('As a player', () => {
  test.use({ storageState: STORAGE_STATE.player });

  test('cannot fill in a registration', async ({ page }) => {
    await openPage(page, '/registration');

    await expect(
      main(page).getByRole('button', { name: 'Select all' }),
    ).toBeDisabled();
    await expect(combobox(page, 'Select players')).toBeDisabled();
  });
});
