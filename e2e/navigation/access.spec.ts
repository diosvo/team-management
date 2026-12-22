import { expect, type Page, test } from '@playwright/test';
import { partition } from 'es-toolkit';

import { ROLES, STORAGE_STATE } from '../setup/accounts';
import { main, mainNav, openPage } from '../setup/helpers';
import { PAGES } from '../setup/pages';

const actionButton = (page: Page, name: string) =>
  main(page).getByRole('button', { name, exact: true });

async function expandSidebar(page: Page) {
  const folded = mainNav(page).locator('button[aria-expanded="false"]');
  for (let left = await folded.count(); left > 0; left--) {
    await folded.first().click();
    await expect(folded).toHaveCount(left - 1);
  }
}

for (const role of ROLES) {
  test.describe(`As ${role}`, () => {
    test.use({ storageState: STORAGE_STATE[role] });

    test('the sidebar lists only the pages for the role', async ({ page }) => {
      const labels = PAGES.filter(
        ({ nav, navRoles, roles }) => nav && (navRoles ?? roles).includes(role),
      ).map(({ nav }) => nav!);
      await openPage(page, '/dashboard');

      await expandSidebar(page);

      await expect(mainNav(page).getByRole('link')).toHaveText(labels);
    });

    for (const { path, title, roles, brokenFor, actions = [] } of PAGES) {
      if (!roles.includes(role)) {
        test(`${path} is off limits`, async ({ page }) => {
          await page.goto(path);

          await expect(page.getByText('Access Denied')).toBeVisible();
          await expect(
            page.getByRole('link', { name: 'Return Dashboard' }),
          ).toBeVisible();
        });
        continue;
      }

      const [allowed, denied] = partition(actions, (action) =>
        action.roles.includes(role),
      );
      test(`${path} opens with the actions for the role`, async ({ page }) => {
        test.fail(brokenFor === role);
        await openPage(page, path);

        await expect(page).toHaveURL(path);
        await expect(page).toHaveTitle(`${title} | SGR Portal`);
        for (const { name } of allowed) {
          await expect(actionButton(page, name).first()).toBeVisible();
        }
        for (const { name } of denied) {
          await expect(actionButton(page, name)).toHaveCount(0);
        }
      });
    }
  });
}
