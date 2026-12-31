import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { addNotch, child, expectTapSize, openMode, openSettings, sizes, store } from './helpers';
import {
  blockStorage, button, dialog, drawPhoto, expectReadable, failWrites, openLetter, openPicture, openSection, read, row, start, targets,
} from './settings-helpers';

test.use({ hasTouch: true, viewport: sizes['iPad quer'] });

interface OwnPicture { id: string; word: string; profileIds?: string[]; isForAll?: true }
const audiences = async (page: Page) =>
  Object.fromEntries((await read<OwnPicture>(page, 'ownPictures')).map((p) => [p.word, p.profileIds ?? (p.isForAll ? 'all' : 'undecided')]));
const overrides = async (page: Page) =>
  Object.fromEntries((await read<{ name: string; standardOverrides: object }>(page, 'profiles')).map((p) => [p.name, p.standardOverrides]));
const standards = async (page: Page) => (await read<{ standards: object }>(page, 'settings'))[0]?.standards ?? {};

const two = () => [child('Willi', { active: ['L'] }), child('Mia', { active: ['L'], avatar: 'hase' })];
const who = (page: Page, name: string) => page.getByRole('group', { name: 'Für wen?' }).getByRole('checkbox', { name, exact: true });
const offer = (page: Page) => page.getByRole('region', { name: /^Für wen (ist dein Bild|sind deine Bilder)\?$/ });
const alert = (page: Page, text: string) => page.getByRole('alert').filter({ hasText: text });

async function fillForm(page: Page, word: string, letter = 'L'): Promise<void> {
  await openLetter(page, letter);
  await button(page, 'Eigenes Bild hinzufügen').tap();
  await page.getByLabel(/^(Foto auswählen|Anderes Foto)$/).setInputFiles(await drawPhoto(page, 400, 300));
  await expect(page.getByRole('img', { name: 'Vorschau' })).toBeVisible();
  await page.getByLabel('Wort', { exact: true }).fill(word);
}
async function add(page: Page, word: string, name: string): Promise<void> {
  await fillForm(page, word);
  await who(page, name).tap();
  await button(page, 'Speichern').tap();
  await expect(row(page, word)).toBeVisible();
}

/** Own pictures as version 1.1 has stored them. */
async function startWithOld(page: Page, words: string[], children: object[] = two()): Promise<void> {
  await start(page, children);
  const photo = [...(await drawPhoto(page, 300, 300)).buffer];
  await page.evaluate(async ([all, bytes]) => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('alphabino');
      request.onsuccess = () => resolve(request.result);
    });
    const tx = db.transaction(['ownPictures', 'media', 'settings'], 'readwrite');
    for (const word of all) {
      tx.objectStore('ownPictures').put({ id: `own:${word}`, letter: word[0], word, image: { mediaId: word } });
      tx.objectStore('media').put({ bytes: new Uint8Array(bytes).buffer, mime: 'image/jpeg' }, word);
    }
    tx.objectStore('settings').put({ letterAudio: 'sound', standards: { [all[0][0]]: `own:${all[0]}` }, hidden: [] }, 'settings');
    await new Promise((resolve) => { tx.oncomplete = resolve; });
    db.close();
  }, [words, photo] as const);
}

/** The picture the child is asked for. */
async function expectAsked(page: Page, name: string, word: string): Promise<void> {
  await page.goto('./');
  await button(page, name).tap();
  await openMode(page);
  await expect(page.locator('.picks').getByRole('button', { name: word, exact: true })).toBeVisible();
}

test.describe('a new picture', () => {
  test('is for one child, who alone gets it, while the other one has its own', async ({ page }) => {
    await start(page, two());
    await add(page, 'Lisa', 'Willi');
    await expect(row(page, 'Lisa')).toContainText('Standardbild · Nur Willi');
    await expect(row(page, 'Löwe')).toContainText('Standardbild für Mia');
    await add(page, 'Leo', 'Mia');
    await expect(row(page, 'Leo')).toContainText('Standardbild · Nur Mia');
    expect(await overrides(page)).toEqual({ Willi: { L: expect.stringMatching(/^own:/) }, Mia: { L: expect.stringMatching(/^own:/) } });
    expect(await standards(page)).toEqual({});
    await button(page, 'Alle Buchstaben').tap();
    await expect(page.getByRole('button', { name: 'L: Lisa und Leo, mitgelieferter Laut' })).toBeVisible();
    // There is nothing to ask about: parents have just said it.
    await expect(offer(page)).toHaveCount(0);

    await openSection(page, 'Kinder');
    await row(page, 'Mia').tap();
    await page.getByRole('button', { name: /^L: Leo/ }).tap();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Leo', exact: true })).toBeVisible();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Lisa' })).toHaveCount(0);

    await expectAsked(page, 'Willi', 'Lisa');
    await expectAsked(page, 'Mia', 'Leo');
  });

  test('asks for whom it is when there are several children', async ({ page }) => {
    await start(page, two());
    await fillForm(page, 'Lisa');
    for (const name of ['Willi', 'Mia', 'Alle Kinder']) await expect(who(page, name)).not.toBeChecked();
    await button(page, 'Speichern').tap();
    await expect(alert(page, 'Für wen ist das Bild?')).toBeVisible();
    await expect(who(page, 'Willi')).toBeFocused();
    expect(await audiences(page)).toEqual({});
    await who(page, 'Alle Kinder').tap();
    await expect(page.getByText('Für wen ist das Bild?')).toHaveCount(0);
    await who(page, 'Mia').tap();
    await expect(who(page, 'Alle Kinder')).not.toBeChecked();
    await who(page, 'Willi').tap();
    await button(page, 'Speichern').tap();
    await expect(row(page, 'Lisa')).toContainText('Willi und Mia');
    expect(await audiences(page)).toEqual({ Lisa: ['Willi', 'Mia'] });
  });

  test('is for the only child, unless parents say otherwise', async ({ page }) => {
    await start(page, [child('Willi')]);
    await fillForm(page, 'Lisa');
    await expect(who(page, 'Willi')).toBeChecked();
    await button(page, 'Speichern').tap();
    await expect(row(page, 'Lisa')).toContainText('Nur Willi');
    expect(await audiences(page)).toEqual({ Lisa: ['Willi'] });
  });

  test('for all children says whose standard it takes the place of', async ({ page }) => {
    await start(page, two());
    await add(page, 'Lisa', 'Willi');
    await fillForm(page, 'Leo');
    await expect(page.getByText(/^Ersetzt auch/)).toHaveCount(0);
    await who(page, 'Alle Kinder').tap();
    await expect(page.getByText('Ersetzt auch das eigene Standardbild von Willi.')).toBeVisible();
    await page.getByRole('checkbox', { name: 'Als Standardbild nehmen' }).uncheck();
    await expect(page.getByText(/^Ersetzt auch/)).toHaveCount(0);
    await button(page, 'Speichern').tap();
    await expect(row(page, 'Lisa')).toContainText('Standardbild');
    await openPicture(page, 'L', 'Leo');
    await expect(page.getByText('Ersetzt auch das eigene Standardbild von Willi.')).toBeVisible();
    await button(page, 'Als Standardbild nehmen').tap();
    await expect(page.getByText('Standardbild für alle Kinder', { exact: true })).toBeVisible();
    await expect(page.getByText(/^Ersetzt auch/)).toHaveCount(0);
    expect(await overrides(page)).toEqual({ Willi: {}, Mia: {} });
  });
});

test.describe('the page of a picture', () => {
  test('changes for whom it is, and its role follows', async ({ page }) => {
    await start(page, two());
    await add(page, 'Lisa', 'Willi');
    await row(page, 'Lisa').tap();
    await expect(page.getByText('Standardbild für Willi', { exact: true })).toBeVisible();
    await who(page, 'Mia').tap();
    await expect(page.getByText('Standardbild für Willi und Mia', { exact: true })).toBeVisible();
    await who(page, 'Willi').tap();
    await expect(page.getByText('Standardbild für Mia', { exact: true })).toBeVisible();
    await who(page, 'Mia').tap();
    await expect(alert(page, 'Für mindestens ein Kind')).toBeVisible();
    await expect(who(page, 'Mia')).toBeChecked();
    expect(await audiences(page)).toEqual({ Lisa: ['Mia'] });
    await button(page, 'Wort oder Foto ändern').tap();
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await page.getByLabel('Wort', { exact: true }).fill('Lisbeth');
    await button(page, 'Speichern').tap();
    await expect(who(page, 'Mia')).toBeChecked();
    expect(await audiences(page)).toEqual({ Lisbeth: ['Mia'] });
    await who(page, 'Alle Kinder').tap();
    await expect(page.getByText('Standardbild für alle Kinder', { exact: true })).toBeVisible();
  });

  test('says so when a change fails, and shows what is stored', async ({ page }) => {
    await start(page, two());
    await add(page, 'Lisa', 'Willi');
    await row(page, 'Lisa').tap();
    await failWrites(page);
    await who(page, 'Mia').tap();
    await expect(alert(page, 'nicht geklappt')).toBeVisible();
    await expect(who(page, 'Mia')).not.toBeChecked();
    expect(await audiences(page)).toEqual({ Lisa: ['Willi'] });
  });

  test('of a built-in picture has no such choice', async ({ page }) => {
    await start(page, two());
    await openPicture(page, 'L', 'Lampe');
    await expect(page.getByRole('region', { name: 'Für wen?' })).toHaveCount(0);
  });
});

test('a deleted child leaves its pictures, for nobody', async ({ page }) => {
  await start(page, two());
  await add(page, 'Lisa', 'Willi');
  await openSection(page, 'Kinder');
  await row(page, 'Willi').tap();
  await button(page, 'Kind löschen').tap();
  await expect(dialog(page)).toContainText('Die eigenen Bilder für Willi bleiben unter „Buchstaben“ erhalten.');
  await button(page, 'Löschen').tap();
  await openLetter(page, 'L');
  await expect(row(page, 'Lisa')).toContainText('Für kein Kind');
  expect(await read(page, 'media')).toHaveLength(1);
  await row(page, 'Lisa').tap();
  await expect(page.getByText('Für kein Kind', { exact: true })).toBeVisible();
  await expect(button(page, 'Als Standardbild nehmen')).toHaveCount(0);
  await who(page, 'Mia').tap();
  await expect(button(page, 'Als Standardbild nehmen')).toBeVisible();
});

test.describe('pictures from version 1.1', () => {
  test('are for all until parents answer, and are assigned all at once', async ({ page }) => {
    await startWithOld(page, ['Lisa', 'Leo', 'Wanda']);
    await openSection(page, 'Buchstaben');
    await expect(offer(page)).toContainText('Deine 3 eigenen Bilder gelten bisher für alle Kinder.');
    expect(await audiences(page)).toEqual({ Lisa: 'undecided', Leo: 'undecided', Wanda: 'undecided' });
    await offer(page).getByRole('button', { name: 'Zuordnen' }).tap();
    await expect(alert(page, 'Tippe zuerst auf ein Kind.')).toBeVisible();
    await offer(page).getByRole('checkbox', { name: 'Willi' }).tap();
    await expect(offer(page)).toContainText('Dann sieht nur noch Willi diese Bilder. Mia sieht sie nicht mehr, auch nicht als Standardbild.');
    await failWrites(page);
    await offer(page).getByRole('button', { name: 'Zuordnen' }).tap();
    await expect(alert(page, 'nicht geklappt')).toBeVisible();
    expect(await audiences(page)).toEqual({ Lisa: 'undecided', Leo: 'undecided', Wanda: 'undecided' });
    await offer(page).getByRole('button', { name: 'Zuordnen' }).tap();
    await expect(page.getByText('Die Bilder sind jetzt nur für Willi.')).toBeFocused();
    await expect(offer(page)).toHaveCount(0);
    expect(await audiences(page)).toEqual({ Lisa: ['Willi'], Leo: ['Willi'], Wanda: ['Willi'] });
    expect(await overrides(page)).toEqual({ Willi: { L: 'own:Lisa' }, Mia: {} });
    expect(await standards(page)).toEqual({});

    // A single one is corrected.
    await openPicture(page, 'L', 'Leo');
    await who(page, 'Mia').tap();
    await who(page, 'Willi').tap();
    await expect.poll(() => audiences(page)).toEqual({ Lisa: ['Willi'], Leo: ['Mia'], Wanda: ['Willi'] });
    await openSection(page, 'Buchstaben');
    await expect(offer(page)).toHaveCount(0);
    await expectAsked(page, 'Willi', 'Lisa');
    await expectAsked(page, 'Mia', 'Löwe');
  });

  test('are not confirmed for the wrong child when an answer arrives late', async ({ page }) => {
    await startWithOld(page, ['Lisa', 'Leo']);
    await openSection(page, 'Buchstaben');
    const release = await blockStorage(page);
    await offer(page).getByRole('checkbox', { name: 'Willi' }).tap();
    await offer(page).getByRole('button', { name: 'Zuordnen' }).tap();
    await expect(alert(page, 'nicht geklappt')).toBeVisible({ timeout: 10_000 });
    await release();
    await expect.poll(() => audiences(page)).toEqual({ Lisa: ['Willi'], Leo: ['Willi'] });
    await offer(page).getByRole('checkbox', { name: 'Willi' }).tap();
    await offer(page).getByRole('checkbox', { name: 'Mia' }).tap();
    await offer(page).getByRole('button', { name: 'Zuordnen' }).tap();
    await expect(offer(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^L: Löwe und Lisa/ })).toBeVisible();
    await expect(page.getByText(/ jetzt (nur )?für /)).toHaveCount(0);
    expect(await audiences(page)).toEqual({ Lisa: ['Willi'], Leo: ['Willi'] });
  });

  test('may stay for all, and nobody asks again', async ({ page }) => {
    await startWithOld(page, ['Lisa']);
    await openSection(page, 'Buchstaben');
    await expect(offer(page)).toContainText('Dein eigenes Bild gilt bisher für alle Kinder.');
    await offer(page).getByRole('button', { name: 'Für alle lassen' }).tap();
    await expect(page.getByText('Das Bild bleibt für alle Kinder.')).toBeVisible();
    expect(await standards(page)).toEqual({ L: 'own:Lisa' });
    await page.goto('./');
    await openSettings(page);
    await openSection(page, 'Buchstaben');
    await expect(page.getByRole('button', { name: 'L: Lisa, mitgelieferter Laut' })).toBeVisible();
    await expect(offer(page)).toHaveCount(0);
  });

  test('are no question as long as there is one child', async ({ page }) => {
    await startWithOld(page, ['Lisa'], [child('Willi')]);
    await openSection(page, 'Buchstaben');
    await expect(page.getByRole('button', { name: 'L: Lisa, mitgelieferter Laut' })).toBeVisible();
    await expect(offer(page)).toHaveCount(0);
    await store(page, [{ store: 'profiles', value: child('Mia') }]);
    await openSection(page, 'Kinder');
    await openSection(page, 'Buchstaben');
    await expect(offer(page)).toBeVisible();
  });
});

/** Scrolls a part of the form into view, which must not move the button that saves. */
async function expectReachable(page: Page, part: Locator): Promise<void> {
  await part.scrollIntoViewIfNeeded();
  // Scrolling stops at whole pixels.
  await expect(part).toBeInViewport({ ratio: 0.98 });
  await expect(button(page, 'Speichern')).toBeInViewport({ ratio: 1 });
}

for (const [name, viewport] of Object.entries(sizes)) {
  test.describe(name, () => {
    test.use({ viewport });

    test('everything can be read, reached and tapped', async ({ page }) => {
      await addNotch(page);
      await startWithOld(page, ['Lisa', 'Leo', 'Wanda'], [...two(), child('Ben', { avatar: 'baer' }), child('Maximilian-Alexander von')]);
      await openSection(page, 'Buchstaben');
      await expect(offer(page)).toBeVisible();
      await offer(page).getByRole('checkbox', { name: 'Willi' }).tap();
      await expectReadable(page);
      await expectTapSize(targets(page), 48);

      await fillForm(page, 'Opa Ludwigs alter Wohnwagen am Waldsee');
      await expectReadable(page);
      await expectTapSize(targets(page), 48);
      await button(page, 'Speichern').tap();
      // The form scrolls to it, and that stops at whole pixels.
      await expect(alert(page, 'Für wen ist das Bild?')).toBeInViewport({ ratio: 0.98 });
      await expect(who(page, 'Willi')).toBeInViewport({ ratio: 0.98 });
      for (const choice of ['Willi', 'Maximilian-Alexander von', 'Alle Kinder']) await expectReachable(page, who(page, choice));
      await expectReachable(page, page.getByRole('checkbox', { name: 'Als Standardbild nehmen' }));
      await expectReachable(page, page.getByLabel('Wort', { exact: true }));
      expect(await page.locator('.screen').evaluate((node) => node.scrollHeight - node.clientHeight)).toBe(0);
      await who(page, 'Willi').tap();
      await button(page, 'Speichern').tap();
      await row(page, 'Wohnwagen').tap();
      await expect(who(page, 'Willi')).toBeChecked();
      await expectReadable(page);
      await expectTapSize(targets(page), 48);
    });
  });
}
