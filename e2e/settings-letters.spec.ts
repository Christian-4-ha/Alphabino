import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { child, enterResult, expectFits, expectTapSize, factors, sizes, store } from './helpers';
import {
  blockStorage, button, dialog, drawPhoto, expectReadable, failWrites, openLetter, openPicture, openSection, profiles, read, row,
  start, storedImages, targets,
} from './settings-helpers';

test.use({ hasTouch: true, viewport: sizes['iPad quer'] });

interface OwnPicture { id: string; word: string; letter: string }
interface Settings { standards: Record<string, string>; hidden: string[] }
const ownPictures = (page: Page) => read<OwnPicture>(page, 'ownPictures');
const settings = async (page: Page) => (await read<Settings>(page, 'settings'))[0];

const word = (page: Page) => page.getByLabel('Wort', { exact: true });
const photoInput = (page: Page) => page.getByLabel(/^(Foto auswählen|Anderes Foto)$/);
const preview = (page: Page) => page.getByRole('img', { name: 'Vorschau' });
const warning = (page: Page) => page.getByRole('status').filter({ hasText: 'beginnt nicht mit' });

async function choosePhoto(page: Page, width = 400, height = 300): Promise<void> {
  await photoInput(page).setInputFiles(await drawPhoto(page, width, height));
  await expect(preview(page)).toBeVisible();
}

async function openForm(page: Page, letter = 'W'): Promise<void> {
  await openLetter(page, letter);
  await button(page, 'Eigenes Bild hinzufügen').tap();
  await expect(page.getByRole('heading', { name: `Eigenes Bild für ${letter}` })).toBeVisible();
}

async function addWilli(page: Page, asStandard = true): Promise<void> {
  await openForm(page);
  await choosePhoto(page);
  await word(page).fill('Willi');
  await page.getByRole('checkbox', { name: 'Als Standardbild' }).setChecked(asStandard);
  await button(page, 'Speichern').tap();
  await expect(row(page, 'Willi')).toBeVisible();
}

/** Leaves the settings and opens the mode. */
async function play(page: Page, name = 'Willi'): Promise<void> {
  await button(page, 'Fertig').tap();
  await button(page, name).tap();
  await button(page, 'Buchstaben lernen').tap();
}
const pick = (page: Page, name: string): Locator => page.locator('.picks').getByRole('button', { name, exact: true });

test.describe('overview', () => {
  test('shows every letter with its standard picture and what is recorded', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openSection(page, 'Buchstaben');
    const tiles = page.getByRole('list', { name: 'Buchstaben' }).getByRole('button');
    await expect(tiles).toHaveCount(26);
    await expect(page.getByText('Alle Laute sind schon dabei')).toBeVisible();
    await expect(tiles.nth(22)).toHaveAccessibleName('W: Wal, mitgelieferter Laut');
    await expect(tiles.nth(22).locator('img')).toHaveAttribute('src', 'pictures/wal.svg');
  });

  test('comes back to the letter one has looked at', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openLetter(page, 'Z');
    await button(page, 'Alle Buchstaben').tap();
    await expect(page.getByRole('button', { name: /^Z: / })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: /^Z: / })).toBeFocused();
  });
});

test.describe('own pictures', () => {
  test('appear in the game, as the standard straight away', async ({ page }) => {
    await start(page, [child('Willi', { active: ['W'] })]);
    await openForm(page);
    await expect(page.getByRole('checkbox', { name: 'Als Standardbild' })).toBeChecked();
    await choosePhoto(page);
    await word(page).fill('  Willi ');
    await expect(warning(page)).toHaveCount(0);
    await button(page, 'Speichern').tap();
    await expect(row(page, 'Willi')).toContainText('Standardbild');
    await expect(page.getByRole('listitem').filter({ hasText: 'Standardbild' })).toHaveCount(1);
    expect(await ownPictures(page)).toMatchObject([{ letter: 'W', word: 'Willi' }]);
    await button(page, 'Alle Buchstaben').tap();
    await expect(page.getByRole('button', { name: 'W: Willi, mitgelieferter Laut' }).locator('img')).toHaveAttribute('src', /^blob:/);
    await play(page);
    await expect(pick(page, 'Willi').locator('img')).toHaveAttribute('src', /^blob:/);
  });

  test('do not become the standard when parents do not want that', async ({ page }) => {
    await start(page, [child('Willi', { active: ['W'] })]);
    await addWilli(page, false);
    await expect(row(page, 'Wal')).toContainText('Standardbild');
    await play(page);
    await expect(pick(page, 'Wal')).toBeVisible();
  });

  test('with a word that does not fit give a warning, but can be saved', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openForm(page);
    await choosePhoto(page);
    await word(page).fill('Opa Willi');
    await expect(warning(page)).toContainText('„Opa Willi“ beginnt nicht mit W');
    await word(page).fill('  willi');
    await expect(warning(page)).toHaveCount(0);
    await word(page).fill('Opa Willi');
    await button(page, 'Speichern').tap();
    await expect(row(page, 'Opa Willi')).toBeVisible();
    await openForm(page, 'A');
    await word(page).fill('Äpfel');
    await expect(warning(page)).toContainText('beginnt nicht mit A');
  });

  test('need a photo and a word', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openForm(page);
    await word(page).fill('Willi');
    await button(page, 'Speichern').tap();
    await expect(page.getByRole('alert').filter({ hasText: 'Foto' })).toBeVisible();
    await choosePhoto(page);
    await word(page).fill('   ');
    await button(page, 'Speichern').tap();
    await expect(page.getByRole('alert').filter({ hasText: 'Bitte ein Wort' })).toBeVisible();
    await expect(word(page)).toBeFocused();
    expect(await ownPictures(page)).toEqual([]);
  });

  test('are made small, and large photos do no harm', async ({ page }) => {
    test.slow();
    await start(page, [child('Willi')]);
    for (const [index, [width, height, w, h]] of [[6000, 4000, 1024, 683], [8064, 6048, 1024, 768], [300, 200, 300, 200]].entries()) {
      await openForm(page);
      await photoInput(page).setInputFiles(await drawPhoto(page, width, height));
      await expect(preview(page)).toBeVisible({ timeout: 20_000 });
      await word(page).fill(`Willi ${index}`);
      await button(page, 'Speichern').tap();
      await expect(row(page, `Willi ${index}`)).toBeVisible();
      expect(await storedImages(page)).toContainEqual(expect.objectContaining({ width: w, height: h, mime: 'image/jpeg' }));
    }
  });

  test('stand upright and are white where they were transparent', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openForm(page);
    await photoInput(page).setInputFiles(await drawPhoto(page, 400, 200, { turned: true }));
    await expect(preview(page)).toBeVisible();
    await word(page).fill('Willi');
    await button(page, 'Speichern').tap();
    await expect(row(page, 'Willi')).toBeVisible();
    const [turned] = await storedImages(page);
    expect([turned.width, turned.height]).toEqual([200, 400]);
    // What was left is on top now: red.
    expect(turned.top[0]).toBeGreaterThan(150);
    expect(turned.top[2]).toBeLessThan(100);

    await row(page, 'Willi').tap();
    await button(page, 'Wort oder Foto ändern').tap();
    await photoInput(page).setInputFiles(await drawPhoto(page, 100, 100, { type: 'image/png' }));
    await expect(page.getByText('Foto wird vorbereitet')).toHaveCount(0);
    await button(page, 'Speichern').tap();
    await expect(page.getByRole('heading', { name: 'Willi', exact: true })).toBeVisible();
    const images = await storedImages(page);
    expect(images).toHaveLength(1);
    expect(Math.min(...images[0].corner)).toBeGreaterThan(250);
  });

  test('from a file that is no picture get a friendly message', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openForm(page);
    await photoInput(page).setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('kein Bild') });
    await expect(page.getByRole('alert').filter({ hasText: 'lässt sich nicht öffnen' })).toBeVisible();
    await expect(preview(page)).toHaveCount(0);
    await choosePhoto(page);
    await expect(page.getByText('lässt sich nicht öffnen')).toHaveCount(0);
    // The photo from before stays when the next one is unreadable.
    await photoInput(page).setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('kein Bild') });
    await expect(page.getByRole('alert').filter({ hasText: 'lässt sich nicht öffnen' })).toBeVisible();
    await expect(preview(page)).toBeVisible();
  });

  test('are saved once, however often one taps, and nothing is stored when the form is left', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openForm(page);
    await choosePhoto(page);
    await button(page, 'Zurück').tap();
    await expect(page.getByRole('heading', { name: 'Buchstabe W' })).toBeVisible();
    expect(await read(page, 'media')).toEqual([]);

    await openForm(page);
    await choosePhoto(page);
    await word(page).fill('Willi');
    await button(page, 'Speichern').evaluate((node) => { for (let i = 0; i < 3; i++) (node as HTMLElement).click(); });
    await expect(row(page, 'Willi')).toBeVisible();
    expect(await ownPictures(page)).toHaveLength(1);
    expect(await read(page, 'media')).toHaveLength(1);
  });

  test('are saved once, even if the first time seemed to fail', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openForm(page);
    await choosePhoto(page);
    await word(page).fill('Willi');
    const release = await blockStorage(page);
    await button(page, 'Speichern').tap();
    await expect(page.getByRole('alert').filter({ hasText: 'nicht geklappt' })).toBeVisible({ timeout: 8_000 });
    await button(page, 'Speichern').tap();
    await release();
    await expect(row(page, 'Willi')).toBeVisible();
    expect(await ownPictures(page)).toHaveLength(1);
    expect(await read(page, 'media')).toHaveLength(1);
  });

  test('that cannot be saved say so and can be saved again', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openForm(page);
    await choosePhoto(page);
    await word(page).fill('Willi');
    await failWrites(page);
    await button(page, 'Speichern').tap();
    await expect(page.getByRole('alert').filter({ hasText: 'nicht geklappt' })).toBeVisible();
    await button(page, 'Speichern').tap();
    await expect(row(page, 'Willi')).toBeVisible();
  });

  test('get another word', async ({ page }) => {
    await start(page, [child('Willi')]);
    await addWilli(page);
    await row(page, 'Willi').tap();
    await button(page, 'Wort oder Foto ändern').tap();
    await expect(word(page)).toHaveValue('Willi');
    await expect(preview(page)).toBeVisible();
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await word(page).fill('Opa Willi');
    await expect(warning(page)).toBeVisible();
    await button(page, 'Speichern').tap();
    await expect(page.getByRole('heading', { name: 'Opa Willi' })).toBeVisible();
    await expect(page.getByText('Standardbild', { exact: true })).toBeVisible();
    expect(await ownPictures(page)).toMatchObject([{ word: 'Opa Willi' }]);
    expect(await read(page, 'media')).toHaveLength(1);
  });

  test('remind of the recording when the word changes', async ({ page }) => {
    await start(page, [child('Willi')]);
    await addWilli(page);
    const { id } = (await ownPictures(page))[0];
    await store(page, [{ store: 'recordings', key: `picture:${id}`, value: 'r1' }]);
    await openPicture(page, 'W', 'Willi');
    await button(page, 'Wort oder Foto ändern').tap();
    await expect(page.getByText(/auch neu auf/)).toHaveCount(0);
    await word(page).fill('Wanda');
    await expect(page.getByText(/auch neu auf/)).toBeVisible();
  });

  test('are deleted after a confirmation, and the next picture takes over', async ({ page }) => {
    await start(page, [child('Willi', { active: ['W'] })]);
    await addWilli(page);
    const { id } = (await ownPictures(page))[0];
    await store(page, [{ store: 'profiles', value: child('Frieda', { standardOverrides: { W: id } }) }]);
    await row(page, 'Willi').tap();
    await button(page, 'Bild löschen').tap();
    await expect(dialog(page)).toHaveAccessibleName('„Willi“ löschen?');
    await button(page, 'Abbrechen').tap();
    expect(await ownPictures(page)).toHaveLength(1);
    await button(page, 'Bild löschen').tap();
    await button(page, 'Löschen').tap();
    await expect(page.getByRole('heading', { name: 'Buchstabe W' })).toBeVisible();
    await expect(row(page, 'Willi')).toHaveCount(0);
    await expect(row(page, 'Wal')).toContainText('Standardbild');
    expect(await read(page, 'media')).toEqual([]);
    expect((await settings(page)).standards).toEqual({});
    expect((await read<{ standardOverrides: object }>(page, 'profiles')).map((p) => p.standardOverrides)).toEqual([{}, {}]);
  });

  test('look in the preview as in the game', async ({ page }) => {
    for (const viewport of Object.values(sizes)) {
      await page.setViewportSize(viewport);
      await page.goto('./');
      await page.evaluate(() => new Promise((resolve) => { indexedDB.deleteDatabase('alphabino').onsuccess = resolve; }));
      await start(page, [child('Willi', { active: ['W'] })]);
      await openForm(page);
      await choosePhoto(page, 600, 300);
      const shape = async (image: Locator) => {
        const box = (await image.boundingBox())!;
        return box.width / box.height;
      };
      const [seen, position] = [await shape(preview(page)), await preview(page).evaluate((n) => getComputedStyle(n).objectPosition)];
      await word(page).fill('Willi');
      await button(page, 'Speichern').tap();
      await play(page);
      await expect(page.locator('.board')).toBeVisible();
      await page.waitForTimeout(600);
      const inGame = pick(page, 'Willi').locator('img');
      expect(Math.abs(seen / await shape(inGame) - 1)).toBeLessThan(0.05);
      await expect(inGame).toHaveCSS('object-position', position);
      await expect(inGame).toHaveCSS('object-fit', 'cover');
    }
  });
});

test.describe('one picture', () => {
  test('becomes the standard', async ({ page }) => {
    await start(page, [child('Willi', { active: ['W'] })]);
    await openPicture(page, 'W', 'Wolke');
    await expect(button(page, 'Bild löschen')).toHaveCount(0);
    await expect(button(page, 'Wort oder Foto ändern')).toHaveCount(0);
    await button(page, 'Als Standardbild nehmen').tap();
    await expect(page.getByText('Standardbild', { exact: true })).toBeVisible();
    await expect(button(page, 'Als Standardbild nehmen')).toHaveCount(0);
    await button(page, 'Buchstabe W').tap();
    await expect(row(page, 'Wolke')).toContainText('Standardbild');
    await expect(page.getByRole('listitem').filter({ hasText: 'Standardbild' })).toHaveCount(1);
    await play(page);
    await expect(pick(page, 'Wolke')).toBeVisible();
  });

  test('is hidden and shown again', async ({ page }) => {
    await start(page, [child('Willi', { active: ['W'] })]);
    await openPicture(page, 'W', 'Wal');
    await button(page, 'Ausblenden').tap();
    await expect(page.getByText('Ausgeblendet', { exact: true })).toBeVisible();
    await expect(button(page, 'Als Standardbild nehmen')).toHaveCount(0);
    await button(page, 'Buchstabe W').tap();
    await expect(row(page, 'Wal')).toContainText('Ausgeblendet');
    await expect(row(page, 'Wolf')).toContainText('Standardbild');
    await row(page, 'Wal').tap();
    await button(page, 'Wieder zeigen').tap();
    await expect(button(page, 'Ausblenden')).toBeVisible();
    expect((await settings(page)).hidden).toEqual([]);
  });

  test('stays when it is the last visible one', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openPicture(page, 'Q', 'Qualle');
    await button(page, 'Ausblenden').tap();
    await expect(page.getByRole('alert').filter({ hasText: 'Mindestens ein Bild' })).toBeVisible();
    await expect(button(page, 'Ausblenden')).toBeVisible();
    expect((await settings(page))?.hidden ?? []).toEqual([]);
  });

  test('a change that fails says so', async ({ page }) => {
    await start(page, [child('Willi')]);
    await openPicture(page, 'W', 'Wolf');
    await failWrites(page);
    await button(page, 'Als Standardbild nehmen').tap();
    await expect(page.getByRole('alert').filter({ hasText: 'nicht geklappt' })).toBeVisible();
    await expect(button(page, 'Als Standardbild nehmen')).toBeVisible();
    await button(page, 'Als Standardbild nehmen').tap();
    await expect(page.getByText('nicht geklappt')).toHaveCount(0);
    await expect(page.getByText('Standardbild', { exact: true })).toBeVisible();
  });
});

test.describe('pictures of one child', () => {
  const card = (page: Page) => page.getByRole('region', { name: 'Bilder für dieses Kind' });
  const choices = (page: Page) => page.getByRole('dialog');

  test('differ from the general ones and return to them', async ({ page }) => {
    await start(page, [child('Willi', { active: ['W'] }), child('Frieda', { active: ['W'] })]);
    await row(page, 'Willi').tap();
    await expect(card(page).getByRole('button')).toHaveCount(26);
    await card(page).getByRole('button', { name: 'W: Wal' }).tap();
    await expect(choices(page)).toHaveAccessibleName('Bild für W');
    await expect(choices(page).getByRole('button', { name: 'Wie bei allen: Wal' })).toHaveAttribute('aria-pressed', 'true');
    await choices(page).getByRole('button', { name: 'Wolf', exact: true }).tap();
    await expect(choices(page)).toHaveCount(0);
    await expect(card(page).getByRole('button', { name: 'W: Wolf, eigene Wahl' })).toBeFocused();
    expect((await read<{ name: string; standardOverrides: object }>(page, 'profiles')).map((p) => p.standardOverrides)).toEqual([{ W: 'de:wolf' }, {}]);

    await play(page, 'Willi');
    await expect(pick(page, 'Wolf')).toBeVisible();
    await button(page, 'Zum Menü').tap();
    await page.getByRole('button', { name: /Kind wechseln/ }).tap();
    await button(page, 'Frieda').tap();
    await button(page, 'Buchstaben lernen').tap();
    await expect(pick(page, 'Wal')).toBeVisible();

    await page.goto('./');
    await button(page, 'Einstellungen').tap();
    const [a, b] = await factors(page);
    await enterResult(page, a * b);
    await row(page, 'Willi').tap();
    await card(page).getByRole('button', { name: /^W: Wolf/ }).tap();
    await choices(page).getByRole('button', { name: /^Wie bei allen/ }).tap();
    await expect(card(page).getByRole('button', { name: 'W: Wal', exact: true })).toBeVisible();
    expect((await read<{ standardOverrides: object }>(page, 'profiles'))[0].standardOverrides).toEqual({});
  });

  test('offer only what is visible, and say when there is no choice', async ({ page }) => {
    await start(page, [child('Willi')]);
    await store(page, [{ store: 'settings', key: 'settings', value: { letterAudio: 'sound', standards: { W: 'de:wurm' }, hidden: ['de:wolf'] } }]);
    await row(page, 'Willi').tap();
    await card(page).getByRole('button', { name: 'W: Wurm' }).tap();
    await expect(choices(page).getByRole('button', { name: 'Wolf', exact: true })).toHaveCount(0);
    await choices(page).getByRole('button', { name: 'Schließen' }).tap();
    await card(page).getByRole('button', { name: 'Q: Qualle' }).tap();
    await expect(choices(page)).toContainText('nur ein Bild');
  });

  test('a choice that cannot be saved says so', async ({ page }) => {
    await start(page, [child('Willi')]);
    await row(page, 'Willi').tap();
    await card(page).getByRole('button', { name: 'W: Wal' }).tap();
    await failWrites(page);
    await choices(page).getByRole('button', { name: 'Wolf', exact: true }).tap();
    await expect(choices(page).getByRole('alert')).toContainText('nicht geklappt');
    await choices(page).getByRole('button', { name: 'Wolf', exact: true }).tap();
    await expect(card(page).getByRole('button', { name: /^W: Wolf/ })).toBeVisible();
  });
});

test.describe('photo of a child', () => {
  const formPreview = (page: Page) => page.locator('.child-form__preview img');

  test('is chosen next to the animals and replaced by another choice', async ({ page }) => {
    await start(page, [child('Willi', { avatar: 'fuchs' })]);
    await row(page, 'Willi').tap();
    await button(page, 'Name und Bild ändern').tap();
    await photoInput(page).setInputFiles(await drawPhoto(page, 900, 600));
    await expect(formPreview(page)).toHaveAttribute('src', /^blob:/);
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
    await button(page, 'Speichern').tap();
    await expect(page.locator('.page-head img')).toHaveAttribute('src', /^blob:/);
    expect(await read(page, 'media')).toHaveLength(1);

    await button(page, 'Name und Bild ändern').tap();
    await photoInput(page).setInputFiles(await drawPhoto(page, 300, 600));
    await expect(formPreview(page)).toHaveJSProperty('naturalWidth', 300);
    await button(page, 'Speichern').tap();
    await expect(page.locator('.page-head img')).toBeVisible();
    expect(await storedImages(page)).toMatchObject([{ width: 300, height: 600 }]);

    await button(page, 'Name und Bild ändern').tap();
    await photoInput(page).setInputFiles(await drawPhoto(page, 900, 600));
    await expect(formPreview(page)).toHaveJSProperty('naturalWidth', 900);
    await page.getByRole('radio', { name: 'Igel' }).check();
    await expect(formPreview(page)).toHaveAttribute('src', 'pictures/igel.svg');
    await button(page, 'Speichern').tap();
    await expect(page.locator('.page-head img')).toHaveAttribute('src', 'pictures/igel.svg');
    expect(await read(page, 'media')).toEqual([]);
  });

  test('makes way for an animal chosen while it is still being prepared', async ({ page }) => {
    await page.goto('./');
    const photo = await drawPhoto(page, 4000, 3000);
    await photoInput(page).setInputFiles(photo);
    await page.evaluate(() => document.querySelector<HTMLInputElement>('input[value="igel"]')!.click());
    await page.waitForTimeout(1_500);
    await expect(formPreview(page)).toHaveAttribute('src', 'pictures/igel.svg');
    await expect(page.getByRole('radio', { name: 'Igel' })).toBeChecked();
    await expect(page.getByText('Foto wird vorbereitet')).toHaveCount(0);
  });

  test('works for the very first child, and an unreadable one is explained', async ({ page }) => {
    await page.goto('./');
    await page.getByLabel('Name des Kindes').fill('Willi');
    await photoInput(page).setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('kein Bild') });
    await expect(page.getByRole('alert')).toContainText('lässt sich nicht öffnen');
    await expect(formPreview(page)).toHaveAttribute('src', 'pictures/fuchs.svg');
    await photoInput(page).setInputFiles(await drawPhoto(page, 400, 400));
    await expect(formPreview(page)).toHaveAttribute('src', /^blob:/);
    await button(page, 'Speichern').tap();
    await expect(button(page, 'Willi').locator('img')).toHaveAttribute('src', /^blob:/);
    expect((await profiles(page))[0].avatar).toEqual({ mediaId: expect.any(String) });
  });
});

for (const [name, viewport] of Object.entries(sizes)) {
  test.describe(name, () => {
    test.use({ viewport });

    test('everything can be read and tapped', async ({ page }) => {
      await start(page, [child('Willi')]);
      const check = async () => {
        await expectReadable(page);
        await expectTapSize(targets(page), 48);
      };
      await openSection(page, 'Buchstaben');
      await check();
      await openForm(page);
      await choosePhoto(page);
      await word(page).fill('Opa Willis alter Wohnwagen am Waldsee');
      await expect(warning(page)).toBeVisible();
      await expectReadable(page);
      await expectFits(page);
      expect((await preview(page).boundingBox())!.width).toBeGreaterThan(70);
      await button(page, 'Speichern').tap();
      await expect(row(page, 'Wohnwagen')).toBeVisible();
      await check();
      await row(page, 'Wohnwagen').tap();
      await expect(button(page, 'Bild löschen')).toBeVisible();
      await check();
      await openSection(page, 'Kinder');
      await row(page, 'Willi').tap();
      await page.getByRole('button', { name: /^W: / }).tap();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectReadable(page);
      await expectTapSize(page.getByRole('dialog').getByRole('button'), 48);
      await button(page, 'Schließen').tap();
      await button(page, 'Name und Bild ändern').tap();
      await expect(page.locator('.child-form__preview img')).toBeInViewport({ ratio: 1 });
      expect((await page.locator('.child-form__preview img').boundingBox())!.width).toBeGreaterThan(45);
      await expectFits(page);
    });
  });
}
