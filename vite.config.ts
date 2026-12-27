import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative URLs, so the app works under any repository name.
  base: './',
  test: {
    include: ['src/**/*.test.ts'],
  },
});
