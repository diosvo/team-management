import { defineConfig, devices } from '@playwright/test';

import env from '@env';

import { STORAGE_STATE } from './e2e/setup/accounts';
import { DEFAULT_TIMEZONE } from './src/utils/constants/report';

// Builds and starts the app on its own port, next to a running `pnpm dev`
const E2E_PORT = 3100;
const E2E_URL = `http://localhost:${E2E_PORT}`;
const E2E_RESEND_KEY = 're_e2e_disabled';

// The specs and the web server share the browser's day
process.env.TZ = DEFAULT_TIMEZONE;

// Reference: https://playwright.dev/docs/test-configuration
export default defineConfig({
  // Timeout per test
  timeout: 30 * 1000,
  expect: { timeout: 10 * 1000 },
  // Test directory
  testDir: 'e2e',
  // Artifacts folder where screenshots, videos, and traces are stored.
  outputDir: 'test-results/',
  fullyParallel: true,
  workers: env.CI ? 2 : 4,
  retries: env.CI ? 1 : 0,
  globalSetup: './e2e/setup/global-setup.ts',
  // https://playwright.dev/docs/test-reporters#html-reporter
  reporter: [
    ['list'],
    [
      'html',
      {
        open: env.CI ? 'never' : 'on-failure',
        outputFolder: 'playwright/report',
      },
    ],
  ],

  // https://playwright.dev/docs/test-webserver
  webServer: {
    // The standalone server needs the static files next to it, as in the Dockerfile
    command: [
      'pnpm build',
      'cp -R .next/static .next/standalone/.next/',
      'cp -R public .next/standalone/',
      'node .next/standalone/server.js',
    ].join(' && '),
    url: E2E_URL,
    // Reuse a server left running by a previous local run; CI always builds.
    reuseExistingServer: !env.CI,
    timeout: 5 * 60 * 1000,
    env: {
      PORT: String(E2E_PORT),
      HOSTNAME: 'localhost',
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? '',
      DEV_URL: E2E_URL,
      BETTER_AUTH_URL: E2E_URL,
      // Keeps test sign-ins away from the Better Auth dashboard and Sentinel
      NEXT_PUBLIC_AUTH_INFRA: 'off',
      RESEND_API_KEY: E2E_RESEND_KEY,
      UPLOAD_DIR: 'test-results/uploads',
      GITHUB_TOKEN: '',
    },
  },

  use: {
    baseURL: E2E_URL,
    locale: 'en-US',
    timezoneId: DEFAULT_TIMEZONE,
    // Retry a test if its failing with enabled tracing. This allows you to analyze the DOM, console logs, network traffic etc.
    // More information: https://playwright.dev/docs/trace-viewer
    trace: 'retain-on-failure',
  },

  projects: [
    {
      name: 'auth',
      use: { ...devices['Desktop Chrome'] },
      testDir: 'e2e/auth',
    },

    { name: 'setup', testMatch: 'e2e/setup/auth.ts' },
    {
      name: 'app',
      // Specs switch to another role with `test.use({ storageState })`
      use: { ...devices['Desktop Chrome'], storageState: STORAGE_STATE.admin },
      dependencies: ['setup'],
      testIgnore: ['e2e/auth/**', 'e2e/visual/**'],
    },
  ],
});
