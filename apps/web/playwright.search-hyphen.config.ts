import { defineConfig } from '@playwright/test';

/**
 * The Arabic search harness, deliberately outside the admin console suite.
 *
 * It needs a database seeded with the frozen 39 rows (packages/db/src/seed-search-hyphen-fixture.ts)
 * and two commits named in the environment, none of which the admin run has. Keeping it in its own
 * directory and config means `playwright test` with the default config never picks it up, and it
 * runs only where a job asks for it by config.
 */
export default defineConfig({
  testDir: './e2e-search-hyphen',
  timeout: 90_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.WEB_BASE ?? 'http://localhost:3100',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
