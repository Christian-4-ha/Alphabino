import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { VitePWA } from 'vite-plugin-pwa';
import type { VitePluginPWAAPI } from 'vite-plugin-pwa';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** `--sky` in src/styles.css. */
const SKY = '#ffdcae';

/** For "Über die App". */
const { version } = JSON.parse(await readFile(new URL('package.json', import.meta.url), 'utf8')) as { version: string };

/** Where the files are when the service worker is written, which is the last step of the build. */
let builtInto = '';

/**
 * The hash of the final file for every entry. For some time after a deployment
 * the server may still deliver old files beside new ones. Without a hash the
 * mix would be stored and the app stay blank; with it the browser refuses the
 * whole version, keeps the one before and tries again later.
 */
async function withIntegrity<E extends { url: string }>(entries: E[]): Promise<{ manifest: E[] }> {
  return {
    manifest: await Promise.all(entries.map(async (entry) => {
      const hash = createHash('sha384').update(await readFile(resolve(builtInto, entry.url))).digest('base64');
      return { ...entry, integrity: `sha384-${hash}` };
    })),
  };
}

const precacheIntegrity: Plugin = {
  name: 'precache-integrity',
  apply: 'build',
  configResolved({ root, build }) {
    builtInto = resolve(root, build.outDir);
  },
  buildStart() {
    // The PWA plugin adds the manifest past `withIntegrity`; the glob finds it as well.
    const pwa = this.environment.config.plugins.find(({ name }) => name === 'vite-plugin-pwa');
    (pwa?.api as VitePluginPWAAPI).extendManifestEntries(() => []);
  },
};

export default defineConfig({
  // Relative URLs, so the app works under any repository name.
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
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
        globIgnores: ['sw.js'],
        manifestTransforms: [withIntegrity],
        // The build fails if a file is larger, instead of leaving it out.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        inlineWorkboxRuntime: true,
        // The very first page as well, so that it stays usable when the network goes away.
        clientsClaim: true,
        cleanupOutdatedCaches: true,
      },
    }),
    precacheIntegrity,
  ],
  test: {
    include: ['src/**/*.test.ts'],
    // Checking hundreds of letters takes a few seconds on a busy machine.
    testTimeout: 30_000,
    // Not UTC, where local time and UTC could be mixed up unnoticed.
    env: { TZ: 'Europe/Berlin' },
  },
});
