import type { Page } from '@playwright/test';

import { SPARE } from '../setup/accounts';
import { openPage } from '../setup/helpers';
import { expect, test } from '../setup/test';

const send = (page: Page) =>
  page.getByRole('button', { name: 'Send request password instruction' });

async function requestLink(page: Page, email: string) {
  await openPage(page, '/forgot-password');
  await page.getByLabel('Email').fill(email);
  await send(page).click();
}

test('leads back to sign in', async ({ page }) => {
  await openPage(page, '/forgot-password');

  await page.getByRole('link', { name: 'Go back to sign in' }).click();

  await expect(page).toHaveURL('/login');
});

test('needs a valid email', async ({ page }) => {
  await openPage(page, '/forgot-password');

  await page.getByLabel('Email').fill('not-an-email');

  await expect(send(page)).toBeDisabled();
});

test('confirms the request for a member', async ({ page }) => {
  await requestLink(page, SPARE.passwordReset.email);

  await expect(
    page.getByText(/^Password reset instructions have been sent/),
  ).toBeVisible();
  await expect(page.getByLabel('Email')).toHaveValue('');
});

test('says when no account uses the email', async ({ page }) => {
  await requestLink(page, 'no-such-member@example.com');

  await expect(
    page.getByText('No account uses this email. Ask an admin to add you.'),
  ).toBeVisible();
});
