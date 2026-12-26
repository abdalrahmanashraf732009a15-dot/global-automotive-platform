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
  // Same specs on both engines. WebKit is the engine behind Safari on iOS and macOS, so the
  // AR/EN, RTL/LTR, main pages, studio and admin checks run there too.
  // The search spec gets its own Chromium project because it is the only spec that needs a
  // trace, and a trace is not safe everywhere: admin.spec.ts and public.spec.ts type a real
  // password and receive an HttpOnly session cookie, and Playwright records request bodies
  // and Set-Cookie headers. Keeping those two off the traced project is what stops a
  // credential reaching an artifact. search.spec.ts signs in to nothing and reads the
  // public catalogue, so its trace carries only catalogue data.
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' }, testIgnore: /search\.spec\.ts/ },
    {
      name: 'chromium-search-trace',
      use: { browserName: 'chromium', trace: 'retain-on-failure' },
      testMatch: /search\.spec\.ts/,
    },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
});
