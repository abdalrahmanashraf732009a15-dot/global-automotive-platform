import { defineConfig } from '@playwright/test';

/**
 * Admin console e2e (Stage 03, J5). Expects the web app on WEB_BASE and the API
 * reachable by the web server. CI starts both (see .github/workflows/ci.yml).
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  // CI runners are slower than a dev machine; the 5s default expect
  // timeout flakes there without any product change. Assertions unchanged.
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.WEB_BASE ?? 'http://localhost:3100',
    screenshot: 'only-on-failure',
  },
  // Same specs on both engines. WebKit is the engine behind Safari on iOS and macOS, so the
  // AR/EN, RTL/LTR, main pages, studio and admin checks run there too.
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
});
