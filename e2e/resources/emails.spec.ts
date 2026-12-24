import { expect, type Page, test } from '@playwright/test';

import { openPage } from '../setup/helpers';

const template = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });

test('says when the sent emails cannot be loaded', async ({ page }) => {
  // The test server has no valid Resend key
  await openPage(page, '/emails');

  await expect(page.getByText(/^Error: /)).toBeVisible();
});

for (const name of ['Reset password', 'Analytics Report']) {
  test(`previews the "${name}" email`, async ({ page }) => {
    await openPage(page, '/emails');

    await template(page, name).click();

    await expect(page.getByRole('region', { name })).toBeVisible();
  });
}

test('keeps one preview open at a time', async ({ page }) => {
  await openPage(page, '/emails');
  await template(page, 'Reset password').click();

  await template(page, 'Analytics Report').click();

  await expect(template(page, 'Analytics Report')).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(template(page, 'Reset password')).toHaveAttribute(
    'aria-expanded',
    'false',
  );
});
