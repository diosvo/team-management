import { defineConfig, devices } from '@playwright/test';

import env from '@env';

// ⭕️ DEVELOPMENT: runs Create → Edit → Delete against the database

// Reference: https://playwright.dev/docs/test-configuration
export default defineConfig({
  // Timeout per test
  timeout: 20 * 1000,
  // Test directory
  testDir: 'e2e',
  // Artifacts folder where screenshots, videos, and traces are stored.
  outputDir: 'test-results/',
  // https://playwright.dev/docs/test-reporters#html-reporter
  reporter: [
    [
      'html',
      { open: env.CI ? 'never' : 'always', outputFolder: 'playwright/report' },
    ],
  ],

  // Run local dev server before starting the tests:
  // https://playwright.dev/docs/test-advanced#launching-a-development-web-server-during-the-tests
  webServer: {
    command: 'pnpm dev',
    url: env.DEV_URL,
    reuseExistingServer: !env.CI,
  },

  use: {
    // Relative navigation: https://playwright.dev/docs/api/class-testoptions#test-options-base-url
    baseURL: env.DEV_URL,

    // Trace failed retries: https://playwright.dev/docs/trace-viewer
    trace: 'retry-with-trace',

    // All available context options: https://playwright.dev/docs/api/class-browser#browser-new-context
    // contextOptions: {
    //   ignoreHTTPSErrors: true,
    // },
  },

  projects: [
    {
      name: 'auth',
      use: { ...devices['Desktop Chrome'] },
      testDir: 'e2e/auth',
    },

    // #region Setup project > Authenticated user(s)
    { name: 'setup', testMatch: 'e2e/setup/auth.ts' },
    {
      name: 'admin',
      use: {
        ...devices['Desktop Chrome'],
        // Prepared auth state, full permissions first
        storageState: 'playwright/.auth/admin.json',
      },
      dependencies: ['setup'],
      // visual/** belongs to playwright.visual.config.ts
      testIgnore: ['e2e/auth/**', 'e2e/visual/**'],
    },
    // #endregion

    /* Mobile viewports. */
    // {
    //   name: 'Mobile Chrome',
    //   use: { ...devices['Pixel 5'] },
    // },
    // {
    //   name: 'Mobile Safari',
    //   use: { ...devices['iPhone 12'] },
    // },
  ],
});
