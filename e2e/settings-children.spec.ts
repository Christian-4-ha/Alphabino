import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  child, createFirstChild, enterResult, exercise, expectFits, expectTapSize, factors, openSettings, sizes, store,
} from './helpers';

test.use({ hasTouch: true, viewport: sizes['iPad quer'] });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** The row of a child shows a summary as well. */
const row = (page: Page, name: string) => page.getByRole('listitem').getByRole('button', { name });
const letter = (page: Page, name: string) => page.getByRole('group', { name: 'Aktive Buchstaben' }).getByRole('checkbox', { name, exact: true });
const dialog = (page: Page) => page.getByRole('alertdialog');
const letterCard = (page: Page) => page.getByRole('img', { name: /^Buchstabe / });

const progress = {
  states: {
    M: { stage: 5, lastSeen: 20 }, A: { stage: 4, lastSeen: 19 }, L: { stage: 2, lastSeen: 18 }, O: { stage: 0, lastSeen: 17 },
  },
  introduced: ['M', 'A', 'L', 'O', 'S', 'I'], taskCount: 20, missesInRow: 0, recent: ['L', 'A', 'M'],
};

interface Stored { name: string; avatar: unknown; caseMode: string; active: string[] }
const read = <T>(page: Page, name: string) => page.evaluate((storeName) => new Promise<unknown[]>((resolve) => {
  const request = indexedDB.open('alphabino');
  request.onsuccess = () => {
    const all = request.result.transaction(storeName).objectStore(storeName).getAll();
    all.onsuccess = () => { request.result.close(); resolve(all.result); };
  };
}), name) as Promise<T[]>;
const profiles = (page: Page) => read<Stored>(page, 'profiles');

/** Starts with the children given and goes through the gate. */
async function start(page: Page, children: object[], letterProgress?: object): Promise<void> {
  await page.goto('./');
  await expect(page.getByLabel('Name des Kindes')).toBeVisible();
  await store(page, children.map((value) => ({ store: 'profiles', value })));
  if (letterProgress) await store(page, [{ store: 'progress', value: letterProgress, key: ['Willi', 'letters'] }]);
  await page.goto('./');
  await openSettings(page);
}

async function openWilli(page: Page, over: object = {}, letterProgress?: object): Promise<void> {
  await start(page, [child('Willi', over)], letterProgress);
  await row(page, 'Willi').tap();
  await expect(page.getByRole('heading', { name: 'Willi' })).toBeVisible();
}

/** The next writing `times` into the storage fails. */
const failWrites = (page: Page, times = 1) => page.evaluate((count) => {
  let rest = count;
  for (const method of ['put', 'delete'] as const) {
    const original = IDBObjectStore.prototype[method];
    IDBObjectStore.prototype[method] = function (this: IDBObjectStore, ...args: unknown[]) {
      if (rest-- > 0) throw new DOMException('full', 'QuotaExceededError');
      return Reflect.apply(original, this, args);
    } as never;
  }
}, times);

/** Keeps the storage busy, so that nothing is read or written until the returned function is called. */
async function blockStorage(page: Page): Promise<() => Promise<void>> {
  await page.evaluate(() => new Promise<void>((resolve) => {
    const request = indexedDB.open('alphabino');
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(db.objectStoreNames, 'readwrite');
      Object.assign(window, { isBlocked: true });
      const spin = () => {
        if ((window as unknown as { isBlocked: boolean }).isBlocked) tx.objectStore('settings').get('none').onsuccess = spin;
        else db.close();
      };
      spin();
      resolve();
    };
  }));
  return () => page.evaluate(() => { Object.assign(window, { isBlocked: false }); });
}

test.describe('gate', () => {
  test('a wrong result does not open it and brings another exercise', async ({ page }) => {
    await createFirstChild(page, 'Willi');
    await button(page, 'Einstellungen').tap();
    await expect(page.getByRole('heading', { name: 'Nur für Eltern' })).toBeVisible();
    for (let i = 0; i < 4; i++) {
      const [a, b] = await factors(page);
      for (const factor of [a, b]) expect([6, 7, 8, 9]).toContain(factor);
      await expect(exercise(page)).toHaveText(`${a} × ${b} = ?`);
      await enterResult(page, a * b + 1);
      await expect(exercise(page)).toHaveText(/ = \?$/);
      const [c, d] = await factors(page);
      expect(c * d).not.toBe(a * b);
      await expect(page.getByRole('status')).toContainText('neue Aufgabe');
      await expect(page.getByRole('heading', { name: 'Kinder', exact: true })).toHaveCount(0);
    }
    const [a, b] = await factors(page);
    await enterResult(page, a * b);
    await expect(page.getByRole('heading', { name: 'Kinder', exact: true })).toBeVisible();
  });

  test('takes two digits, deletes the last one and ignores an empty answer', async ({ page }) => {
    await createFirstChild(page, 'Willi');
    await button(page, 'Einstellungen').tap();
    const [a, b] = await factors(page);
    await button(page, 'OK').tap();
    await expect(exercise(page)).toHaveText(`${a} × ${b} = ?`);
    for (const digit of ['1', '2', '3']) await button(page, digit).tap();
    await expect(exercise(page)).toHaveText(`${a} × ${b} = 12`);
    await button(page, 'Ziffer löschen').tap();
    await expect(exercise(page)).toHaveText(`${a} × ${b} = 1`);
    await button(page, 'Ziffer löschen').tap();
    await button(page, 'Ziffer löschen').tap();
    await expect(exercise(page)).toHaveText(`${a} × ${b} = ?`);
    await enterResult(page, a * b);
    await expect(button(page, 'Fertig')).toBeVisible();
  });

  test('leads back to where one came from, and stands there every time', async ({ page }) => {
    await createFirstChild(page, 'Willi');
    await button(page, 'Einstellungen').tap();
    await button(page, 'Zurück').tap();
    await button(page, 'Willi').tap();
    await button(page, 'Einstellungen').tap();
    await button(page, 'Zurück').tap();
    await expect(button(page, 'Buchstaben lernen')).toBeVisible();
    await openSettings(page);
    await button(page, 'Fertig').tap();
    await button(page, 'Einstellungen').tap();
    await expect(exercise(page)).toBeVisible();
  });
});

test.describe('children', () => {
  test('are added and appear on the profile screen', async ({ page }) => {
    await start(page, [child('Willi')]);
    await button(page, 'Kind hinzufügen').tap();
    await page.getByLabel('Name des Kindes').fill('Frieda');
    await page.getByRole('radio', { name: 'Igel' }).check();
    await button(page, 'Speichern').tap();
    await expect(row(page, 'Frieda')).toBeVisible();
    await button(page, 'Fertig').tap();
    await expect(button(page, 'Willi')).toBeVisible();
    await expect(button(page, 'Frieda').locator('img')).toHaveAttribute('src', 'pictures/igel.svg');
  });

  test('are not added when the form is left', async ({ page }) => {
    await start(page, [child('Willi')]);
    await button(page, 'Kind hinzufügen').tap();
    await page.getByLabel('Name des Kindes').fill('Frieda');
    await button(page, 'Zurück').tap();
    await expect(page.getByRole('listitem')).toHaveCount(1);
  });

  test('get another name and picture and keep everything else', async ({ page }) => {
    await openWilli(page, { active: ['Q', 'W'], caseMode: 'lower' });
    await button(page, 'Name und Bild ändern').tap();
    await expect(page.getByLabel('Name des Kindes')).toHaveValue('Willi');
    await expect(page.getByRole('radio', { name: 'Katze' })).toBeChecked();
    await page.getByLabel('Name des Kindes').fill('Frieda');
    await page.getByRole('radio', { name: 'Uhu' }).check();
    await button(page, 'Speichern').tap();
    await expect(page.getByRole('heading', { name: 'Frieda' })).toBeVisible();
    expect(await profiles(page)).toEqual([child('Willi', { name: 'Frieda', avatar: 'uhu', active: ['Q', 'W'], caseMode: 'lower' })]);
  });

  test('keep their photo when only the name changes', async ({ page }) => {
    await openWilli(page, { avatar: { mediaId: 'photo' } });
    await store(page, [{ store: 'media', value: { bytes: null, mime: 'image/jpeg' }, key: 'photo' }]);
    await button(page, 'Name und Bild ändern').tap();
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
    await page.getByLabel('Name des Kindes').fill('Frieda');
    await button(page, 'Speichern').tap();
    await expect(page.getByRole('heading', { name: 'Frieda' })).toBeVisible();
    expect((await profiles(page))[0].avatar).toEqual({ mediaId: 'photo' });
    expect(await read(page, 'media')).toHaveLength(1);
  });

  test('are deleted with their progress, but only after a confirmation', async ({ page }) => {
    await start(page, [child('Willi'), child('Frieda')], progress);
    await row(page, 'Willi').tap();
    await button(page, 'Kind löschen').tap();
    await expect(dialog(page)).toHaveAccessibleName('Willi löschen?');
    await expect(dialog(page)).toHaveAccessibleDescription(/Lernstand/);
    await expect(button(page, 'Abbrechen')).toBeFocused();
    await button(page, 'Abbrechen').tap();
    await expect(dialog(page)).toHaveCount(0);
    expect(await profiles(page)).toHaveLength(2);

    await button(page, 'Kind löschen').tap();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);

    await button(page, 'Kind löschen').tap();
    await button(page, 'Löschen').tap();
    await expect(row(page, 'Frieda')).toBeVisible();
    await expect(row(page, 'Willi')).toHaveCount(0);
    expect((await profiles(page)).map((p) => p.name)).toEqual(['Frieda']);
    expect(await read(page, 'progress')).toEqual([]);
  });

  test('all deleted, the first form appears', async ({ page }) => {
    await openWilli(page);
    await button(page, 'Kind löschen').tap();
    await button(page, 'Löschen').tap();
    await expect(page.getByText('Noch kein Kind angelegt')).toBeVisible();
    await button(page, 'Fertig').tap();
    await expect(page.getByLabel('Name des Kindes')).toBeVisible();
    await expect(button(page, 'Zurück')).toHaveCount(0);
  });

  test('a failed deletion says so and can be tried again', async ({ page }) => {
    await openWilli(page);
    await button(page, 'Kind löschen').tap();
    await failWrites(page);
    await button(page, 'Löschen').tap();
    await expect(dialog(page).getByRole('alert')).toContainText('nicht geklappt');
    expect(await profiles(page)).toHaveLength(1);
    await button(page, 'Löschen').tap();
    await expect(page.getByText('Noch kein Kind angelegt')).toBeVisible();
  });

  test('a deletion that lands after the time limit is noticed, even when parents gave up', async ({ page }) => {
    await start(page, [child('Willi'), child('Frieda')]);
    await row(page, 'Willi').tap();
    await button(page, 'Kind löschen').tap();
    const release = await blockStorage(page);
    await button(page, 'Löschen').tap();
    await expect(dialog(page).getByRole('alert')).toContainText('nicht geklappt', { timeout: 8_000 });
    await button(page, 'Abbrechen').tap();
    await expect(page.getByRole('heading', { name: 'Willi' })).toBeVisible();
    await release();
    await expect(row(page, 'Frieda')).toBeVisible();
    await expect(row(page, 'Willi')).toHaveCount(0);
  });

  test('a fast double tap on delete does not confirm as well', async ({ page }) => {
    await openWilli(page);
    await button(page, 'Kind löschen').tap();
    const box = (await button(page, 'Löschen').boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await button(page, 'Abbrechen').tap();
    await button(page, 'Kind löschen').evaluate((node) => (node as HTMLElement).click());
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(500);
    await expect(dialog(page)).toBeVisible();
    expect(await profiles(page)).toHaveLength(1);
  });
});

test.describe('letters of a child', () => {
  /** Leaves the settings and opens the mode. */
  async function play(page: Page): Promise<void> {
    await button(page, 'Fertig').tap();
    await button(page, 'Willi').tap();
    await button(page, 'Buchstaben lernen').tap();
  }

  test('the way of writing takes effect', async ({ page }) => {
    await openWilli(page, { active: ['G'] });
    const modes = page.getByRole('group', { name: 'Schreibweise' });
    await expect(modes.getByRole('radio', { name: 'Gemischt' })).toBeChecked();
    await expect(modes.getByRole('radio')).toHaveCount(4);
    for (const [name, display] of [['Groß', 'G'], ['Klein', 'g'], ['Beides', 'G g']]) {
      await modes.getByRole('radio', { name }).check();
      await play(page);
      await expect(letterCard(page)).toHaveAccessibleName(`Buchstabe ${display}`);
      await button(page, 'Zum Menü').tap();
      await openSettings(page);
      await row(page, 'Willi').tap();
      await expect(modes.getByRole('radio', { name })).toBeChecked();
    }
  });

  test('the active letters take effect', async ({ page }) => {
    await openWilli(page, { active: ['A', 'Q'] });
    await letter(page, 'A').uncheck();
    await expect(page.getByText('1 von 26')).toBeVisible();
    await play(page);
    await expect(letterCard(page)).toHaveAccessibleName(/Q/i);
  });

  test('the last one stays on, with an explanation', async ({ page }) => {
    await openWilli(page, { active: ['A'] });
    await letter(page, 'A').tap();
    await expect(page.getByRole('alert').filter({ hasText: 'Mindestens ein Buchstabe' })).toBeVisible();
    await expect(letter(page, 'A')).toBeChecked();
    expect((await profiles(page))[0].active).toEqual(['A']);
    await letter(page, 'B').tap();
    await expect(page.getByText('Mindestens ein Buchstabe')).toHaveCount(0);
    await letter(page, 'A').tap();
    await expect.poll(async () => (await profiles(page))[0].active).toEqual(['B']);
  });

  test('"Alle" switches all on', async ({ page }) => {
    await openWilli(page, { active: ['A'] });
    await button(page, 'Alle').tap();
    await expect(page.getByText('26 von 26')).toBeVisible();
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(26);
    expect((await profiles(page))[0].active.join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  });

  test('fast changes do not overwrite each other', async ({ page }) => {
    await openWilli(page, { active: ['A', 'B'] });
    await page.evaluate(() => {
      const tap = (name: string) => document.querySelector<HTMLInputElement>(`input[value="${name}"]`)!.click();
      for (const name of ['C', 'D', 'upper', 'A', 'E', 'D']) tap(name);
    });
    await expect(page.getByText('3 von 26')).toBeVisible();
    expect((await profiles(page))[0]).toMatchObject({ active: ['B', 'C', 'E'], caseMode: 'upper' });
    for (const name of ['B', 'C', 'E']) await expect(letter(page, name)).toBeChecked();
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(3);
  });

  test('switching off the last two at once keeps one', async ({ page }) => {
    await openWilli(page, { active: ['A', 'B'] });
    await page.evaluate(() => {
      for (const name of ['A', 'B']) document.querySelector<HTMLInputElement>(`input[value="${name}"]`)!.click();
    });
    await expect(page.getByText('Mindestens ein Buchstabe')).toBeVisible();
    await expect(letter(page, 'B')).toBeChecked();
    await expect(letter(page, 'A')).not.toBeChecked();
    expect((await profiles(page))[0].active).toEqual(['B']);
  });

  test('the explanation goes when another letter is switched on at the same time', async ({ page }) => {
    await openWilli(page, { active: ['A'] });
    await page.evaluate(() => {
      for (const name of ['A', 'B']) document.querySelector<HTMLInputElement>(`input[value="${name}"]`)!.click();
    });
    await expect(page.getByText('2 von 26')).toBeVisible();
    await expect(page.getByText('Mindestens ein Buchstabe')).toHaveCount(0);
  });

  test('a change that lands after the time limit is shown', async ({ page }) => {
    await openWilli(page, { active: ['A', 'B'] });
    const release = await blockStorage(page);
    await letter(page, 'A').tap();
    await expect(page.getByRole('alert').filter({ hasText: 'nicht geklappt' })).toBeVisible({ timeout: 8_000 });
    await expect(letter(page, 'A')).toBeChecked();
    await release();
    await expect(letter(page, 'A')).not.toBeChecked();
    await expect(page.getByText('1 von 26')).toBeVisible();
    await expect(page.getByText('nicht geklappt')).toHaveCount(0);
  });

  test('a failed change says so and goes back to what is stored', async ({ page }) => {
    await openWilli(page, { active: ['A', 'B'], caseMode: 'lower' });
    await failWrites(page);
    await letter(page, 'A').tap();
    await expect(page.getByRole('alert').filter({ hasText: 'nicht geklappt' })).toBeVisible();
    await expect(letter(page, 'A')).toBeChecked();
    await letter(page, 'A').tap();
    await expect(page.getByText('nicht geklappt')).toHaveCount(0);
    // Counts what is stored.
    await expect(page.getByText('1 von 26')).toBeVisible();
    await expect(letter(page, 'A')).not.toBeChecked();

    await failWrites(page);
    await page.getByRole('radio', { name: 'Groß' }).tap();
    await expect(page.getByRole('alert').filter({ hasText: 'nicht geklappt' })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Klein' })).toBeChecked();
  });
});

test.describe('progress', () => {
  const group = (page: Page, name: string) => page.getByRole('region', { name: 'Lernstand' }).getByRole('list', { name });

  test('shows all letters by stage', async ({ page }) => {
    await openWilli(page, {}, progress);
    await expect(group(page, 'Sicher').getByRole('listitem')).toHaveText([/^A/, /^M/]);
    await expect(group(page, 'Wird geübt').getByRole('listitem')).toHaveText([/^I/, /^L/, /^O/, /^S/]);
    await expect(group(page, 'Noch nicht eingeführt').getByRole('listitem')).toHaveCount(20);
    await expect(group(page, 'Wird geübt').getByRole('listitem').nth(1)).toContainText('Stufe 2 von 5');
  });

  test('marks letters that are switched off, and follows the switches', async ({ page }) => {
    await openWilli(page, { active: ['A', 'L'] }, progress);
    const tile = (name: string, at: number) => group(page, name).getByRole('listitem').nth(at);
    await expect(tile('Sicher', 0)).not.toContainText('ausgeschaltet');
    await expect(tile('Sicher', 1)).toContainText('ausgeschaltet');
    await expect(tile('Sicher', 1).locator('svg')).toBeVisible();
    await expect(tile('Noch nicht eingeführt', 0)).toContainText('ausgeschaltet');
    await letter(page, 'M').tap();
    await expect(tile('Sicher', 1)).not.toContainText('ausgeschaltet');
    await button(page, 'Alle').tap();
    await expect(page.getByRole('region', { name: 'Lernstand' }).getByText(/ausgeschaltet/)).toHaveCount(0);
  });

  test('is reset after a confirmation', async ({ page }) => {
    await openWilli(page, {}, progress);
    await button(page, 'Lernstand zurücksetzen').tap();
    await expect(dialog(page)).toHaveAccessibleName('Lernstand von Willi zurücksetzen?');
    await button(page, 'Abbrechen').tap();
    await expect(group(page, 'Sicher').getByRole('listitem')).toHaveCount(2);
    expect(await read(page, 'progress')).toHaveLength(1);

    await button(page, 'Lernstand zurücksetzen').tap();
    await button(page, 'Zurücksetzen').tap();
    await expect(dialog(page)).toHaveCount(0);
    await expect(group(page, 'Noch nicht eingeführt').getByRole('listitem')).toHaveCount(26);
    await expect(button(page, 'Lernstand zurücksetzen')).toHaveCount(0);
    expect(await read(page, 'progress')).toEqual([]);
    expect(await profiles(page)).toHaveLength(1);
  });
});

test('a storage that cannot be read shows a message, and the way out stays open', async ({ page }) => {
  await start(page, [child('Willi')]);
  await page.evaluate(() => {
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (key) {
      if (this.name === 'progress') throw new DOMException('broken', 'UnknownError');
      return get.call(this, key);
    };
  });
  await row(page, 'Willi').tap();
  await expect(page.getByRole('alert')).toContainText('gespeicherten Daten');
  await button(page, 'Fertig').tap();
  await expect(button(page, 'Willi')).toBeVisible();
});

for (const [name, viewport] of Object.entries(sizes)) {
  test.describe(name, () => {
    test.use({ viewport });

    if (name === 'iPhone quer') {
      test.beforeEach(async ({ page }) => {
        const devtools = await page.context().newCDPSession(page);
        await devtools.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 47, right: 47, bottom: 21 } });
      });
    }

    /** Lists may scroll up and down, but nothing sticks out sideways and no text is small. */
    async function expectReadable(page: Page): Promise<void> {
      const problems = await page.evaluate(() => {
        const found: string[] = [];
        for (const node of document.querySelectorAll('.screen *')) {
          if (node.closest('.visually-hidden, svg') || !node.checkVisibility()) continue;
          const r = node.getBoundingClientRect();
          if (r.left < -0.5 || r.right > innerWidth + 0.5) found.push(`${node.className} sticks out`);
          const hasText = [...node.childNodes].some((c) => c.nodeType === Node.TEXT_NODE && c.textContent!.trim() !== '');
          if (hasText && parseFloat(getComputedStyle(node).fontSize) < 16) found.push(`${node.className} is small`);
        }
        for (const node of document.querySelectorAll('.settings, .settings__content')) {
          if (node.scrollWidth > node.clientWidth) found.push(`${node.className} scrolls sideways`);
        }
        return found;
      });
      expect(problems).toEqual([]);
    }
    const targets = (page: Page) => page.getByRole('button').or(page.getByRole('radio')).or(page.getByRole('checkbox'));

    test('everything can be read and tapped', async ({ page }) => {
      await page.goto('./');
      await expect(page.getByLabel('Name des Kindes')).toBeVisible();
      const long = 'Maximiliane-Alexandrinaa';
      await store(page, [
        { store: 'profiles', value: child('Willi', { name: long }) },
        ...Array.from({ length: 6 }, (_, i) => ({ store: 'profiles' as const, value: child(`Kind ${i + 1}`) })),
        { store: 'progress', value: progress, key: ['Willi', 'letters'] },
      ]);
      await page.goto('./');
      await button(page, 'Einstellungen').tap();
      await expect(exercise(page)).toBeVisible();
      await expectFits(page);
      expect((await button(page, 'Zurück').boundingBox())!.x).toBeLessThan(100);
      await expectTapSize(targets(page), 48);
      const [a, b] = await factors(page);
      await enterResult(page, a * b);

      await expect(row(page, long)).toBeVisible();
      await expectReadable(page);
      await expectTapSize(targets(page), 48);
      await row(page, 'Kind 6').scrollIntoViewIfNeeded();
      await expect(row(page, 'Kind 6')).toBeInViewport({ ratio: 1 });
      await expect(button(page, 'Fertig')).toBeInViewport({ ratio: 1 });

      // The ring around the focus: 4 px, 3 px away.
      const clipped = await page.evaluate(() => {
        const side = document.querySelector('.settings__side')!.getBoundingClientRect();
        return [...document.querySelectorAll('.settings__side button')].map((b) => b.getBoundingClientRect())
          .filter((r) => r.left - 7 < side.left || r.right + 7 > side.right || r.top - 7 < side.top).length;
      });
      expect(clipped).toBe(0);

      await row(page, long).tap();
      await expect(page.getByRole('heading', { name: long })).toBeVisible();
      await expectReadable(page);
      await expectTapSize(targets(page), 48);
      await button(page, 'Kind löschen').tap();
      await expect(dialog(page)).toBeVisible();
      await expectReadable(page);
      for (const choice of ['Abbrechen', 'Löschen']) await expect(button(page, choice)).toBeInViewport({ ratio: 1 });
      await expectTapSize(dialog(page).getByRole('button'), 48);
      await button(page, 'Abbrechen').tap();

      await button(page, 'Name und Bild ändern').tap();
      await expect(page.getByLabel('Name des Kindes')).toBeVisible();
      await expectFits(page);
    });
  });
}
