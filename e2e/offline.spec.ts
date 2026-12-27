import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test as base } from '@playwright/test';
import type { Page } from '@playwright/test';
import { build } from 'vite';
import { child, expectFits, lettersOf, openSettings, sizes, store } from './helpers';
import { button, openSection } from './settings-helpers';
import { serve } from './static-server';
import type { StaticServer } from './static-server';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');

/** The built app below the name of the repository, as on GitHub Pages. */
const test = base.extend<{ server: StaticServer }>({
  server: async ({}, use) => {
    const server = await serve(dist, '/Alphabino/');
    await use(server);
    await server.stop();
  },
});

test.use({ hasTouch: true, viewport: sizes['iPad quer'], serviceWorkers: 'allow' });

/** Opens the app and waits until everything is stored for offline use. */
async function openFirstTime(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe('activated');
}

async function addWilli(page: Page): Promise<void> {
  await page.getByLabel('Name des Kindes').fill('Willi');
  await button(page, 'Speichern').tap();
  await expect(button(page, 'Willi')).toBeVisible();
}

/** The paths of all files stored, relative to the app. */
const storedFiles = (page: Page) => page.evaluate(async () => {
  const urls = await Promise.all((await caches.keys()).map(async (name) => (await caches.open(name)).keys()));
  return urls.flat().map(({ url }) => new URL(url).pathname.replace(new URL('.', location.href).pathname, '')).sort();
});

/** The weights of the font of the app that are ready to be seen. */
const loadedFonts = (page: Page) => page.evaluate(() => [...document.fonts]
  .filter((font) => font.family.includes('Andika') && font.status === 'loaded').map((font) => font.weight).sort());

/** Files that have to come from the network. */
const isOnlyOnline = (file: string) => file === 'sw.js';

async function builtFiles(): Promise<string[]> {
  const entries = await readdir(dist, { recursive: true, withFileTypes: true });
  return entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(dist.length + 1)).sort();
}

test('everything that was built is stored for offline use', async ({ page, server }) => {
  await openFirstTime(page, server.url);
  const built = await builtFiles();
  expect(await storedFiles(page)).toEqual(built.filter((file) => !isOnlyOnline(file)));
  // The comparison would also succeed without them.
  for (const part of ['index.html', 'manifest.webmanifest', 'pictures/wal.svg', 'licenses/andika.txt', 'sounds/de/s.mp3', 'icons/apple-touch-icon.png']) {
    expect(built).toContain(part);
  }
  // Only what German needs.
  expect(built.filter((file) => file.endsWith('.woff2')).map((file) => file.replace(/-.{8}\.woff2$/, '')).sort())
    .toEqual(['assets/andika-latin-400-normal', 'assets/andika-latin-700-normal']);
});

test('every stored file is checked against what was built', async () => {
  const worker = readFileSync(join(dist, 'sw.js'), 'utf8');
  const entries = [...worker.matchAll(/\{[^{}]*\burl:"([^"]+)"[^{}]*\}/g)];
  expect(entries.map(([, url]) => url).sort()).toEqual((await builtFiles()).filter((file) => !isOnlyOnline(file)));
  for (const [entry, url] of entries) {
    const hash = createHash('sha384').update(readFileSync(join(dist, url))).digest('base64');
    expect(entry).toContain(`integrity:"sha384-${hash}"`);
  }
});

test('storing that failed at the first visit is tried again', async ({ page, server }) => {
  server.publish(dist, { missing: ['pictures/wal.svg'] });
  await page.goto(server.url);
  const registrations = () => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
  const asked: string[] = [];
  await expect.poll(() => asked.push(...server.takeRequests()) && asked).toContain('/Alphabino/pictures/wal.svg');
  await expect.poll(registrations).toBe(0);
  server.publish(dist);
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe('activated');
});

test('works without a network after the first visit', async ({ page, server }) => {
  await openFirstTime(page, server.url);
  await addWilli(page);
  await server.stop();
  await expect(page.request.get(server.url)).rejects.toThrow();

  await page.reload();
  await button(page, 'Willi').tap();
  await button(page, 'Buchstaben lernen').tap();
  await expect(page.locator('.pick')).toHaveCount(4);
  expect(await page.locator('.pick img').evaluateAll((all) => all.every((img) => (img as HTMLImageElement).naturalWidth > 0))).toBe(true);
  expect(await loadedFonts(page)).toContain('700');

  // The solution stays unknown here: one picture after the other.
  const next = button(page, 'Nächster Buchstabe');
  for (const word of await page.locator('.pick').evaluateAll((all) => all.map((node) => node.getAttribute('aria-label')!))) {
    if (await next.isVisible()) break;
    await button(page, word).tap();
    await expect(page.locator('[data-changing]')).toHaveCount(0);
  }
  await next.tap();
  await expect(page.locator('.pick')).toHaveCount(4);

  await button(page, 'Zum Menü').tap();
  await openSettings(page);
  await openSection(page, 'Über die App');
  await button(page, 'Lizenz der Schrift').tap();
  await expect(page.getByText(/SIL OPEN FONT LICENSE/)).toBeVisible();
  expect(await loadedFonts(page)).toEqual(['400', '700']);
});

test('the sounds of the letters are played without a network', async ({ page, server, browserName }) => {
  await page.addInitScript(() => {
    const seen = { sources: [] as string[], over: 0 };
    Object.assign(window, { seen });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.src.startsWith('blob:')) {
        seen.sources.push(this.src);
        this.addEventListener('ended', () => { seen.over++; }, { once: true });
      }
      return play.call(this);
    };
  });
  const seen = () => page.evaluate(() => (window as unknown as { seen: { sources: string[]; over: number } }).seen);
  await openFirstTime(page, server.url);
  await store(page, [{ store: 'profiles', value: child('Willi', { active: ['S'] }) }]);
  await server.stop();
  await page.reload();
  await button(page, 'Willi').tap();
  await button(page, 'Buchstaben lernen').tap();
  await button(page, 'Buchstaben anhören').tap();
  await expect.poll(async () => (await seen()).sources.length).toBe(1);
  expect(await lettersOf(page, (await seen()).sources[0])).toBe('S');
  // To the end, where the browser is sure to know the format; WebKit on Linux may lack it.
  if (browserName === 'chromium') await expect.poll(async () => (await seen()).over).toBe(1);
});

test.describe('a new version', () => {
  /** Builds the app with a change that can be seen from outside. */
  async function buildNext(folder: string): Promise<void> {
    await build({
      root,
      logLevel: 'silent',
      build: { outDir: folder, emptyOutDir: true },
      plugins: [{
        name: 'next-version',
        transform: (code, id) => (id.endsWith('/src/main.ts') ? `${code}\ndocument.documentElement.dataset.version = 'next';` : undefined),
      }],
    });
  }
  const version = (page: Page) => page.locator('html').getAttribute('data-version');
  const waiting = (page: Page) =>
    page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting?.state);
  /** Opens the app until the new version is there. */
  async function openNext(page: Page, url: string): Promise<void> {
    // The browser tidies up some time after the last page was closed; a page opened too early keeps the old version.
    await page.waitForTimeout(1000);
    await expect(async () => {
      await page.goto(url);
      const seen = await version(page);
      if (seen === null) await page.goto('about:blank');
      expect(seen).toBe('next');
    }).toPass({ intervals: [3000] });
  }
  const comeToForeground = (page: Page) => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });

  test('is fetched in the background and starts only after all pages were closed', async ({ page, context, server }, info) => {
    const folder = info.outputPath('dist');
    await buildNext(folder);
    await openFirstTime(page, server.url);
    await addWilli(page);
    const second = await context.newPage();
    await second.goto(server.url);
    let loads = 0;
    for (const open of [page, second]) open.on('load', () => { loads++; });

    server.publish(folder);
    await comeToForeground(page);
    await expect.poll(() => waiting(page)).toBe('installed');
    // Nothing happens to whoever is playing.
    await page.waitForTimeout(500);
    expect(loads).toBe(0);
    await page.reload();
    await expect(button(page, 'Willi')).toBeVisible();
    expect(await version(page)).toBeNull();
    await button(page, 'Willi').tap();
    await button(page, 'Buchstaben lernen').tap();
    await expect(page.locator('.pick')).toHaveCount(4);
    expect(await page.locator('.pick img').evaluateAll((all) => all.every((img) => (img as HTMLImageElement).naturalWidth > 0))).toBe(true);

    // One page is still open.
    await page.close();
    expect(await waiting(second)).toBe('installed');
    const keeper = await context.newPage();
    await second.close();

    // Offline, so that it really comes from what was stored.
    await server.stop();
    await openNext(keeper, server.url);
    await expect(button(keeper, 'Willi')).toBeVisible();
    // The old version leaves nothing behind.
    const files = await storedFiles(keeper);
    expect(files.filter((file) => /^assets\/index-.*\.js$/.test(file))).toHaveLength(1);
    await rm(folder, { recursive: true });
  });

  test('that does not fit together is refused, and fetched again later', async ({ page, context }, info) => {
    const folder = info.outputPath('dist');
    await buildNext(folder);
    // Nothing comes to the rescue from the cache of the browser.
    const server = await serve(dist, '/Alphabino/', 0);
    await openFirstTime(page, server.url);
    await addWilli(page);
    const before = await storedFiles(page);

    // The service worker is new already, but one file still comes from an outdated copy.
    server.takeRequests();
    server.publish(folder, { stale: ['index.html'] });
    await comeToForeground(page);
    const asked: string[] = [];
    await expect.poll(() => asked.push(...server.takeRequests()) && asked).toContain('/Alphabino/index.html');
    await expect.poll(() => page.evaluate(async () => {
      const registration = (await navigator.serviceWorker.getRegistration())!;
      return registration.installing === null;
    })).toBe(true);

    const keeper = await context.newPage();
    await page.close();
    await keeper.waitForTimeout(1000);
    await keeper.goto(server.url);
    await expect(button(keeper, 'Willi')).toBeVisible();
    expect(await version(keeper)).toBeNull();
    expect(await waiting(keeper)).toBeUndefined();
    expect(await storedFiles(keeper)).toEqual(before);

    server.publish(folder);
    await comeToForeground(keeper);
    await expect.poll(() => waiting(keeper)).toBe('installed');
    await keeper.goto('about:blank');
    await openNext(keeper, server.url);
    await expect(button(keeper, 'Willi')).toBeVisible();
    await server.stop();
    await rm(folder, { recursive: true });
  });

  test('is not looked for while the app goes to the background', async ({ page, server }) => {
    await openFirstTime(page, server.url);
    server.takeRequests();
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); });
    await comeToForeground(page);
    await page.waitForTimeout(500);
    expect(server.takeRequests()).toEqual([]);
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); });
    await comeToForeground(page);
    await expect.poll(() => server.takeRequests()).toEqual(['/Alphabino/sw.js']);
  });
});

test.describe('installation', () => {
  test('the manifest fits the subfolder and the colours of the app', async ({ page, server }) => {
    await page.goto(server.url);
    const href = await page.locator('link[rel=manifest]').getAttribute('href');
    const address = new URL(href!, server.url);
    const manifest = await (await page.request.get(address.href)).json();
    expect(manifest).toMatchObject({
      name: 'Alphabino', short_name: 'Alphabino', lang: 'de', display: 'standalone', orientation: 'landscape',
    });
    // Without an id of its own the address counts, which no other app of the same owner has.
    expect(manifest.id).toBeUndefined();
    for (const member of ['start_url', 'scope']) expect(new URL(manifest[member], address).href).toBe(server.url);
    const sky = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sky').trim());
    expect([manifest.theme_color, manifest.background_color, await page.locator('meta[name=theme-color]').getAttribute('content')])
      .toEqual([sky, sky, sky]);

    expect(manifest.icons.map((icon: { sizes: string; purpose?: string }) => `${icon.sizes} ${icon.purpose ?? 'any'}`))
      .toEqual(['192x192 any', '512x512 any', '512x512 maskable']);
    const touch = await page.locator('link[rel=apple-touch-icon]').getAttribute('href');
    const favicon = await page.locator('link[rel=icon]').getAttribute('href');
    const images = [...manifest.icons, { src: touch, sizes: '180x180' }, { src: favicon, sizes: '64x64' }];
    for (const { src, sizes: size } of images) {
      const response = await page.request.get(new URL(src, address).href);
      expect(response.headers()['content-type'], src).toBe('image/png');
      const png = await response.body();
      expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(size);
    }
    // Colour type 2 has no alpha channel, which iOS would show in black.
    expect(readFileSync(join(dist, 'icons/apple-touch-icon.png'))[25]).toBe(2);
  });

  test('iOS opens it like an app of its own', async ({ page, server }) => {
    await page.goto(server.url);
    const meta = (name: string) => page.locator(`meta[name="${name}"]`).getAttribute('content');
    expect(await meta('apple-mobile-web-app-capable')).toBe('yes');
    expect(await meta('apple-mobile-web-app-title')).toBe('Alphabino');
    expect(await meta('apple-mobile-web-app-status-bar-style')).toBe('default');
    await expectFits(page);
  });
});
