import { SEED, SEED_PASSWORD } from '../setup/accounts';
import { mainNav, openPage, passwordInput, signIn } from '../setup/helpers';
import { expect, test } from '../setup/test';

const INVALID = 'Invalid email or password.';

test('leads to the forgot password page', async ({ page }) => {
  await openPage(page, '/login');

  await page.getByRole('link', { name: 'Forgot your password?' }).click();

  await expect(page).toHaveURL('/forgot-password');
});

test('shows the password on demand', async ({ page }) => {
  await openPage(page, '/login');
  await passwordInput(page).fill(SEED_PASSWORD);

  await page
    .getByRole('button', { name: 'Toggle password visibility' })
    .click();

  await expect(passwordInput(page)).toHaveAttribute('type', 'text');
});

for (const { missing, email, password } of [
  { missing: 'a valid email', email: 'not-an-email', password: SEED_PASSWORD },
  { missing: 'a password', email: SEED.coach.email, password: '' },
]) {
  test(`cannot sign in without ${missing}`, async ({ page }) => {
    await openPage(page, '/login');

    await page.getByLabel('Email').fill(email);
    await passwordInput(page).fill(password);

    await expect(page.getByRole('button', { name: 'Sign In' })).toBeDisabled();
  });
}

test('refuses wrong credentials until one of them changes', async ({
  page,
}) => {
  await openPage(page, '/login');

  await signIn(page, SEED.coach.email, 'WrongPass#1');
  await expect(page.getByText(INVALID)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign In' })).toBeDisabled();
  await passwordInput(page).fill(SEED_PASSWORD);

  await expect(page.getByText(INVALID)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Sign In' })).toBeEnabled();
});

test('signs in and lands on the dashboard', async ({ page }) => {
  await openPage(page, '/login');

  await signIn(page, SEED.coach.email, SEED_PASSWORD);

  await expect(page).toHaveURL('/dashboard');
  await expect(mainNav(page)).toBeVisible();
});

test('skips the login page once signed in', async ({ page }) => {
  await openPage(page, '/login');
  await signIn(page, SEED.coach.email, SEED_PASSWORD);
  await expect(page).toHaveURL('/dashboard');

  await page.goto('/login');

  await expect(page).toHaveURL('/dashboard');
});

test('sends signed-out visitors to the login page', async ({ page }) => {
  await page.goto('/roster');

  await expect(page).toHaveURL('/login');
});
