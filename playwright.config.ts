import { defineConfig, devices } from '@playwright/test';

const PORT = 3000;
const MOCK_PORT = 4010;
const OFFLINE_SPECS = /offline-.*\.spec\.ts/;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'desktop',
      testIgnore: OFFLINE_SPECS,
      use: { ...devices['Desktop Chrome'], serviceWorkers: 'block' },
    },
    {
      name: 'mobile',
      testIgnore: OFFLINE_SPECS,
      use: { ...devices['iPhone 14'], serviceWorkers: 'block' },
    },
    {
      // The only project that lets the service worker run.
      name: 'offline',
      testMatch: OFFLINE_SPECS,
      use: { ...devices['Desktop Chrome'], serviceWorkers: 'allow' },
    },
  ],
  // Empties the test user's log before the run (db:seed:test).
  globalSetup: './tests/setup/e2e-global.ts',
  webServer: [
    {
      // Stands in for football-data.org; see scripts/mock/football-data-mock.ts.
      command: 'pnpm mock:football-data',
      url: `http://localhost:${MOCK_PORT}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: 'pnpm start',
      // Test sign-in is switched on for `next start` only, never at build time.
      env: {
        E2E_TEST_AUTH: '1',
        // A throwaway secret for local runs; CI sets its own.
        BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET || 'local-e2e-secret-not-used-anywhere-else-0000',
        BETTER_AUTH_URL: `http://localhost:${PORT}`,
        FOOTBALL_DATA_BASE_URL: `http://localhost:${MOCK_PORT}`,
        FOOTBALL_DATA_API_KEY: 'mock-key',
      },
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
