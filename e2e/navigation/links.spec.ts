import { expect, type Page, test } from '@playwright/test';

import { SEED, STORAGE_STATE } from '../setup/accounts';
import {
  main,
  mainNav,
  openList,
  openPage,
  openRow,
  pickOption,
  row,
  search,
  seedRange,
} from '../setup/helpers';
import { PAGES } from '../setup/pages';

const breadcrumbs = (page: Page) =>
  page.getByRole('navigation', { name: 'breadcrumb' });

const followLink = (page: Page, name: string) =>
  main(page).getByRole('link', { name, exact: true }).first().click();

for (const { path, links = [] } of PAGES) {
  for (const { name, to, as = 'admin' } of links) {
    test.describe(() => {
      test.use({ storageState: STORAGE_STATE[as] });

      test(`${path} leads to ${to} through "${name}"`, async ({ page }) => {
        await openPage(page, path);

        await followLink(page, name);

        await expect(page).toHaveURL(new RegExp(`${to}(\\?|$)`));
      });
    });
  }
}

test('the sidebar opens a page and marks it as current', async ({ page }) => {
  const roster = mainNav(page).getByRole('link', { name: 'Roster' });
  await openPage(page, '/dashboard');

  await roster.click();

  await expect(page).toHaveURL('/roster');
  await expect(roster).toHaveAttribute('aria-current', 'page');
});

test('a sub-page keeps its sidebar section open', async ({ page }) => {
  await openPage(page, '/periodic-testing/progression');

  await expect(
    mainNav(page).getByRole('link', { name: 'Progression' }),
  ).toHaveAttribute('aria-current', 'page');
});

test('breadcrumbs lead back to the parent page', async ({ page }) => {
  await openPage(page, '/periodic-testing/test-types');

  await breadcrumbs(page)
    .getByRole('link', { name: 'Periodic Testing' })
    .click();

  await expect(page).toHaveURL('/periodic-testing');
});

test('the profile breadcrumb shows only Profile', async ({ page }) => {
  await openPage(page, `/profile/${SEED.player.id}`);

  await expect(breadcrumbs(page)).toHaveText('Profile');
});

test('a roster row leads to the profile, then to the performance', async ({
  page,
}) => {
  await openList(page, '/roster', SEED.player.name);

  await openRow(page, SEED.player.name, SEED.player.name);
  await expect(page).toHaveURL(`/profile/${SEED.player.id}`);
  await page.getByRole('tab', { name: 'Performance' }).click();

  await expect(page).toHaveURL(
    `/profile/${SEED.player.id}?section=performance`,
  );
});

test('an old performance link leads to the profile tab', async ({ page }) => {
  await openPage(page, `/performance/${SEED.player.id}?tab=testing`);

  await expect(page).toHaveURL(
    `/profile/${SEED.player.id}?section=performance&tab=testing`,
  );
});

test('an account leads to the profile of its member', async ({ page }) => {
  await openPage(page, '/accounts');
  await search(page, SEED.coach.email);

  await row(page, SEED.coach.email)
    .getByRole('link', { name: 'View profile' })
    .click();

  await expect(page).toHaveURL(`/profile/${SEED.coach.id}`);
});

test('a player in the test results leads to their progression', async ({
  page,
}) => {
  await openPage(page, '/periodic-testing');
  await pickOption(main(page).getByRole('combobox'), /\d/);

  await followLink(page, SEED.captain.name);

  await expect(page).toHaveURL(
    `/periodic-testing/progression/${SEED.captain.id}`,
  );
});

test('a training date leads to the attendance of that day', async ({
  page,
}) => {
  const date = main(page).locator('a[href^="/attendance?from="]').first();
  await openPage(page, `/training?${seedRange()}`);
  const day = new URLSearchParams(
    (await date.getAttribute('href'))!.split('?')[1],
  ).get('from');

  await date.click();

  await expect(page).toHaveURL(`/attendance?from=${day}&to=${day}`);
});

test('a match opens its league in a new tab', async ({ page, context }) => {
  await openPage(page, `/matches?${seedRange()}`);
  const league = main(page).locator('a[href^="/leagues?q="]').first();
  const name = (await league.innerText()).trim();

  const opened = context.waitForEvent('page');
  await league.click();
  const leagues = await opened;

  await expect(leagues).toHaveURL(/\/leagues\?q=/);
  await expect(row(leagues, name)).toBeVisible();
});

test('an emailed password link opens while signed in', async ({ page }) => {
  await openPage(page, '/new-password?token=unused');

  await expect(page).toHaveURL('/new-password?token=unused');
  await expect(page.getByRole('button', { name: 'Submit' })).toBeVisible();
});

test('an ended league leads to recording its achievement', async ({ page }) => {
  await openList(page, '/leagues', 'Saigon Open');

  await followLink(page, 'Record achievement');

  await expect(page).toHaveURL(/\/achievements\?record=/);
  await expect(
    page.getByRole('dialog', { name: 'Add Achievement' }),
  ).toBeVisible();
});

test('the access denied page leads back to the dashboard', async ({ page }) => {
  await openPage(page, '/forbidden');

  await page.getByRole('link', { name: 'Return Dashboard' }).click();

  await expect(page).toHaveURL('/dashboard');
});
