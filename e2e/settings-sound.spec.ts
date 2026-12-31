import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { child, expectTapSize, fakeVoice, lettersOf, openMode, openSettings, sizes, speechLog, store } from './helpers';
import {
  blockStorage, button, dialog, expectReadable, failWrites, openLetter, openPicture, openSection, read, row, start, targets,
} from './settings-helpers';

test.use({
  hasTouch: true,
  viewport: sizes['iPad quer'],
  // Other browsers do not start with options they do not know.
  launchOptions: ({ browserName }, use) => use(browserName === 'chromium'
    ? { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } : {}),
});

/** Why tests that really record are left out. */
const NO_MICROPHONE = 'Only Chromium has a fake microphone, and WebKit on Linux has no MediaRecorder either; recording in Safari is on the checklist for real devices';

const recorder = (page: Page) => page.getByRole('dialog');
const recordings = (page: Page) => read<string>(page, 'recordings');
const media = (page: Page) => read<{ bytes: ArrayBuffer; mime: string }>(page, 'media');
const sound = (page: Page) => page.getByRole('region', { name: 'Laut' });
const spoken = async (page: Page) => (await speechLog(page)).filter((entry) => entry.startsWith('say '));

/** Notes every microphone that is opened, and every start and end of a sound. */
async function watchDevices(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const seen = { tracks: [] as MediaStreamTrack[], played: [] as string[] };
    Object.assign(window, { seen });
    // Without any device, WebKit may lack it completely.
    if (!navigator.mediaDevices) {
      const getUserMedia = () => Promise.reject(new DOMException('no', 'NotFoundError'));
      Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia } });
    }
    const { mediaDevices } = navigator;
    const original = mediaDevices.getUserMedia.bind(mediaDevices);
    mediaDevices.getUserMedia = async (constraints) => {
      const stream = await original(constraints);
      seen.tracks.push(...stream.getTracks());
      return stream;
    };
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.src.startsWith('blob:')) seen.played.push(this.src);
      return play.call(this);
    };
  });
}
interface Seen { tracks: MediaStreamTrack[]; played: string[] }
const microphones = (page: Page) => page.evaluate(() => (window as unknown as { seen: Seen }).seen.tracks.map((t) => t.readyState));
const played = (page: Page) => page.evaluate(() => (window as unknown as { seen: Seen }).seen.played.length);

/** The bundled sound that was played last, as its letters. Empty for a recording. */
async function lastBundled(page: Page): Promise<string> {
  await expect.poll(() => played(page)).toBeGreaterThan(0);
  return lettersOf(page, await page.evaluate(() => (window as unknown as { seen: Seen }).seen.played.at(-1)!));
}

/** Leaves the settings and opens the mode. */
async function play(page: Page): Promise<void> {
  await button(page, 'Fertig').tap();
  await button(page, 'Willi').tap();
  await openMode(page);
}

async function record(page: Page, ms = 700): Promise<void> {
  await expect(recorder(page)).toContainText('Jetzt sprechen');
  await page.waitForTimeout(ms);
  await button(page, 'Stopp').tap();
}

test.beforeEach(async ({ page }) => {
  await fakeVoice(page);
  await watchDevices(page);
});

test.describe('recordings', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', NO_MICROPHONE);

  test('of a sound are made, counted, played, replaced and deleted', async ({ page }) => {
    await start(page, [child('Willi', { active: ['M'] })]);
    await openLetter(page, 'M');
    await expect(sound(page)).toContainText('„mmm“');
    await expect(sound(page)).toContainText('„Em“');
    await expect(sound(page).getByRole('button')).toHaveText(['Anhören', 'Selbst aufnehmen']);
    await expect(sound(page)).toContainText('mitgelieferte Laut');
    expect(await microphones(page)).toEqual([]);

    await sound(page).getByRole('button', { name: 'Selbst aufnehmen' }).tap();
    await expect(recorder(page)).toHaveAccessibleName('Laut von M aufnehmen');
    await expect(recorder(page).getByRole('progressbar')).toBeVisible();
    await record(page);
    await expect(recorder(page)).toHaveCount(0);
    expect(await microphones(page)).toEqual(['ended']);
    await expect(sound(page).getByRole('button')).toHaveText(['Anhören', 'Neu aufnehmen', 'Löschen']);
    const [first] = await recordings(page);
    const [stored] = await page.evaluate(() => new Promise<{ size: number; mime: string }[]>((resolve) => {
      const request = indexedDB.open('alphabino');
      request.onsuccess = () => {
        const all = request.result.transaction('media').objectStore('media').getAll();
        all.onsuccess = () => {
          request.result.close();
          resolve(all.result.map((m: { bytes: ArrayBuffer; mime: string }) => ({ size: m.bytes.byteLength, mime: m.mime })));
        };
      };
    }));
    expect(stored.size).toBeGreaterThan(100);
    expect(stored.mime).toMatch(/^audio\/(webm|mp4)/);

    await button(page, 'Anhören').tap();
    await expect.poll(() => played(page)).toBe(1);
    expect(await lastBundled(page)).toBe('');
    await expect(sound(page)).toContainText('Zu hören ist deine Aufnahme');
    expect(await spoken(page)).toEqual([]);

    await button(page, 'Neu aufnehmen').tap();
    await record(page);
    await expect(recorder(page)).toHaveCount(0);
    await expect.poll(async () => (await recordings(page))[0]).not.toBe(first);
    expect(await media(page)).toHaveLength(1);

    await button(page, 'Alle Buchstaben').tap();
    await expect(page.getByText('Alle Laute sind dabei, einer davon mit eigener Aufnahme')).toBeVisible();
    await page.getByRole('button', { name: 'M: Maus, eigene Aufnahme' }).tap();
    await sound(page).getByRole('button', { name: 'Löschen' }).tap();
    await expect(dialog(page)).toHaveAccessibleName('Laut von M löschen?');
    await dialog(page).getByRole('button', { name: 'Löschen' }).tap();
    await expect(sound(page).getByRole('button')).toHaveText(['Anhören', 'Selbst aufnehmen']);
    expect(await recordings(page)).toEqual([]);
    expect(await media(page)).toEqual([]);
    await button(page, 'Anhören').tap();
    await expect.poll(() => played(page)).toBe(2);
    expect(await lastBundled(page)).toBe('M');
  });

  test('of a sound replace the bundled one in the game', async ({ page }) => {
    await start(page, [child('Willi', { active: ['M'] })]);
    await openLetter(page, 'M');
    await button(page, 'Selbst aufnehmen').tap();
    await record(page);
    await expect(recorder(page)).toHaveCount(0);
    await play(page);
    await button(page, 'Buchstaben anhören').tap();
    expect(await lastBundled(page)).toBe('');
    expect(await played(page)).toBe(1);
    expect(await spoken(page)).toEqual(['say Buchstaben lernen']);
  });

  test('of a word replace the device voice in the game', async ({ page }) => {
    await start(page, [child('Willi', { active: ['W'] })]);
    await openPicture(page, 'W', 'Wal');
    await button(page, 'Anhören').tap();
    await expect.poll(() => spoken(page)).toEqual(['say Wal']);
    await button(page, 'Wort aufnehmen').tap();
    await expect(recorder(page)).toHaveAccessibleName('„Wal“ aufnehmen');
    await record(page);
    await expect(recorder(page)).toHaveCount(0);
    await button(page, 'Anhören').tap();
    await expect.poll(() => played(page)).toBe(1);
    await button(page, 'Buchstabe W').tap();
    await expect(row(page, 'Wal')).toContainText('Eigene Aufnahme');
    await button(page, 'Fertig').tap();
    await button(page, 'Willi').tap();
    await openMode(page);
    await page.locator('.picks').getByRole('button', { name: 'Wal', exact: true }).tap();
    await expect.poll(() => played(page)).toBe(2);
  });

  test('end by themselves after ten seconds, and the bar shows it', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openLetter(page, 'M');
    await button(page, 'Selbst aufnehmen').tap();
    await expect(recorder(page)).toContainText('Jetzt sprechen');
    const value = async () => Number(await recorder(page).getByRole('progressbar').getAttribute('aria-valuenow'));
    await expect.poll(value).toBeGreaterThanOrEqual(2);
    await expect(recorder(page)).toHaveCount(0, { timeout: 12_000 });
    await expect(button(page, 'Neu aufnehmen')).toBeVisible();
    expect(await microphones(page)).toEqual(['ended']);
  });

  test('that are too short are refused kindly and can be made again', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openLetter(page, 'M');
    await button(page, 'Selbst aufnehmen').tap();
    await page.evaluate(() => new Promise<void>((resolve) => {
      const look = () => {
        const stop = [...document.querySelectorAll('dialog button')].find((b) => b.textContent === 'Stopp') as HTMLButtonElement | undefined;
        if (stop?.checkVisibility() && document.querySelector('dialog')!.textContent!.includes('Jetzt sprechen')) {
          stop.click();
          resolve();
        } else requestAnimationFrame(look);
      };
      look();
    }));
    await expect(recorder(page).getByRole('alert')).toContainText('zu kurz');
    expect(await microphones(page)).toEqual(['ended']);
    expect(await recordings(page)).toEqual([]);
    await button(page, 'Noch einmal').tap();
    await record(page);
    await expect(button(page, 'Neu aufnehmen')).toBeVisible();
  });

  test('can be given up', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openLetter(page, 'M');
    await button(page, 'Selbst aufnehmen').tap();
    await expect(recorder(page)).toContainText('Jetzt sprechen');
    await button(page, 'Abbrechen').tap();
    await expect(recorder(page)).toHaveCount(0);
    expect(await microphones(page)).toEqual(['ended']);
    expect(await media(page)).toEqual([]);
    await expect(button(page, 'Selbst aufnehmen')).toBeFocused();
  });

  test('end when the app goes to the background', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openLetter(page, 'M');
    await button(page, 'Selbst aufnehmen').tap();
    await expect(recorder(page)).toContainText('Jetzt sprechen');
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(await microphones(page)).toEqual(['ended']);
    await expect(recorder(page).getByRole('alert')).toContainText('unterbrochen');
    expect(await media(page)).toEqual([]);
  });

  test('end when the page is left', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openLetter(page, 'M');
    await button(page, 'Selbst aufnehmen').tap();
    await expect(recorder(page)).toContainText('Jetzt sprechen');
    // Out of reach behind the dialog for a finger.
    const states = await page.evaluate(() => {
      [...document.querySelectorAll('button')].find((b) => b.textContent === 'Fertig')!.click();
      return (window as unknown as { seen: Seen }).seen.tracks.map((t) => t.readyState);
    });
    expect(states).toEqual(['ended']);
    await expect(button(page, 'Willi')).toBeVisible();
    expect(await media(page)).toEqual([]);
  });

  test('that cannot be played say so, until one plays', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openLetter(page, 'M');
    await button(page, 'Selbst aufnehmen').tap();
    await record(page);
    await page.evaluate(() => {
      const { play } = HTMLMediaElement.prototype;
      HTMLMediaElement.prototype.play = function () {
        HTMLMediaElement.prototype.play = play;
        return Promise.reject(new DOMException('no', 'NotSupportedError'));
      };
    });
    await button(page, 'Anhören').tap();
    await expect(sound(page).getByRole('alert')).toContainText('lässt sich nicht abspielen');
    await button(page, 'Anhören').tap();
    await expect.poll(() => played(page)).toBe(1);
    await expect(page.getByText('lässt sich nicht abspielen')).toHaveCount(0);
  });

  test('of a word are known to the form without opening the page again', async ({ page }) => {
    await start(page, [child('Willi')]);
    await store(page, [{ store: 'ownPictures', value: { id: 'own:willi', letter: 'W', word: 'Willi', image: { mediaId: 'm1' } } }]);
    const reminder = page.getByText(/auch neu auf/);
    async function changeWord(): Promise<void> {
      await button(page, 'Wort oder Foto ändern').tap();
      await page.getByLabel('Wort', { exact: true }).fill('Wanda');
    }
    await openPicture(page, 'W', 'Willi');
    await button(page, 'Wort aufnehmen').tap();
    await record(page);
    await expect(button(page, 'Neu aufnehmen')).toBeVisible();
    await changeWord();
    await expect(reminder).toBeVisible();

    await button(page, 'Zurück').tap();
    await button(page, 'Aufnahme löschen').tap();
    await dialog(page).getByRole('button', { name: 'Löschen' }).tap();
    await expect(button(page, 'Wort aufnehmen')).toBeVisible();
    await changeWord();
    await expect(reminder).toHaveCount(0);
  });

  test('that cannot be saved are kept for another try', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openLetter(page, 'M');
    await button(page, 'Selbst aufnehmen').tap();
    await failWrites(page);
    await record(page);
    await expect(recorder(page).getByRole('alert')).toContainText('nicht geklappt');
    await button(page, 'Noch einmal speichern').tap();
    await expect(recorder(page)).toHaveCount(0);
    await expect(button(page, 'Neu aufnehmen')).toBeVisible();
    expect(await microphones(page)).toEqual(['ended']);
  });

  test('that land after the time limit are noticed, even when parents gave up', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openLetter(page, 'M');
    await button(page, 'Selbst aufnehmen').tap();
    await expect(recorder(page)).toContainText('Jetzt sprechen');
    const release = await blockStorage(page);
    await record(page);
    await expect(recorder(page).getByRole('alert')).toContainText('nicht geklappt', { timeout: 8_000 });
    await button(page, 'Abbrechen').tap();
    await release();
    await expect(button(page, 'Neu aufnehmen')).toBeVisible();
    expect(await media(page)).toHaveLength(1);
  });

  test('silence the speaker first', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openPicture(page, 'W', 'Wal');
    await page.evaluate(() => { (window as unknown as { speechLog: string[] }).speechLog.length = 0; });
    await button(page, 'Anhören').tap();
    await button(page, 'Wort aufnehmen').tap();
    await expect(recorder(page)).toContainText('Jetzt sprechen');
    const log = await speechLog(page);
    expect(log.lastIndexOf('cancel')).toBeGreaterThan(log.indexOf('say Wal'));
  });
});

test.describe('without a microphone', () => {
  const refuse = (page: Page, name: string) => page.evaluate((errorName) => {
    // Playwright's WebKit has none on Linux, unlike Safari; without one the app does not even ask for the microphone.
    window.MediaRecorder ??= class {} as unknown as typeof MediaRecorder;
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', errorName));
  }, name);

  for (const [name, hint] of [['NotAllowedError', 'nicht erlaubt'], ['NotFoundError', 'kein Mikrofon'], ['NotReadableError', 'nicht geklappt']]) {
    test(`${name} is explained, and nothing hangs`, async ({ page }) => {
      await start(page, [child('Willi')]);
      await openLetter(page, 'M');
      await refuse(page, name);
      await button(page, 'Selbst aufnehmen').tap();
      await expect(recorder(page).getByRole('alert')).toContainText(hint);
      if (name === 'NotAllowedError') await expect(recorder(page)).toContainText('Einstellungen');
      await button(page, 'Schließen').tap();
      await expect(recorder(page)).toHaveCount(0);
      await expect(button(page, 'Selbst aufnehmen')).toBeVisible();
    });
  }

  test('an insecure page is explained', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openLetter(page, 'M');
    await page.evaluate(() => { Object.defineProperty(window, 'isSecureContext', { value: false }); });
    await button(page, 'Selbst aufnehmen').tap();
    await expect(recorder(page)).toContainText('https');
  });
});

test.describe('the bundled sounds', () => {
  test('can be heard for every letter, whatever is chosen for the game', async ({ page }) => {
    await start(page, [child('Willi')]);
    await store(page, [{ store: 'settings', value: { letterAudio: 'name', standards: {}, hidden: [] }, key: 'settings' }]);
    for (const letter of ['S', 'M']) {
      await openLetter(page, letter);
      await button(page, 'Anhören').tap();
      await expect.poll(() => lastBundled(page)).toBe(letter);
    }
    expect(await spoken(page)).toEqual([]);
  });

  test('that cannot be loaded say so', async ({ page }) => {
    await page.route('**/sounds/**', (route) => route.abort());
    await start(page, [child('Willi')]);
    await openLetter(page, 'S');
    await button(page, 'Anhören').tap();
    await expect(sound(page).getByRole('alert')).toHaveText('Dieser Laut lässt sich gerade nicht abspielen.');
    expect(await spoken(page)).toEqual([]);
    await page.unroute('**/sounds/**');
    await button(page, 'Anhören').tap();
    expect(await lastBundled(page)).toBe('S');
  });
});

test.describe('section "Ton"', () => {
  test('switches between sound and name', async ({ page }) => {
    await start(page, [child('Willi', { active: ['S'] })]);
    await openSection(page, 'Ton');
    await expect(page.getByRole('radio', { name: 'Laut' })).toBeChecked();
    await play(page);
    await button(page, 'Buchstaben anhören').tap();
    expect(await lastBundled(page)).toBe('S');
    expect(await played(page)).toBe(1);
    await button(page, 'Zum Menü').tap();
    await openSettings(page);
    await openSection(page, 'Ton');
    await page.getByRole('radio', { name: 'Buchstabenname' }).check();
    await expect.poll(async () => (await read<{ letterAudio: string }>(page, 'settings'))[0]?.letterAudio).toBe('name');
    await play(page);
    await button(page, 'Buchstaben anhören').tap();
    await expect.poll(() => spoken(page)).toContain('say S');
    expect(await played(page)).toBe(1);
  });

  test('a choice that cannot be saved goes back', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openSection(page, 'Ton');
    await failWrites(page);
    await page.getByRole('radio', { name: 'Buchstabenname' }).tap();
    await expect(page.getByRole('alert').filter({ hasText: 'nicht geklappt' })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Laut' })).toBeChecked();
  });

  test('tells how to get a German voice, and notices when there is one', async ({ page }) => {
    await page.addInitScript(() => {
      const events = new EventTarget();
      const { speechSynthesis } = window;
      Object.assign(speechSynthesis, {
        addEventListener: events.addEventListener.bind(events),
        removeEventListener: events.removeEventListener.bind(events),
        dispatchEvent: events.dispatchEvent.bind(events),
      });
      // The real one takes no invented voice.
      Object.assign(window, { SpeechSynthesisUtterance: class { volume = 1; constructor(readonly text: string) {} } });
    });
    await start(page, [child('Willi')]);
    await openSection(page, 'Ton');
    await expect(page.getByText('Keine deutsche Stimme gefunden')).toBeVisible();
    await expect(page.getByText(/Bedienungshilfen/)).toBeVisible();
    await page.evaluate(() => {
      Object.assign(window.speechSynthesis, { getVoices: () => [{ name: 'Anna', lang: 'de-DE', default: true, localService: true }] });
      window.speechSynthesis.dispatchEvent(new Event('voiceschanged'));
    });
    await expect(page.getByText('Eine deutsche Stimme ist da')).toBeVisible();
    await expect(page.getByText(/Bedienungshilfen/)).toBeHidden();
    await button(page, 'Stimme ausprobieren').tap();
    await expect.poll(async () => (await spoken(page)).length).toBe(1);
    // The speaker gives up after 5 s. A voice manages 13 characters in a second, a very slow one half of that.
    expect((await spoken(page))[0].length).toBeLessThanOrEqual(25);
  });
});

test.describe('section "Über die App"', () => {
  test('says what the app does and shows the licences', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openSection(page, 'Über die App');
    await expect(page.getByText(/bleiben auf diesem Gerät/)).toBeVisible();
    // As in package.json, so that it is right in every version.
    const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
    await expect(page.getByText(`Version ${version.replace(/\.0$/, '')}`, { exact: true })).toBeVisible();
    await button(page, 'Lizenz der Bilder').tap();
    await expect(page.getByRole('heading', { name: 'Lizenz der Bilder' })).toBeVisible();
    await expect(page.getByText(/Apache License/).first()).toBeVisible();
    await page.locator('.settings__content').getByRole('button', { name: 'Über die App' }).tap();
    await button(page, 'Lizenz der Schrift').tap();
    await expect(page.getByText(/SIL OPEN FONT LICENSE/)).toBeVisible();
    await page.locator('.settings__content').getByRole('button', { name: 'Über die App' }).tap();
    await expect(page.getByText(/Stimme „Thorsten“ von Thorsten Müller \(CC0\)/)).toBeVisible();
    await button(page, 'Herkunft der Laute').tap();
    await expect(page.getByText(/thorstenMueller\/Thorsten-Voice/)).toBeVisible();
  });

  test('a licence that cannot be loaded says so', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openSection(page, 'Über die App');
    await page.route('**/licenses/*', (route) => route.abort());
    await button(page, 'Lizenz der Bilder').tap();
    await expect(page.getByRole('alert')).toContainText('nicht laden');
    await page.unroute('**/licenses/*');
    await button(page, 'Noch einmal versuchen').tap();
    await expect(page.getByText(/Apache License/).first()).toBeVisible();
  });
});

for (const [name, viewport] of Object.entries(sizes)) {
  test.describe(name, () => {
    test.use({ viewport });

    const check = async (page: Page) => {
      await expectReadable(page);
      await expectTapSize(targets(page), 48);
    };

    test('everything about a recording can be read and tapped', async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', NO_MICROPHONE);
      await start(page, [child('Willi')]);
      await openLetter(page, 'M');
      await button(page, 'Selbst aufnehmen').tap();
      await expect(recorder(page)).toContainText('Jetzt sprechen');
      await expectReadable(page);
      await expectTapSize(recorder(page).getByRole('button'), 48);
      for (const choice of ['Stopp', 'Abbrechen']) await expect(button(page, choice)).toBeInViewport({ ratio: 1 });
      await expectTapSize(button(page, 'Stopp'), 64);
      await button(page, 'Stopp').tap();
      await expect(recorder(page)).toHaveCount(0);
      await expect(button(page, 'Neu aufnehmen')).toBeVisible();
      await check(page);
      await page.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
      await button(page, 'Neu aufnehmen').tap();
      await expect(recorder(page).getByRole('alert')).toBeVisible();
      await expectReadable(page);
      for (const choice of ['Noch einmal', 'Schließen']) await expect(button(page, choice)).toBeInViewport({ ratio: 1 });
      await button(page, 'Schließen').tap();
    });

    test('the sections can be read and tapped', async ({ page }) => {
      await start(page, [child('Willi')]);
      await openSection(page, 'Ton');
      await check(page);
      await openSection(page, 'Über die App');
      await check(page);
      await button(page, 'Lizenz der Schrift').tap();
      await expect(page.getByText(/SIL OPEN FONT LICENSE/)).toBeVisible();
      await check(page);
    });
  });
}
