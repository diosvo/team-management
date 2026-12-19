import { expect, test } from '@playwright/test';

// Public Chakra UI screenshots; a diff means docs CSS leaks into the app

test.use({ storageState: { cookies: [], origins: [] } });

for (const path of ['/login', '/forgot-password']) {
  test(`page ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveScreenshot(`${path.slice(1)}.png`, {
      fullPage: true,
    });
  });
}
