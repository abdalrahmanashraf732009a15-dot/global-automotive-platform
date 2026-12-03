import { defineConfig } from '@playwright/test';

/**
 * Admin console e2e (Stage 03, J5). Expects the web app on WEB_BASE and the API
 * reachable by the web server. CI starts both (see .github/workflows/ci.yml).
 */
export default defineConfig({
  testDir: './e2e',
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
