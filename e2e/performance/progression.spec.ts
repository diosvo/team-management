import { expect, type Page, test } from '@playwright/test';

import { SEED } from '../setup/accounts';
import {
  applyFilters,
  combobox,
  dialog,
  expectHeaders,
  expectRows,
  expectTexts,
  expectToast,
  listOptions,
  main,
  openDialog,
  openList,
  openPage,
  openRow,
  pickOption,
  resetFilters,
  search,
  submit,
  uniqueName,
} from '../setup/helpers';

const LIST = '/periodic-testing/progression';
const PLAYER = `${LIST}/${SEED.captain.id}`;

const noteCard = (page: Page, text: string) =>
  page
    .locator('div')
    .filter({ hasText: text })
    .filter({ has: page.getByRole('button', { name: 'Edit note' }) })
    .last();

async function addNote(page: Page, observation: string) {
  await openPage(page, PLAYER);
  const form = await openDialog(page, 'Add Note', 'Add Note');
  await form.getByLabel('Observation').fill(observation);
  await submit(form, 'Save');
  await expectToast(page, 'Note added successfully');
}

test('compares the players on a test', async ({ page }) => {
  await openPage(page, LIST);

  await expectTexts(page, ['Improving', 'Regressing', 'Team Average']);
  await expectHeaders(page, [
    'Player',
    'Baseline',
    'Latest',
    'Best',
    'Change',
    'Trend',
    'Target',
    'Last Tested',
  ]);
});

test('switches to another test', async ({ page }) => {
  await openPage(page, LIST);

  await pickOption(main(page).getByRole('combobox'), '20m sprint');

  await expect(page).toHaveURL(/type=[\w-]{36}/);
  await expect(page.getByRole('cell', { name: /seconds$/ })).not.toHaveCount(0);
});

test('filters by trend', async ({ page }) => {
  await openPage(page, LIST);

  await applyFilters(page, ['Improving']);
  await expect(page).toHaveURL(/status=improving/);
  await expect(page.getByRole('cell', { name: 'Regressing' })).toHaveCount(0);
  await resetFilters(page);

  await expect(page).not.toHaveURL(/status=/);
});

test('searches by player', async ({ page }) => {
  await openPage(page, LIST);

  await search(page, 'Khang');

  await expectRows(page, {
    shown: [SEED.captain.name],
    hidden: [SEED.player.name],
  });
});

test('opens a player and leads back to the list', async ({ page }) => {
  await openList(page, LIST, SEED.captain.name);

  await openRow(page, SEED.captain.name, SEED.captain.name);
  await expect(page).toHaveURL(PLAYER);
  const breadcrumb = page.getByRole('navigation', { name: 'breadcrumb' });
  await expect(breadcrumb).toContainText(SEED.captain.name);
  await breadcrumb.getByRole('link', { name: 'Progression' }).click();

  await expect(page).toHaveURL(LIST);
});

test('tells whether a higher or a lower result is better', async ({ page }) => {
  await openPage(page, PLAYER);

  await expect(
    page.getByRole('heading', { name: '20m sprint(lower is better)' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Beep test(higher is better)' }),
  ).toBeVisible();
  await expectHeaders(page, ['Date', 'Test', 'Result', 'Team Avg', 'vs Avg']);
});

test('adds a coaching note with a goal for a test', async ({ page }) => {
  const observation = uniqueName('Pace the first levels');
  await openPage(page, PLAYER);

  const form = await openDialog(page, 'Add Note', 'Add Note');
  await pickOption(combobox(form, 'Focus Area'), 'Beep test');
  await form.getByLabel('Observation').fill(observation);
  await form.getByLabel(/^Goal for Next Test/).fill('9.5');
  await submit(form, 'Save');
  await expectToast(page, 'Note added successfully');
  await expect(noteCard(page, observation)).toContainText('Goal: 9.5');

  // A test holds one note, so a repeat needs it free again
  await submit(noteCard(page, observation), 'Remove note');
  await expectToast(page, 'Note removed successfully');
});

test('leaves out a test that already has a note', async ({ page }) => {
  await openPage(page, PLAYER);
  await expect(page.getByText(/^Goal: 3\.3/)).toBeVisible();

  const form = await openDialog(page, 'Add Note', 'Add Note');
  await combobox(form, 'Focus Area').click();

  await expect(listOptions(page).first()).toHaveText('General');
  await expect(listOptions(page).filter({ hasText: '20m sprint' })).toHaveCount(
    0,
  );
});

test('updates a coaching note', async ({ page }) => {
  const observation = uniqueName('Bend the knees');
  await addNote(page, observation);

  await submit(noteCard(page, observation), 'Edit note');
  const form = dialog(page, 'Edit Note');
  await form.getByLabel('Observation').fill(`${observation}, land softly`);
  await submit(form, 'Save');

  await expectToast(page, 'Note updated successfully');
  await expect(page.getByText(`${observation}, land softly`)).toBeVisible();
});

test('removes a coaching note', async ({ page }) => {
  const observation = uniqueName('Bend the knees');
  await addNote(page, observation);

  await submit(noteCard(page, observation), 'Remove note');

  await expectToast(page, 'Note removed successfully');
  await expect(page.getByText(observation)).toHaveCount(0);
});
