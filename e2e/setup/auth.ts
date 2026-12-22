import { DEFAULT_LOGIN_REDIRECT, LOGIN_PATH } from '@/routes';

import { ROLES, SEED, SEED_PASSWORD, STORAGE_STATE } from './accounts';
import { mainNav, openPage, signIn } from './helpers';
import { expect, test as setup } from './test';

for (const role of ROLES) {
  setup(`authenticate as ${role}`, async ({ page }) => {
    await openPage(page, LOGIN_PATH);

    await signIn(page, SEED[role].email, SEED_PASSWORD);

    await expect(page).toHaveURL(DEFAULT_LOGIN_REDIRECT);
    await expect(mainNav(page)).toBeVisible();
    await page.context().storageState({ path: STORAGE_STATE[role] });
  });
}
