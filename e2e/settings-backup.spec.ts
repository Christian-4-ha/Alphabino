import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Download, Page } from '@playwright/test';
import { child, expectTapSize, openSettings, sizes, store } from './helpers';
import {
  blockStorage, button, dialog, drawPhoto, expectReadable, failWrites, openSection, profiles, read, start, storedImages, targets,
} from './settings-helpers';

test.use({ hasTouch: true, viewport: sizes['iPad quer'], locale: 'de-DE', timezoneId: 'Europe/Berlin' });

const chooser = (page: Page) => page.getByLabel('Datei auswählen');
const none = (page: Page) => page.getByText('Von diesem Gerät gibt es noch keine Sicherung.');
const last = (page: Page) => page.getByText(/^Letzte Sicherung von diesem Gerät: \d+\. \S+ \d{4}$/);
const names = async (page: Page) => (await profiles(page)).map((p) => p.name);

const backup = (over: object = {}) => ({
  app: 'alphabino',
  version: 1,
  createdAt: '2026-12-24T17:30:00.000Z',
  profiles: [child('Willi'), child('Mia', { active: ['A', 'M'] })],
  progress: [],
  settings: { letterAudio: 'name', standards: {}, hidden: [] },
  ownPictures: [],
  recordings: [],
  media: [],
  ...over,
});
const file = (content: unknown, name = 'alphabino-sicherung-2026-12-24.json') => ({
  name, mimeType: 'application/json', buffer: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)),
});

/** A backup with a photo of a child, an own picture and a recording. */
async function richBackup(page: Page): Promise<ReturnType<typeof backup>> {
  const photo = await drawPhoto(page, 600, 600);
  const data = photo.buffer.toString('base64');
  return backup({
    profiles: [child('Willi', { avatar: { mediaId: 'face' } }), child('Mia'), child('Ben')],
    ownPictures: [{ id: 'own:1', letter: 'W', word: 'Willi', image: { mediaId: 'photo' } }],
    recordings: [{ key: 'letter:M', mediaId: 'mmm' }],
    media: [
      { id: 'face', mime: 'image/jpeg', data }, { id: 'photo', mime: 'image/jpeg', data },
      { id: 'mmm', mime: 'audio/mp4', data: 'QUJD' },
    ],
  });
}

async function openBackup(page: Page): Promise<void> {
  await start(page, [child('Ada')]);
  await openSection(page, 'Sicherung');
}

async function create(page: Page): Promise<void> {
  await button(page, 'Sicherung erstellen').tap();
  await expect(button(page, 'Datei sichern')).toBeVisible();
  // It takes no taps in its first moment.
  await page.waitForTimeout(400);
}

const contentOf = async (download: Download) => JSON.parse(await readFile(await download.path(), 'utf8'));

interface Shared { name: string; type: string; text: string; isActive: boolean; keys: string[] }
/** Replaces sharing by the device; every call ends the way `outcomes` says, the last one for good. */
const fakeShare = (page: Page, ...outcomes: ('done' | 'pending' | string)[]) => page.addInitScript((all) => {
  const shared: object[] = [];
  Object.assign(window, { shared });
  let isOpen = false;
  Object.assign(navigator, {
    canShare: ({ files }: ShareData) => files?.length === 1,
    async share(data: ShareData) {
      if (isOpen) throw new DOMException('busy', 'InvalidStateError');
      const { isActive } = navigator.userActivation;
      const outcome = all[Math.min(shared.length, all.length - 1)];
      const [first] = data.files!;
      const entry = { name: first.name, type: first.type, text: '', isActive, keys: Object.keys(data) };
      shared.push(entry);
      isOpen = true;
      entry.text = await first.text();
      if (outcome === 'pending') await new Promise(() => {});
      isOpen = false;
      if (outcome !== 'done') throw new DOMException(outcome, outcome);
    },
  });
}, outcomes);
const shared = (page: Page) => page.evaluate(() => (window as unknown as { shared: Shared[] }).shared);

test.describe('saving', () => {
  test('downloads a file where nothing can be shared, and remembers the day', async ({ page }) => {
    await openBackup(page);
    await expect(none(page)).toBeVisible();
    await create(page);
    await expect(none(page)).toBeVisible();
    const waiting = page.waitForEvent('download');
    await button(page, 'Datei sichern').tap();
    const download = await waiting;
    expect(download.suggestedFilename()).toMatch(/^alphabino-sicherung-\d{4}-\d\d-\d\d\.json$/);
    expect(await contentOf(download)).toMatchObject({ app: 'alphabino', version: 1, profiles: [{ name: 'Ada' }] });
    await expect(last(page)).toBeVisible();
    await page.goto('./');
    await openSettings(page);
    await openSection(page, 'Sicherung');
    await expect(last(page)).toBeVisible();
  });

  test('hands the file to the device at once with the tap', async ({ page }) => {
    await fakeShare(page, 'done');
    await openBackup(page);
    await create(page);
    expect(await shared(page)).toEqual([]);
    await button(page, 'Datei sichern').tap();
    await expect(last(page)).toBeVisible();
    const [call] = await shared(page);
    expect(call).toMatchObject({ type: 'application/json', isActive: true, keys: ['files'] });
    expect(call.name).toMatch(/^alphabino-sicherung-.*\.json$/);
    expect(JSON.parse(call.text).profiles).toHaveLength(1);
    await expect(page.getByRole('status').filter({ hasText: 'gesichert' })).toBeVisible();
    await button(page, 'Noch einmal sichern').tap();
    await expect.poll(async () => (await shared(page)).length).toBe(2);
  });

  test('takes cancelling and tapping twice calmly', async ({ page }) => {
    await fakeShare(page, 'AbortError', 'pending');
    await openBackup(page);
    await create(page);
    await button(page, 'Datei sichern').tap();
    await expect.poll(async () => (await shared(page)).length).toBe(1);
    await button(page, 'Datei sichern').tap();
    await button(page, 'Datei sichern').tap();
    await expect.poll(async () => (await shared(page)).length).toBe(2);
    await expect(page.getByRole('alert').filter({ hasText: /./ })).toHaveCount(0);
    await expect(none(page)).toBeVisible();
    await expect(button(page, 'Datei sichern')).toBeEnabled();
  });

  test('offers a download when sharing fails', async ({ page }) => {
    await fakeShare(page, 'NotAllowedError');
    await openBackup(page);
    await create(page);
    await expect(button(page, 'Herunterladen')).toBeHidden();
    await button(page, 'Datei sichern').tap();
    await expect(page.getByRole('alert').filter({ hasText: 'nicht geklappt' })).toBeVisible();
    await expect(none(page)).toBeVisible();
    const waiting = page.waitForEvent('download');
    await button(page, 'Herunterladen').tap();
    expect((await contentOf(await waiting)).app).toBe('alphabino');
    await expect(last(page)).toBeVisible();
  });

  test('a double tap on the first button does not hit the second one', async ({ page }) => {
    await fakeShare(page, 'done');
    await openBackup(page);
    // Until the page itself takes taps. The lower edge is where the buttons overlap.
    await page.waitForTimeout(400);
    const box = (await button(page, 'Sicherung erstellen').boundingBox())!;
    for (let i = 0; i < 2; i++) {
      await page.touchscreen.tap(box.x + 40, box.y + box.height - 4);
      await page.waitForTimeout(150);
    }
    await expect(button(page, 'Datei sichern')).toBeVisible();
    await page.waitForTimeout(400);
    expect(await shared(page)).toEqual([]);
  });

  test('says what it is doing, and can be left meanwhile', async ({ page }) => {
    const errors: Error[] = [];
    page.on('pageerror', (error) => errors.push(error));
    await openBackup(page);
    const release = await blockStorage(page);
    await button(page, 'Sicherung erstellen').tap();
    await expect(page.getByRole('status').filter({ hasText: 'Wird vorbereitet' })).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Fortschritt' })).toBeVisible();
    await expect(button(page, 'Sicherung erstellen')).toBeHidden();
    await openSection(page, 'Über die App');
    await release();
    await page.waitForTimeout(500);
    await expect(button(page, 'Datei sichern')).toHaveCount(0);
    expect(errors).toEqual([]);
    await openSection(page, 'Sicherung');
    await create(page);
  });

  test('is not offered if it could not be restored', async ({ page }) => {
    await fakeShare(page, 'done');
    await start(page, [child('Ada', { name: 'x'.repeat(100_000) })]);
    await openSection(page, 'Sicherung');
    await button(page, 'Sicherung erstellen').tap();
    const alert = page.getByRole('alert').filter({ hasText: /./ });
    await expect(alert).toContainText('ließe sich später nicht wiederherstellen');
    await expect(alert).toContainText('Lösche Alphabino nicht');
    await expect(button(page, 'Datei sichern')).toBeHidden();
    await expect(none(page)).toBeVisible();
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
  });

  test('says if a photo is gone', async ({ page }) => {
    await openBackup(page);
    await store(page, [{ store: 'ownPictures', value: { id: 'own:1', letter: 'W', word: 'Willi', image: { mediaId: 'gone' } } }]);
    await create(page);
    await expect(page.getByText('1 Foto oder Aufnahme fehlt auf diesem Gerät und ist deshalb nicht in der Datei.')).toBeVisible();
    const waiting = page.waitForEvent('download');
    await button(page, 'Datei sichern').tap();
    expect((await contentOf(await waiting)).ownPictures).toEqual([]);
  });

  test('that fails can be tried again', async ({ page }) => {
    await openBackup(page);
    await page.evaluate(() => {
      const original = IDBObjectStore.prototype.openCursor;
      IDBObjectStore.prototype.openCursor = function () {
        IDBObjectStore.prototype.openCursor = original;
        throw new DOMException('broken', 'UnknownError');
      };
    });
    await button(page, 'Sicherung erstellen').tap();
    await expect(page.getByRole('alert').filter({ hasText: 'nicht erstellen' })).toBeVisible();
    await create(page);
    await expect(page.getByRole('alert').filter({ hasText: /./ })).toHaveCount(0);
  });
});

test.describe('restoring', () => {
  test('shows what is in the file, and replaces everything only after a yes', async ({ page }) => {
    await openBackup(page);
    await chooser(page).setInputFiles(file(await richBackup(page)));
    await expect(dialog(page)).toHaveAccessibleName('Diese Sicherung wiederherstellen?');
    for (const text of ['Erstellt am 24. Dezember 2026 um 18:30 Uhr', '3 Kinder: Willi, Mia und Ben', '1 eigenes Bild', '1 Aufnahme']) {
      await expect(dialog(page)).toContainText(text);
    }
    await expect(dialog(page)).toContainText('Alles, was jetzt auf diesem Gerät ist, wird ersetzt');
    await expect(button(page, 'Abbrechen')).toBeFocused();
    expect(await names(page)).toEqual(['Ada']);

    await button(page, 'Abbrechen').tap();
    await expect(dialog(page)).toHaveCount(0);
    expect(await names(page)).toEqual(['Ada']);

    // The same file once more.
    await chooser(page).setInputFiles(file(await richBackup(page)));
    await page.waitForTimeout(400);
    await button(page, 'Alles ersetzen').dblclick();
    await expect(page.getByRole('heading', { name: 'Alphabino' })).toBeVisible();
    await expect(page.locator('.child-card')).toHaveText(['Willi', 'Mia', 'Ben']);
    await expect.poll(() => page.locator('.child-card img').first().evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(600);
    expect(await names(page)).toEqual(['Willi', 'Mia', 'Ben']);
    expect(await read(page, 'settings')).toMatchObject([{ letterAudio: 'name' }]);
    expect(await storedImages(page)).toHaveLength(2);
  });

  test('moves everything to another device', async ({ page, browser }) => {
    await start(page, [child('Willi', { active: ['W'] })]);
    const photo = await drawPhoto(page, 700, 500);
    await page.evaluate((base64) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer;
      return new Promise<void>((resolve) => {
        const request = indexedDB.open('alphabino');
        request.onsuccess = () => {
          const tx = request.result.transaction(['media', 'ownPictures'], 'readwrite');
          tx.objectStore('media').put({ bytes, mime: 'image/jpeg' }, 'photo');
          tx.objectStore('ownPictures').put({ id: 'own:1', letter: 'W', word: 'Willi', image: { mediaId: 'photo' } });
          tx.oncomplete = () => { request.result.close(); resolve(); };
        };
      });
    }, photo.buffer.toString('base64'));
    await store(page, [{ store: 'progress', key: ['Willi', 'letters'], value: {
      states: { W: { stage: 4, lastSeen: 9 } }, introduced: ['W'], taskCount: 9, missesInRow: 0, recent: ['W'],
    } }, { store: 'settings', key: 'settings', value: { letterAudio: 'name', standards: { W: 'own:1' }, hidden: ['de:wal'] } }]);
    await openSection(page, 'Sicherung');
    await create(page);
    const waiting = page.waitForEvent('download');
    await button(page, 'Datei sichern').tap();
    const path = await (await waiting).path();

    const context = await browser.newContext({ hasTouch: true, viewport: sizes['iPhone quer'], baseURL: 'http://localhost:4173' });
    const other = await context.newPage();
    await start(other, [child('Test')]);
    await openSection(other, 'Sicherung');
    await chooser(other).setInputFiles(path);
    await other.waitForTimeout(400);
    await button(other, 'Alles ersetzen').tap();
    await expect(other.locator('.child-card')).toHaveText(['Willi']);
    expect(await storedImages(other)).toEqual(await storedImages(page));
    for (const name of ['profiles', 'progress', 'settings', 'ownPictures']) expect(await read(other, name)).toEqual(await read(page, name));
    // The date belongs to the device the file was made on.
    await openSettings(other);
    await openSection(other, 'Sicherung');
    await expect(none(other)).toBeVisible();
    await context.close();
  });

  test('reloads other tabs, so that a running game does not write old progress', async ({ page, context }) => {
    await openBackup(page);
    const other = await context.newPage();
    await other.goto('./');
    await button(other, 'Ada').tap();
    await button(other, 'Buchstaben lernen').tap();
    await expect(other.locator('.picks')).toBeVisible();
    await page.bringToFront();
    let loads = 0;
    page.on('load', () => { loads++; });
    await chooser(page).setInputFiles(file(backup()));
    await page.waitForTimeout(400);
    await button(page, 'Alles ersetzen').tap();
    await expect(page.locator('.child-card')).toHaveText(['Willi', 'Mia']);
    await expect(other.locator('.child-card')).toHaveText(['Willi', 'Mia']);
    // The tab itself goes on without a new start.
    await page.waitForTimeout(300);
    expect(loads).toBe(0);
    expect(await read(page, 'progress')).toEqual([]);
  });

  test('refuses wrong files and says why', async ({ page }) => {
    await openBackup(page);
    const alert = page.getByRole('alert').filter({ hasText: /./ });
    for (const [content, message] of [
      ['{"name":"Einkaufsliste"}', 'Das ist keine Sicherung von Alphabino.'],
      [JSON.stringify(backup()).slice(0, -20), 'beschädigt'],
      [backup({ profiles: [child('Willi', { active: ['?'] })] }), 'beschädigt'],
      [backup({ version: 2 }), 'neueren Version'],
    ] as const) {
      await chooser(page).setInputFiles(file(content));
      await expect(alert).toContainText(message);
      await expect(dialog(page)).toHaveCount(0);
    }
    await chooser(page).setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([255, 216, 255, 224]) });
    await expect(alert).toContainText('keine Sicherung');
    expect(await names(page)).toEqual(['Ada']);
    // A good one afterwards takes the message away.
    await chooser(page).setInputFiles(file(backup()));
    await expect(dialog(page)).toBeVisible();
    await expect(alert).toHaveCount(0);
  });

  test('does not blame the file when the device cannot check it', async ({ page }) => {
    await openBackup(page);
    await page.evaluate(() => {
      const { parse } = JSON;
      JSON.parse = () => {
        JSON.parse = parse;
        throw new RangeError('Out of memory');
      };
    });
    await chooser(page).setInputFiles(file(backup()));
    const alert = page.getByRole('alert').filter({ hasText: /./ });
    await expect(alert).toContainText('ließ sich nicht prüfen');
    await expect(alert).toContainText('kann trotzdem in Ordnung sein');
    await expect(dialog(page)).toHaveCount(0);
    await chooser(page).setInputFiles(file(backup()));
    await expect(dialog(page)).toBeVisible();
  });

  test('without enough space leaves everything as it was', async ({ page }) => {
    await openBackup(page);
    await chooser(page).setInputFiles(file(backup()));
    await page.waitForTimeout(400);
    await failWrites(page);
    await button(page, 'Alles ersetzen').tap();
    await expect(dialog(page).getByRole('alert')).toContainText('zu wenig Platz');
    await expect(dialog(page).getByRole('alert')).toContainText('geblieben, wie es war');
    expect(await names(page)).toEqual(['Ada']);
    await button(page, 'Alles ersetzen').tap();
    await expect(page.locator('.child-card')).toHaveText(['Willi', 'Mia']);
  });

  test('cannot be left half-way', async ({ page }) => {
    await openBackup(page);
    await chooser(page).setInputFiles(file(backup()));
    await page.waitForTimeout(400);
    const release = await blockStorage(page);
    await button(page, 'Alles ersetzen').tap();
    await expect(dialog(page).getByRole('status')).toContainText('Wird wiederhergestellt');
    await expect(button(page, 'Abbrechen')).toBeDisabled();
    await expect(button(page, 'Alles ersetzen')).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeVisible();
    await release();
    await expect(page.locator('.child-card')).toHaveText(['Willi', 'Mia']);
  });

  test('offers a new start when the storage hangs', async ({ page }) => {
    await page.clock.install();
    await openBackup(page);
    await chooser(page).setInputFiles(file(backup()));
    await expect(dialog(page)).toBeVisible();
    await page.clock.runFor(1_000);
    await blockStorage(page);
    await button(page, 'Alles ersetzen').tap();
    await expect(dialog(page).getByRole('status')).toContainText('Wird wiederhergestellt');
    await page.clock.runFor(60_000);
    await expect(dialog(page).getByRole('alert')).toHaveText('');
    await page.clock.runFor(70_000);
    await expect(dialog(page).getByRole('alert')).toContainText('antwortet nicht');
    await page.keyboard.press('Escape');
    await button(page, 'Neu starten').tap();
    await expect(page.locator('.child-card')).toHaveText(['Ada']);
  });

  test('does not open a dialog on a page that has been left', async ({ page }) => {
    const errors: Error[] = [];
    page.on('pageerror', (error) => errors.push(error));
    await openBackup(page);
    await page.evaluate(() => {
      const { text } = Blob.prototype;
      Blob.prototype.text = async function () {
        await new Promise((resolve) => { setTimeout(resolve, 600); });
        return text.call(this);
      };
    });
    await chooser(page).setInputFiles(file(backup()));
    await expect(page.getByText('Datei wird geprüft …')).toBeVisible();
    await openSection(page, 'Ton');
    await page.waitForTimeout(1_500);
    await expect(dialog(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('a backup without children leads to the first start', async ({ page }) => {
    await openBackup(page);
    await chooser(page).setInputFiles(file(backup({ profiles: [] })));
    await expect(dialog(page)).toContainText('Kein Kind');
    await page.waitForTimeout(400);
    await button(page, 'Alles ersetzen').tap();
    await expect(page.getByLabel('Name des Kindes')).toBeVisible();
  });
});

test.describe('on a device without children', () => {
  const restore = (page: Page) => button(page, 'Sicherung wiederherstellen');
  const form = (page: Page) => page.getByLabel('Name des Kindes');
  const open = (page: Page) => page.getByRole('dialog', { name: 'Sicherung wiederherstellen' });

  test('brings the children back without the gate', async ({ page }) => {
    await page.goto('./');
    await restore(page).tap();
    await expect(open(page)).toBeVisible();
    await chooser(page).setInputFiles(file(await richBackup(page)));
    await expect(dialog(page)).toContainText('3 Kinder: Willi, Mia und Ben');
    // Only what is true here.
    await expect(dialog(page)).toContainText('Es geht also nichts verloren');
    await expect(dialog(page)).not.toContainText('ersetzt');
    await expect(open(page)).toHaveCount(0);
    await page.waitForTimeout(400);
    await button(page, 'Wiederherstellen').tap();
    await expect(page.locator('.child-card')).toHaveText(['Willi', 'Mia', 'Ben']);
    await expect.poll(() => page.locator('.child-card img').first().evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(600);
    expect(await storedImages(page)).toHaveLength(2);
    await page.reload();
    await expect(page.locator('.child-card')).toHaveCount(3);
  });

  test('cancelling at either step leads back to the form as it was', async ({ page }) => {
    await page.goto('./');
    await form(page).fill('Ada');
    await restore(page).tap();
    await button(page, 'Abbrechen').tap();
    await expect(open(page)).toHaveCount(0);
    await expect(restore(page)).toBeFocused();
    await restore(page).tap();
    await chooser(page).setInputFiles(file(backup()));
    await expect(dialog(page)).toBeVisible();
    await button(page, 'Abbrechen').tap();
    await expect(page.locator('dialog')).toHaveCount(0);
    await expect(form(page)).toHaveValue('Ada');
    expect(await names(page)).toEqual([]);
    await button(page, 'Speichern').tap();
    await expect(page.locator('.child-card')).toHaveText(['Ada']);
  });

  test('a wrong file changes nothing, and a right one can follow', async ({ page }) => {
    await page.goto('./');
    await restore(page).tap();
    await chooser(page).setInputFiles(file('{"name":"Einkaufsliste"}'));
    await expect(open(page).getByRole('alert')).toContainText('keine Sicherung von Alphabino');
    await expect(dialog(page)).toHaveCount(0);
    expect(await names(page)).toEqual([]);
    await chooser(page).setInputFiles(file(backup()));
    await expect(dialog(page)).toBeVisible();
    await button(page, 'Abbrechen').tap();
    await expect(form(page)).toBeVisible();
  });

  test('does not come back with a file that was still being read when it was cancelled', async ({ page }) => {
    await page.goto('./');
    await page.evaluate(() => {
      const { text } = Blob.prototype;
      Blob.prototype.text = async function () {
        await new Promise((resolve) => { setTimeout(resolve, 600); });
        return text.call(this);
      };
    });
    await restore(page).tap();
    await chooser(page).setInputFiles(file(backup()));
    await expect(page.getByText('Datei wird geprüft …')).toBeVisible();
    await button(page, 'Abbrechen').tap();
    await page.waitForTimeout(1_200);
    await expect(page.locator('dialog')).toHaveCount(0);
  });

  test('warns if there are still photos and recordings after all children were deleted', async ({ page }) => {
    await page.goto('./');
    await expect(form(page)).toBeVisible();
    await store(page, [{ store: 'ownPictures', value: { id: 'own:1', letter: 'W', word: 'Willi', image: { mediaId: 'photo' } } }, { store: 'recordings', value: 'mmm', key: 'letter:M' }]);
    await restore(page).tap();
    await chooser(page).setInputFiles(file(backup()));
    await expect(dialog(page)).toContainText('Eigene Fotos und Aufnahmen auf diesem Gerät werden ersetzt.');
    await expect(dialog(page)).toContainText('nicht rückgängig');
    await expect(button(page, 'Alles ersetzen')).toBeVisible();
  });

  test('is not offered for further children', async ({ page }) => {
    await start(page, [child('Ada')]);
    await button(page, 'Kind hinzufügen').tap();
    await expect(form(page)).toBeVisible();
    await expect(restore(page)).toHaveCount(0);
  });
});

for (const [name, viewport] of Object.entries(sizes)) {
  test.describe(name, () => {
    test.use({ viewport });

    test('restoring from the first form can be read and tapped', async ({ page }) => {
      await page.goto('./');
      await button(page, 'Sicherung wiederherstellen').tap();
      const choices = page.getByRole('dialog').getByRole('button').or(chooser(page));
      const check = async () => {
        await expectReadable(page);
        await expectTapSize(choices, 48);
        for (const choice of await choices.all()) await expect(choice).toBeInViewport({ ratio: 1 });
      };
      await check();
      await chooser(page).setInputFiles(file(backup({ version: 2 })));
      await expect(page.getByRole('dialog').getByRole('alert')).toContainText('neueren Version');
      await check();
    });

    test('everything can be read and tapped', async ({ page }) => {
      await fakeShare(page, 'NotAllowedError');
      await openBackup(page);
      const check = async () => {
        await expectReadable(page);
        await expectTapSize(targets(page), 48);
      };
      await check();
      await create(page);
      await button(page, 'Datei sichern').tap();
      await expect(button(page, 'Herunterladen')).toBeVisible();
      await check();
      const long = 'Maximiliane-Annegret Lis';
      await chooser(page).setInputFiles(file(backup({ profiles: [1, 2, 3, 4, 5].map((i) => child(`${i}`, { name: long })) })));
      await expect(dialog(page)).toBeVisible();
      await expectReadable(page);
      await expectTapSize(dialog(page).getByRole('button'), 48);
      const expectButtons = async () => {
        for (const choice of ['Abbrechen', 'Alles ersetzen']) await expect(button(page, choice)).toBeInViewport({ ratio: 1 });
      };
      await expectButtons();
      await failWrites(page);
      await button(page, 'Alles ersetzen').tap();
      await expect(dialog(page).getByRole('alert')).toContainText('zu wenig Platz');
      await expectReadable(page);
      await expectButtons();
      expect(await dialog(page).evaluate((d) => d.scrollHeight - d.clientHeight)).toBeLessThanOrEqual(1);
    });
  });
}
