import { expect, type Page, test } from '@playwright/test';

// Authenticated Chakra UI screenshots.
// - Needs PW_USERNAME/PW_PASSWORD against the dev database (`setup` project).
// - Runs under `visual-app` only.

async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  // Wait for JS-driven chart and skeleton animations
  await page.waitForTimeout(1_500);
}

for (const path of ['/dashboard', '/roster', '/team-rule', '/profile']) {
  test(`page ${path}`, async ({ page }) => {
    await page.goto(path);
    await settle(page);
    await expect(page).toHaveScreenshot(`${path.slice(1)}.png`, {
      fullPage: true,
    });
  });
}
