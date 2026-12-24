import type { Page } from '@playwright/test';

import { SPARE } from '../setup/accounts';
import { createResetToken } from '../setup/db';
import { openPage, passwordInput, signIn } from '../setup/helpers';
import { expect, test } from '../setup/test';

const EXPIRED = 'This link is invalid or has expired.';

const submitButton = (page: Page) =>
  page.getByRole('button', { name: 'Submit' });

async function setPassword(page: Page, token: string, password: string) {
  await openPage(page, `/new-password?token=${token}`);
  await passwordInput(page).fill(password);
  await submitButton(page).click();
}

test('leads back to sign in', async ({ page }) => {
  await openPage(page, '/new-password?token=unused');

  await page.getByRole('link', { name: 'Go back to sign in' }).click();

  await expect(page).toHaveURL('/login');
});

for (const { rule, password } of [
  { rule: '8 characters', password: 'Abc1!' },
  { rule: 'a letter', password: '12345678!' },
  { rule: 'a number', password: 'abcdefgh!' },
  { rule: 'a special character', password: 'abcdefg1' },
]) {
  test(`refuses a password without ${rule}`, async ({ page }) => {
    await openPage(page, '/new-password?token=unused');

    await passwordInput(page).fill(password);

    await expect(submitButton(page)).toBeDisabled();
  });
}

test('refuses an unknown link', async ({ page }) => {
  await setPassword(page, 'unknown', 'Rovers#Reset1');

  await expect(page.getByText(EXPIRED)).toBeVisible();
});

test('sets a new password that signs the member in', async ({ page }) => {
  const password = 'Rovers#Reset2';
  const token = await createResetToken(SPARE.passwordReset.id);

  await setPassword(page, token, password);
  await expect(
    page.getByText('Your new password is set. Sign in with it now.'),
  ).toBeVisible();
  await expect(page).toHaveURL('/login');
  await signIn(page, SPARE.passwordReset.email, password);

  await expect(page).toHaveURL('/dashboard');
});

test('refuses a link that was already used', async ({ page }) => {
  const token = await createResetToken(SPARE.passwordReset.id);
  await setPassword(page, token, 'Rovers#Reset2');
  await expect(page).toHaveURL('/login');

  await setPassword(page, token, 'Rovers#Reset3');

  await expect(page.getByText(EXPIRED)).toBeVisible();
});
