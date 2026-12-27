import { defineConfig } from '@playwright/test';

const isCI = !!process.env.CI;
/** Safari is what counts in the end, but its browser is not installed everywhere. */
const hasWebkit = isCI || !!process.env.E2E_WEBKIT;

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'off',
    screenshot: isCI ? 'only-on-failure' : 'off',
    // Stored files would bypass the requests that tests hold up; e2e/offline.spec.ts allows it again.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    ...(hasWebkit ? [{ name: 'webkit', use: { browserName: 'webkit' as const } }] : []),
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
  },
});
