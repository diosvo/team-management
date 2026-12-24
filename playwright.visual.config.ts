import { defineConfig, devices } from '@playwright/test';

import env from '@env';

// Visual regression guard for the Chakra UI screens.
// - A pixel diff means global CSS leaks into the main app.
// - Separate from playwright.config.ts.
//
// Run:    pnpm exec playwright test -c playwright.visual.config.ts
// Update: pnpm exec playwright test -c playwright.visual.config.ts --update-snapshots
export default defineConfig({
  timeout: 60 * 1000,
  testDir: 'e2e',
  outputDir: 'test-results/visual',
  reporter: [['list']],

  // Platform-independent snapshot names
  snapshotPathTemplate: '{testDir}/visual/__screenshots__/{arg}{ext}',

  webServer: {
    command: 'pnpm dev',
    url: env.DEV_URL,
    reuseExistingServer: !env.CI,
  },

  expect: {
    toHaveScreenshot: {
      animations: 'disabled',
      caret: 'hide',
      // Tolerate anti-aliasing noise, fail on real styling changes.
      maxDiffPixelRatio: 0.01,
    },
  },

  use: {
    baseURL: env.DEV_URL,
    ...devices['Desktop Chrome'],
  },

  projects: [
    // Public pages need no login — always runnable.
    {
      name: 'visual-public',
      testMatch: 'visual/public.spec.ts',
    },

    // Reuses the functional login; the seeded admin must exist in the dev database
    { name: 'setup', testMatch: 'setup/auth.ts', grep: /admin/ },
    {
      name: 'visual-app',
      testMatch: 'visual/app.spec.ts',
      use: {
        storageState: 'playwright/.auth/admin.json',
      },
      dependencies: ['setup'],
    },
  ],
});
