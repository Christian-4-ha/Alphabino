import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openSettings, sizes } from '../e2e/helpers';
import { button, openSection } from '../e2e/settings-helpers';
import { openWriting, strokesOf, write } from '../e2e/writing-helpers';
import type { Profile } from '../src/storage/profiles';
import { dumpDatabase } from './database';
import type { DatabaseDump } from './database';

/**
 * Fills the running app like a family would, plays in it, and writes what it
 * has stored into the folder of its version. See README.md.
 */
const { version: current } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
const version = process.env.STATE ?? current.replace(/\.\d+$/, '');
const folder = new URL(`./${version}/`, import.meta.url);
/** They had neither pictures for certain children nor a choice before the game. */
const isBefore12 = ['1.0', '1.1'].includes(version);
/** They could not write. */
const isBefore20 = isBefore12 || version === '1.2';

const DAYS = ['2026-12-29T15:00:00+01:00', '2026-12-30T15:00:00+01:00'];
/** 15 UTF-16 units that look like one character. */
const COUPLE = '👩🏽‍❤️‍💋‍👨🏽';
const BEN = `Ben-Maximilian ${COUPLE}`;

test.use({ hasTouch: true, viewport: sizes['iPad quer'], locale: 'de-DE', timezoneId: 'Europe/Berlin' });

const base64 = (name: string) => readFileSync(new URL(`./sounds/${name}`, import.meta.url)).toString('base64');

/** Everything parents can do, with the functions of the running version. */
const fill = (page: Page, given: { names: string[]; cake: string; caseMode: string; letterSound: string; wordSound: string }) =>
  page.evaluate(async ({ names, cake, caseMode, letterSound, wordSound }) => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const profiles: typeof import('../src/storage/profiles') = await load('/src/storage/profiles.ts');
    const pictures: typeof import('../src/storage/pictures') = await load('/src/storage/pictures.ts');
    const media: typeof import('../src/storage/media') = await load('/src/storage/media.ts');
    const settings: typeof import('../src/storage/settings') = await load('/src/storage/settings.ts');
    const { newId, newOwnPictureId }: typeof import('../src/storage/ids') = await load('/src/storage/ids.ts');
    const { resizeImage }: typeof import('../src/storage/resize') = await load('/src/storage/resize.ts');
    const { startRecording }: typeof import('../src/audio/recorder') = await load('/src/audio/recorder.ts');
    const content = (await load('/src/content/index.ts') as typeof import('../src/content')).getContent('de');

    /** A drawn face before a colour, as small as it can be recognised. */
    async function photo(background: string) {
      const canvas = Object.assign(document.createElement('canvas'), { width: 200, height: 160 });
      const context = canvas.getContext('2d')!;
      const disc = (x: number, y: number, radius: number, colour: string) => {
        context.beginPath();
        context.fillStyle = colour;
        context.arc(x, y, radius, 0, 7);
        context.fill();
      };
      context.fillStyle = background;
      context.fillRect(0, 0, 200, 160);
      disc(100, 80, 55, '#f2c9a1');
      disc(80, 70, 6, '#333');
      disc(120, 70, 6, '#333');
      const file = await new Promise<Blob>((resolve) => { canvas.toBlob((blob) => resolve(blob!), 'image/png'); });
      return media.newMedia(await resizeImage(file, 80));
    }

    const [willi, test, mia, ben] = [newId(), newId(), newId(), newId()];
    const child = (id: string, name: string, over: Partial<Profile>): Profile =>
      ({ id, name, avatar: 'fuchs', caseMode: 'both', active: content.letters, standardOverrides: {}, ...over });
    const face = await photo('#c0392b');
    await profiles.saveProfile(child(willi, names[0], { avatar: { mediaId: face.id }, caseMode: caseMode as 'both' }), face);
    await profiles.saveProfile(child(test, 'Test', {}));
    await profiles.saveProfile(child(mia, names[1], { avatar: 'hase', caseMode: 'upper', active: ['M', 'W'] }));
    await profiles.saveProfile(child(ben, names[2], { avatar: 'igel', caseMode: 'lower', active: ['A', 'M', 'S', 'O', 'L'] }));

    async function picture(letter: string, word: string, background: string, options: { audience?: 'all' | string[]; asStandard?: boolean } = {}) {
      const id = newOwnPictureId();
      const image = await photo(background);
      await pictures.saveOwnPicture({ id, letter: letter as 'A', word, image: { mediaId: image.id } }, { photo: image, ...options });
      return id;
    }
    const williPicture = await picture('W', 'Willi', '#2e6da4', { audience: 'all', asStandard: true });
    const mamaPicture = await picture('M', 'Mama', '#1e8449', { audience: [mia] });
    await picture('O', cake, '#f1c40f', { audience: [willi, mia] });
    const hiddenPicture = await picture('W', 'Windrad', '#7d3c98', { audience: 'all' });
    await picture('L', 'Lisa', '#e67e22', { audience: [test] });
    // Without an answer to the question for whom it is.
    await picture('A', 'Anna', '#17a589');

    await pictures.setStandard('S', 'de:salat');
    await profiles.changeProfile(mia, (p) => ({ ...p, standardOverrides: { ...p.standardOverrides, M: mamaPicture } }));
    await profiles.changeProfile(ben, (p) => ({ ...p, standardOverrides: { ...p.standardOverrides, S: 'de:seehund' } }));
    await pictures.setHidden('de:affe', true, content);
    await pictures.setHidden(hiddenPicture, true, content);
    await settings.changeSettings((s) => ({ ...s, letterAudio: 'name' }));
    await profiles.deleteProfile(test);

    // As Safari makes them, and as Chromium does.
    const bytesOf = (text: string) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0)).buffer;
    async function recorded(ms: number) {
      const running = await startRecording();
      await new Promise((resolve) => { setTimeout(resolve, ms); });
      return media.newMedia(await running.stop());
    }
    await media.saveRecording('letter:M', media.newMedia({ bytes: bytesOf(letterSound), mime: 'audio/mp4;codecs=mp4a.40.2' }));
    await media.saveRecording('letter:S', await recorded(500));
    await media.saveRecording(`picture:${williPicture}`, media.newMedia({ bytes: bytesOf(wordSound), mime: 'audio/mp4' }));
    await media.saveRecording(`picture:${mamaPicture}`, await recorded(600));
    await media.saveRecording('picture:de:maus', await recorded(700));
    return { mia };
  }, given);

/** Plays one game: "+" is a task solved on the first try, "-" one with a mistake before. */
async function play(page: Page, name: string, tasks: string, card?: string): Promise<void> {
  await page.goto('./');
  await button(page, name).tap();
  await button(page, 'Buchstaben lernen').tap();
  if (card) await page.locator('.start-card').filter({ hasText: card }).tap();
  const picks = page.locator('.picks').getByRole('button');
  const next = button(page, 'Nächster Buchstabe');
  for (const task of tasks) {
    await expect(page.locator('.letters[data-changing]')).toHaveCount(0);
    await expect(next).toBeHidden();
    const letter = (await page.locator('.letter-card').getAttribute('aria-label'))!.replace('Buchstabe ', '')[0].toUpperCase();
    const words = await picks.evaluateAll((all) => all.map((node) => node.getAttribute('aria-label')!));
    const isRight = (word: string) => word.startsWith(letter);
    expect(words.filter(isRight)).toHaveLength(1);
    if (task === '-') {
      await button(page, words.find((word) => !isRight(word))!).tap();
      await expect(page.locator('.letters[data-changing]')).toHaveCount(0);
    }
    await button(page, words.find(isRight)!).tap();
    await expect(next).toBeVisible();
    await expect(page.locator('.letters[data-changing]')).toHaveCount(0);
    await next.tap();
  }
  await button(page, 'Zum Menü').tap();
}

/** The same for writing. "-" is a task in which something else was written first; along the dashes it is solved then. */
async function playWriting(page: Page, name: string, tasks: string, variant: 'Frei' | 'Nachfahren', card: string): Promise<void> {
  await page.goto('./');
  await button(page, name).tap();
  await openWriting(page, variant, card);
  const next = button(page, 'Nächster Buchstabe');
  const settled = () => expect(page.locator('.writing[data-changing]')).toHaveCount(0);
  for (const task of tasks) {
    await expect(next).toBeHidden();
    await settled();
    const letter = (await page.locator('.shown-picture').getAttribute('aria-label'))![0].toUpperCase();
    const way = (await page.locator('.case-sign').getAttribute('aria-label'))!;
    const forms = ({ 'Groß schreiben': [letter], 'Klein schreiben': [letter.toLowerCase()], 'Groß und klein schreiben': [letter, letter.toLowerCase()] })[way]!;
    if (task === '-') {
      await write(page, strokesOf(letter === 'X' ? 'O' : 'X'));
      await button(page, 'Fertig').tap();
      // Not "visible": to a browser a level line has no height.
      await expect(page.locator('.field .dashes')).not.toHaveCount(0);
      await settled();
    }
    await write(page, strokesOf(...forms));
    await expect(next).toBeVisible();
    await settled();
    await next.tap();
  }
  await expect(next).toBeHidden();
  await settled();
  await button(page, 'Zum Menü').tap();
}

/** What version 1.1 has left of `name` stays beside the new progress after an update. */
async function takeOverOldProgress(page: Page, name: string, id: string): Promise<void> {
  const dump: DatabaseDump = JSON.parse(readFileSync(new URL('./1.1/database.json', import.meta.url), 'utf8'));
  const recordsOf = (store: string) => dump.stores.find((s) => s.name === store)!.records;
  const before = recordsOf('profiles').map((r) => r.value as Profile).find((p) => p.name === name)!;
  const { value } = recordsOf('progress').find((r) => (r.key as string[])[0] === before.id)!;
  await page.evaluate(async ([progress, child]) => {
    const { openDatabase }: typeof import('../src/storage/db') = await import(/* @vite-ignore */ `${'/src/storage/db.ts'}`);
    await (await openDatabase()).put('progress', progress as never, [child as string, 'letters']);
  }, [value, id] as const);
}

test('freezes what this version stores', async ({ page }) => {
  expect(version, 'STATE=1.0 FROM=../alphabino-1.0 npm run freeze').toMatch(/^\d+\.\d+$/);
  expect(existsSync(folder), 'A frozen state never changes').toBe(false);

  // The same tasks every time.
  await page.addInitScript(() => {
    let seed = 1;
    Math.random = () => {
      seed = (seed * 16_807) % 2_147_483_647;
      return seed / 2_147_483_647;
    };
  });
  await page.clock.setFixedTime(DAYS[0]);
  await page.goto('./');
  await expect(page.getByLabel('Name des Kindes')).toBeVisible();
  const { mia } = await fill(page, {
    names: ['Willi', 'Mia', BEN],
    cake: `Omas Obstkuchen ${COUPLE} 🍎`,
    caseMode: version === '1.0' ? 'mixed' : 'both',
    letterSound: base64('letter.m4a'),
    wordSound: base64('word.m4a'),
  });

  if (isBefore12) {
    await play(page, 'Willi', '++-+++-++++');
    await play(page, 'Mia', '+-++++');
    await page.clock.setFixedTime(DAYS[1]);
    await play(page, 'Mia', '++++');
  } else {
    await takeOverOldProgress(page, 'Mia', mia);
    await play(page, 'Mia', '+-++++', 'Groß');
    await play(page, 'Willi', '++-+', 'Groß');
    await play(page, 'Willi', '+++', 'Klein');
    if (!isBefore20) {
      await playWriting(page, 'Mia', '+++++', 'Frei', 'Groß');
      await playWriting(page, 'Willi', '+-+', 'Nachfahren', 'Klein');
      await playWriting(page, 'Willi', '++-', 'Frei', 'Groß');
    }
    await page.clock.setFixedTime(DAYS[1]);
    await play(page, 'Mia', '++++', 'Groß');
    await play(page, 'Willi', '-+', 'Beides');
    if (!isBefore20) {
      await playWriting(page, 'Mia', '+++++', 'Frei', 'Groß');
      await playWriting(page, 'Mia', '-++', 'Nachfahren', 'Groß');
      await playWriting(page, 'Willi', '++', 'Nachfahren', 'Beides');
      await playWriting(page, 'Willi', '+-++', 'Frei', 'Gemischt');
    }
    await play(page, 'Willi', '+++++', 'Gemischt');
  }

  await page.goto('./');
  await openSettings(page);
  await openSection(page, 'Sicherung');
  await button(page, 'Sicherung erstellen').tap();
  await expect(button(page, 'Datei sichern')).toBeVisible();
  await page.waitForTimeout(400);
  const saving = page.waitForEvent('download');
  await button(page, 'Datei sichern').tap();
  const backup = await readFile(await (await saving).path());
  const database = Buffer.from(`${JSON.stringify(await page.evaluate(dumpDatabase), null, 1)}\n`);

  mkdirSync(folder);
  const files = { 'backup.json': backup, 'database.json': database };
  for (const [name, content] of Object.entries(files)) writeFileSync(new URL(name, folder), content);
  // As `sha256sum --check` reads it.
  writeFileSync(new URL('SHA256SUMS', folder), Object.entries(files)
    .map(([name, content]) => `${createHash('sha256').update(content).digest('hex')}  ${name}\n`).join(''));
});
