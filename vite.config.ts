import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

/** `--sky` in src/styles.css. */
const SKY = '#ffdcae';

export default defineConfig({
  // Relative URLs, so the app works under any repository name.
  base: './',
  plugins: [
    VitePWA({
      // Neither takes over from a running version nor reloads the page; src/updates.ts registers it.
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        // No id: a relative one would be the same for all apps of the same host.
        id: undefined,
        name: 'Alphabino',
        short_name: 'Alphabino',
        description: 'Buchstaben lernen mit Bildern, für Kinder vor dem Lesen',
        lang: 'de',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'landscape',
        theme_color: SKY,
        background_color: SKY,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      includeManifestIcons: false,
      workbox: {
        // Everything; e2e/offline.spec.ts compares it with what was built.
        globPatterns: ['**/*'],
        // The first is itself, the second is added anyway.
        globIgnores: ['sw.js', 'manifest.webmanifest'],
        // The build fails if a file is larger, instead of leaving it out.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        inlineWorkboxRuntime: true,
        // The very first page as well, so that it stays usable when the network goes away.
        clientsClaim: true,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
  },
});
