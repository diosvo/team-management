import { expect, type Page, test } from '@playwright/test';

import { SEED, SPARE, STORAGE_STATE } from '../setup/accounts';
import {
  combobox,
  expectToast,
  fillDate,
  main,
  openPage,
  submit,
} from '../setup/helpers';

// The edits below share one spare member
test.describe.configure({ mode: 'default' });

const MASKED_ID = /^\*{8}\d{4}$/;

const profile = (id: string) => `/profile/${id}`;

const performanceTab = (page: Page) =>
  page.getByRole('tab', { name: 'Performance' });

const section = (page: Page, title: string) =>
  page
    .locator('.chakra-card__root')
    .filter({ has: page.getByRole('heading', { name: title }) });

async function editSection(page: Page, title: string) {
  await openPage(page, profile(SPARE.profile.id));
  await submit(section(page, title), 'Edit');
  return section(page, title);
}

test('sums up a player', async ({ page }) => {
  await openPage(page, profile(SEED.captain.id));

  await expect(
    page.getByRole('heading', { name: SEED.captain.name }),
  ).toBeVisible();
  await expect(main(page)).toContainText(/#7 · Point Guard · Joined for /);
});

test('links the email for a quick message', async ({ page }) => {
  await openPage(page, profile(SEED.captain.id));

  await expect(
    page.getByRole('link', { name: SEED.captain.email }),
  ).toHaveAttribute('href', `mailto:${SEED.captain.email}`);
});

test('shows the full citizen ID to an admin on demand', async ({ page }) => {
  await openPage(page, profile(SEED.captain.id));
  await expect(page.getByText(MASKED_ID)).toBeVisible();

  await page.getByRole('button', { name: 'Show full citizen ID' }).click();

  await expect(page.getByText(/^079\d{9}$/)).toBeVisible();
});

test('updates the personal information', async ({ page }) => {
  const personal = await editSection(page, 'Personal Information');

  await personal.getByLabel('Phone Number').fill('0909123456');
  await submit(personal, 'Save');

  await expectToast(page, 'Updated personal information successfully');
  await expect(
    personal.getByRole('link', { name: '0909123456' }),
  ).toHaveAttribute('href', 'tel:0909123456');
});

test('accepts a date of birth before 1997', async ({ page }) => {
  const personal = await editSection(page, 'Personal Information');

  await fillDate(personal, 'Date of Birth', '1995-06-15');
  await submit(personal, 'Save');

  await expectToast(page, 'Updated personal information successfully');
  await expect(personal).toContainText('15/06/1995');
});

test('discards an edit', async ({ page }) => {
  const personal = await editSection(page, 'Personal Information');

  await personal.getByLabel('Phone Number').fill('0911111111');
  await submit(personal, 'Close');

  await expect(personal.getByText('0911111111')).toHaveCount(0);
});

test('updates the jersey number', async ({ page }) => {
  const team = await editSection(page, 'Team Information');

  await team.getByRole('spinbutton', { name: 'Number' }).fill('88');
  await submit(team, 'Save');

  await expectToast(page, 'Updated team information successfully');
  await expect(main(page)).toContainText('#88');
});

test('refuses a jersey number that a teammate wears', async ({ page }) => {
  const team = await editSection(page, 'Team Information');

  await team.getByRole('spinbutton', { name: 'Number' }).fill('7');
  await submit(team, 'Save');

  await expectToast(page, "Jersey number '7' is already taken");
});

test('offers the jersey sizes', async ({ page }) => {
  const team = await editSection(page, 'Team Information');

  for (const name of ['Shirt Size', 'Short Size', 'Short Type']) {
    await expect(combobox(team, name)).toBeEnabled();
  }
});

test('keeps the profile of an admin read-only', async ({ page }) => {
  await openPage(page, profile(SEED.admin.id));

  for (const title of ['Personal Information', 'Team Information']) {
    await expect(
      section(page, title).getByText('View Only', { exact: true }),
    ).toBeVisible();
  }
  await expect(performanceTab(page)).toHaveCount(0);
});

test.describe('As a player', () => {
  test.use({ storageState: STORAGE_STATE.player });

  test('can edit their own personal information', async ({ page }) => {
    await openPage(page, profile(SEED.player.id));

    await expect(
      section(page, 'Personal Information').getByRole('button', {
        name: 'Edit',
      }),
    ).toBeEnabled();
    await expect(performanceTab(page)).toBeVisible();
  });

  test('sees a teammate read-only with a masked citizen ID', async ({
    page,
  }) => {
    await openPage(page, profile(SEED.captain.id));

    await expect(page.getByText(MASKED_ID)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Show full citizen ID' }),
    ).toHaveCount(0);
    await expect(performanceTab(page)).toHaveCount(0);
  });
});
