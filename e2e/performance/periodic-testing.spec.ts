import { expect, type Page, test } from '@playwright/test';

import { SEED } from '../setup/accounts';
import {
  combobox,
  expectHeaders,
  expectTexts,
  expectToast,
  listOptions,
  main,
  openPage,
  pickOptions,
  reloadPage,
  row,
  search,
  submit,
} from '../setup/helpers';

const TEST = 'Beep test';

// The date select has no accessible name
const dateSelect = (page: Page) => main(page).getByRole('combobox');

async function openResults(page: Page, position: 'newest' | 'oldest') {
  await openPage(page, '/periodic-testing');
  await dateSelect(page).click();
  const dates = listOptions(page);
  await (position === 'newest' ? dates.first() : dates.last()).click();
  await expect(page).toHaveURL(/date=/);
  // The previous day stays on screen until the picked one loads
  await expect(page.locator('table[aria-busy="false"]')).toBeVisible();
}

async function scoreCell(page: Page, player: string) {
  // The player may sit on the second page
  await search(page, player);
  const header = page.getByRole('columnheader', { name: TEST });
  const column = await header.evaluate(
    (cell) => (cell as HTMLTableCellElement).cellIndex,
  );
  return row(page, player).getByRole('cell').nth(column);
}

async function editScore(page: Page, player: string, score: string) {
  const cell = await scoreCell(page, player);
  await cell.click();
  await cell.getByRole('textbox').fill(score);
  await cell.getByRole('textbox').press('Enter');
}

test('opens on the most recent test date', async ({ page }) => {
  await openPage(page, '/periodic-testing');

  await expect(dateSelect(page)).toHaveText(/\d{2}\/\d{2}\/\d{4}/);
  await search(page, SEED.player.name);
  await expect(row(page, SEED.player.name)).toBeVisible();
});

test('shows one column per test', async ({ page }) => {
  await openResults(page, 'oldest');

  await expectTexts(page, ['Players Joined', 'Completed Tests']);
  await expectHeaders(page, [
    'Player',
    '1-minute push-ups(reps)',
    '20m sprint(seconds)',
    'Beep test(points)',
    'Free throw percentage(percent)',
    'Standing long jump(meters)',
  ]);
});

test('updates a score in place', async ({ page }) => {
  await openResults(page, 'oldest');

  await editScore(page, SEED.player.name, '11.5');
  await expectToast(page, 'Test result updated successfully');
  await reloadPage(page);

  await expect(await scoreCell(page, SEED.player.name)).toHaveText('11.5');
});

test('deletes a result by clearing its score', async ({ page }) => {
  await openResults(page, 'oldest');

  await editScore(page, SEED.captain.name, '');
  await expectToast(page, 'Test result deleted successfully');
  await reloadPage(page);

  await expect(await scoreCell(page, SEED.captain.name)).toHaveText('-');
});

test('needs players and tests before adding results', async ({ page }) => {
  await openPage(page, '/periodic-testing/add-result');

  await expect(page.getByText('No configuration set.')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Save' })).toBeDisabled();
});

test('adds a result and lands on the results of that day', async ({ page }) => {
  await openPage(page, '/periodic-testing/add-result');

  await pickOptions(combobox(page, 'Select players'), [SEED.player.name]);
  await pickOptions(combobox(page, 'Select types'), [TEST]);
  await page
    .getByRole('textbox', { name: `${TEST} for ${SEED.player.name}` })
    .fill('9.4');
  await submit(main(page), 'Save 1 result');

  await expectToast(page, 'Results saved');
  await expect(page).toHaveURL(/\/periodic-testing\?date=/);
  await expect(await scoreCell(page, SEED.player.name)).toHaveText('9.4');
});
