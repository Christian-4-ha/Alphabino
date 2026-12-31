import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { dumpDatabase, putDatabase } from '../saved-states/database';
import { mediaOf, recordsOf, savedStates } from '../saved-states';
import type { SavedState } from '../saved-states';
import type { OwnPicture } from '../src/storage/pictures';
import type { Profile } from '../src/storage/profiles';
import { fakeSounds, fakeVoice, openMode, openSettings, sizes, speechLog } from './helpers';
import { button, dialog, openLetter } from './settings-helpers';

/**
 * What families have on their devices has to work in every later version,
 * without uploading anything again. src/storage/saved-states.test.ts compares
 * all of it; this is what a child and its parents notice.
 */
test.use({ hasTouch: true, viewport: sizes['iPad quer'], locale: 'de-DE', timezoneId: 'Europe/Berlin' });

const base64At = (page: Page, url: string) => page.evaluate(async (address) => {
  const bytes = new Uint8Array(await (await fetch(address)).arrayBuffer());
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
}, url);

/** The content of the photos and recordings that Mia and Willi have, as the old version stored it. */
function originalsOf({ database }: SavedState) {
  const media = mediaOf(database);
  const valuesOf = <T>(store: string) => recordsOf(database, store).map((record) => record.value as T);
  const willi = valuesOf<Profile>('profiles').find((p) => p.name === 'Willi')!;
  const mama = valuesOf<OwnPicture>('ownPictures').find((p) => p.word === 'Mama')!;
  const recording = (key: string) => media[recordsOf(database, 'recordings').find((record) => record.key === key)!.value as string].bytes.$bytes;
  return {
    face: media[(willi.avatar as { mediaId: string }).mediaId].bytes.$bytes,
    mama: media[mama.image.mediaId].bytes.$bytes,
    wordMama: recording(`picture:${mama.id}`),
    soundM: recording('letter:M'),
  };
}

/** The sound that is played last, once there are more than `before`. */
async function playedAfter(page: Page, before: number): Promise<string> {
  const sounds = async () => (await speechLog(page)).filter((entry) => entry.startsWith('play '));
  await expect.poll(async () => (await sounds()).length).toBeGreaterThan(before);
  return base64At(page, (await sounds()).at(-1)!.slice('play '.length));
}
const countPlayed = async (page: Page) => (await speechLog(page)).filter((entry) => entry.startsWith('play ')).length;

/** From the children through a game into the settings: everything is there, to be seen and to be heard. */
async function expectAllThere(page: Page, state: SavedState): Promise<void> {
  const { expected } = state;
  const originals = originalsOf(state);
  await expect(page.locator('.child-card')).toHaveText(expected.children.map((child) => child.name));
  const face = button(page, 'Willi').locator('img');
  await expect.poll(() => face.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(80);
  expect(await base64At(page, (await face.getAttribute('src'))!)).toBe(originals.face);

  await button(page, 'Mia').tap();
  await openMode(page);
  // Mia has M and W, which take turns.
  const next = button(page, 'Nächster Buchstabe');
  const mama = page.locator('.picks').getByRole('button', { name: 'Mama', exact: true });
  const letter = page.locator('.letter-card');
  await expect(letter).toHaveAccessibleName(/^Buchstabe [MW]$/);
  if (await letter.getAttribute('aria-label') === 'Buchstabe W') {
    await page.locator('.picks').getByRole('button', { name: 'Willi', exact: true }).tap();
    await next.tap();
  }
  await expect(letter).toHaveAccessibleName('Buchstabe M');
  const photo = mama.locator('img');
  await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(80);
  expect(await base64At(page, (await photo.getAttribute('src'))!)).toBe(originals.mama);
  let before = await countPlayed(page);
  await mama.tap();
  expect(await playedAfter(page, before)).toBe(originals.wordMama);
  await expect(next).toBeVisible();

  await button(page, 'Zum Menü').tap();
  await openSettings(page);
  await openLetter(page, 'M');
  before = await countPlayed(page);
  await button(page, 'Anhören').tap();
  expect(await playedAfter(page, before)).toBe(originals.soundM);

  const now = await page.evaluate(dumpDatabase);
  expect(mediaOf(now)).toEqual(mediaOf(state.database));
  for (const store of ['profiles', 'ownPictures', 'recordings', 'settings']) {
    expect(recordsOf(now, store), store).toHaveLength(recordsOf(state.database, store).length);
  }
}

test.beforeEach(async ({ page }) => {
  await fakeVoice(page);
  await fakeSounds(page);
});

for (const state of savedStates) {
  test.describe(`version ${state.version}`, () => {
    test('what it left on the device is there after the update', async ({ page }) => {
      // The same address without the app, which would create its own database.
      await page.route('**/leer.html', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>leer</title>' }));
      await page.goto('./leer.html');
      await page.evaluate(putDatabase, state.database);
      await page.goto('./');
      await expectAllThere(page, state);
    });

    test('its backup brings everything back on an empty device', async ({ page }) => {
      await page.goto('./');
      await button(page, 'Sicherung wiederherstellen').tap();
      await page.getByLabel('Datei auswählen').setInputFiles({
        name: 'alphabino-sicherung-2026-12-30.json', mimeType: 'application/json', buffer: state.backup,
      });
      const { children, ownPictures } = state.expected;
      for (const text of [`${children.length} Kinder: `, `${ownPictures.length} eigene Bilder`, `${recordsOf(state.database, 'recordings').length} Aufnahmen`]) {
        await expect(dialog(page)).toContainText(text);
      }
      await page.waitForTimeout(400);
      await button(page, 'Wiederherstellen').tap();
      await expectAllThere(page, state);
    });
  });
}
