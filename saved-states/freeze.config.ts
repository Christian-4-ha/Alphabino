import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

const PORT = 4174;

/** Only to freeze the state of a version, see README.md. The tests of the app have their own configuration. */
export default defineConfig({
  testDir: '.',
  testMatch: 'freeze.ts',
  reporter: 'list',
  timeout: 300_000,
  outputDir: '../test-results/freeze',
  use: {
    browserName: 'chromium',
    baseURL: `http://localhost:${PORT}`,
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  },
  webServer: {
    // Not the built app, whose functions could not be called from outside.
    command: `npx vite --port ${PORT} --strictPort`,
    cwd: process.env.FROM ?? fileURLToPath(new URL('..', import.meta.url)),
    url: `http://localhost:${PORT}`,
  },
});
