import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { addNotch, child, expectTapSize, openMode, openSettings, sizes, store } from './helpers';
import { button, dialog, expectReadable, profiles, read, row, start, targets } from './settings-helpers';
import { openWriting, strokesOf, write } from './writing-helpers';

test.use({ hasTouch: true, viewport: sizes['iPad quer'] });

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const card = (page: Page) => page.getByRole('region', { name: 'Statistik' });
const bars = (page: Page) => card(page).getByRole('list', { name: 'Antworten je Buchstabe' }).getByRole('button');
const bar = (page: Page, letter: string) => card(page).getByRole('button', { name: new RegExp(`^${letter}: `) });
const way = (page: Page, name: string) => card(page).getByRole('group', { name: 'Schreibweise' }).getByRole('radio', { name });
const exercise = (page: Page, name: string) => card(page).getByRole('group', { name: 'Übung' }).getByRole('radio', { name, exact: true });
const active = (page: Page, name: string) => page.getByRole('group', { name: 'Aktive Buchstaben' }).getByRole('checkbox', { name, exact: true });

type Counts = Record<string, [number, number]>;
const progress = (counts: Counts, known: string[] = [], introduced: string[] = Object.keys(counts), day = '2026-12-01') => ({
  states: {}, introduced, taskCount: 9, missesInRow: 0, recent: [],
  statistics: {
    days: { [day]: counts },
    streaks: Object.fromEntries(known.map((letter) => [letter, { right: 5, days: ['2026-12-01', '2026-12-02'] }])),
  },
});
/** What version 1.1 has stored for all ways of writing. */
const old = { states: { M: { stage: 5, lastSeen: 3 } }, introduced: ['M'], taskCount: 3, missesInRow: 0, recent: ['M'] };

async function openChild(page: Page, records: Record<string, object>, over: object = {}, name = 'Willi'): Promise<void> {
  await start(page, [child('Willi', { active: LETTERS, name, ...over })]);
  await store(page, Object.entries(records).map(([key, value]) => ({ store: 'progress', value, key: ['Willi', key] })));
  await row(page, name).tap();
  await expect(card(page)).toBeVisible();
}

test('played tasks appear with their first try, in the way of writing that was to be seen', async ({ page }) => {
  await start(page, [child('Willi', { active: ['W'], caseMode: 'lower' })]);
  await row(page, 'Willi').tap();
  await expect(card(page)).toContainText('Noch nicht gespielt');
  await expect(card(page)).not.toContainText('früher');
  await button(page, 'Fertig').tap();
  await button(page, 'Willi').tap();
  await openMode(page);
  const picks = page.locator('.picks').getByRole('button');
  const right = page.locator('.picks').getByRole('button', { name: 'Wal', exact: true });
  await right.tap();
  await button(page, 'Nächster Buchstabe').tap();
  await expect(right).toBeVisible();
  const wrong = (await picks.evaluateAll((all) => all.map((node) => node.getAttribute('aria-label')!))).find((word) => word !== 'Wal')!;
  await button(page, wrong).tap();
  await right.tap();
  await expect(button(page, 'Nächster Buchstabe')).toBeVisible();
  await button(page, 'Zum Menü').tap();
  await openSettings(page);
  await row(page, 'Willi').tap();
  await expect(way(page, 'Klein')).toBeChecked();
  await expect(bars(page)).toHaveCount(1);
  await expect(bar(page, 'w')).toHaveAccessibleName('w: 1 richtig, 1 falsch. Noch kein Stern');
  await way(page, 'Groß').check();
  await expect(card(page)).toContainText('Noch nicht gespielt');
});

test('shows every letter that is active or was answered, and a star for those the child knows', async ({ page }) => {
  await openChild(page, { 'letters:upper': progress({ A: [7, 3], M: [12, 0], X: [1, 2] }, ['M'], ['A', 'M', 'L']) }, {
    caseMode: 'upper', active: ['A', 'L', 'M', 'Q'],
  });
  await expect(bars(page)).toHaveCount(5);
  await expect(bar(page, 'A')).toHaveAccessibleName('A: 7 richtig, 3 falsch. Noch kein Stern');
  await expect(bar(page, 'L')).toHaveAccessibleName('L: noch nicht gefragt');
  await expect(bar(page, 'M')).toHaveAccessibleName('M: 12 richtig, 0 falsch. Hat einen Stern');
  await expect(bar(page, 'X')).toHaveAccessibleName('X: 1 richtig, 2 falsch. Noch kein Stern, gerade ausgeschaltet');
  await expect(card(page)).toContainText('kann Willi schon: 1');
  await expect(card(page)).toContainText('Kommt noch: Q');
  // To be seen as well, not only to be heard.
  await expect(bar(page, 'A').getByText('7', { exact: true })).toBeVisible();
  await expect(bar(page, 'A').getByText('3', { exact: true })).toBeVisible();
  await expect(bar(page, 'M').locator('svg')).toHaveCount(1);
  await expect(bar(page, 'A').locator('svg')).toHaveCount(0);

  // Follows the switches of the letters below.
  await active(page, 'L').uncheck();
  await expect(bars(page)).toHaveCount(4);
  await active(page, 'X').check();
  await expect(bar(page, 'X')).toHaveAccessibleName('X: 1 richtig, 2 falsch. Noch kein Stern');
});

test('a tap on a letter shows its exact numbers, another tap takes them away', async ({ page }) => {
  await openChild(page, { 'letters:both': progress({ G: [7, 3], M: [1, 1] }) });
  const detail = card(page).getByRole('status');
  await expect(detail).toHaveText('');
  await bar(page, 'G g').tap();
  await expect(detail).toHaveText('G g: 7 richtig, 3 falschNoch kein Stern');
  await expect(bar(page, 'G g')).toHaveAttribute('aria-pressed', 'true');
  await bar(page, 'M m').tap();
  await expect(detail).toContainText('M m: 1 richtig, 1 falsch');
  await expect(bar(page, 'G g')).toHaveAttribute('aria-pressed', 'false');
  await bar(page, 'M m').tap();
  await expect(detail).toHaveText('');
});

test('the bars show how much was right, and which one is longer than it looks', async ({ page }) => {
  await openChild(page, { 'letters:upper': progress({ G: [9, 1], M: [300, 100], W: [6, 4] }), 'letters:lower': progress({ G: [9, 1] }) }, { caseMode: 'upper' });
  const widthOf = async (letter: string, kind: 'right' | 'wrong') => (await bar(page, letter).locator(`.answers__${kind}`).boundingBox())!.width;
  for (const letter of ['G', 'M']) expect(await widthOf(letter, 'right')).toBeGreaterThan(2 * await widthOf(letter, 'wrong'));
  expect(await widthOf('G', 'right')).toBeGreaterThan(await widthOf('W', 'right'));

  // Told apart without any colour: one is solid, the other one striped. The legend explains just these.
  const legend = card(page).getByRole('list', { name: 'Zeichen' });
  for (const place of [bar(page, 'G'), legend.getByRole('listitem').filter({ hasText: /^(richtig|falsch)$/ })]) {
    const images = await place.locator('.answers__right, .answers__wrong').evaluateAll((parts) => parts.map((part) => getComputedStyle(part).backgroundImage));
    expect(images).toEqual(['none', expect.stringContaining('repeating-linear-gradient')]);
    expect(new Set(images[1].match(/rgba?\([^)]*\)/g)).size).toBeGreaterThan(1);
  }

  const cutEntry = legend.getByRole('listitem').filter({ hasText: 'Balken gekürzt' });
  const isCut = card(page).locator('.is-cut');
  const notch = (part: Element) => {
    const { content, width, height, backgroundColor } = getComputedStyle(part, '::after');
    return content !== 'none' && parseFloat(width) >= 3 && parseFloat(height) >= 10 && !/^(transparent|rgba\(.*, 0\))$/.test(backgroundColor);
  };
  // In the bar of M and in the legend, nowhere else.
  await expect(isCut).toHaveCount(2);
  await expect(bar(page, 'M').locator('.is-cut')).toHaveCount(1);
  await expect(cutEntry.locator('.is-cut')).toHaveCount(1);
  for (const place of await isCut.all()) expect(await place.evaluate(notch)).toBe(true);
  expect(await bar(page, 'G').locator('.answers').evaluate(notch)).toBe(false);

  await way(page, 'Klein').check();
  await expect(bar(page, 'g')).toBeVisible();
  await expect(cutEntry).toHaveCount(0);
  await expect(isCut).toHaveCount(0);
});

test('starts with the last choice, and otherwise with what was played', async ({ page }) => {
  await openChild(page, { 'letters:lower': progress({ G: [1, 0] }), 'letters:both': progress({ M: [2, 0] }) }, { caseMode: 'both', isMixed: true });
  await expect(way(page, 'Klein')).toBeChecked();
  await expect(bar(page, 'g')).toBeVisible();
  await way(page, 'Beides').check();
  await expect(bar(page, 'M m')).toHaveAccessibleName(/^M m: 2 richtig/);
  await expect(card(page)).toContainText('„Beides“ zählt getrennt');
});

test('writing has statistics of its own, freely and along the dashes, and starts with what was played last', async ({ page }) => {
  await openChild(page, {
    'letters:upper': progress({ G: [7, 3], M: [5, 0] }, ['M'], ['G', 'M'], '2026-12-29'),
    'write:free:lower': progress({ M: [2, 4] }, [], ['M', 'L'], '2026-12-30'),
    'write:trace:upper': progress({ M: [6, 1] }, ['M'], ['M'], '2026-12-28'),
    'write:trace:both': progress({ A: [1, 0] }, [], ['A'], '2026-12-28'),
  }, { caseMode: 'upper', active: ['G', 'L', 'M'], writingVariant: 'trace' });
  await expect(exercise(page, 'Buchstaben frei schreiben')).toBeChecked();
  await expect(way(page, 'Klein')).toBeChecked();
  await expect(bar(page, 'm')).toHaveAccessibleName('m: 2 richtig, 4 falsch. Noch kein Stern');
  await expect(bars(page)).toHaveCount(3);
  await expect(card(page)).toContainText('kann Willi schon: 0');
  await expect(card(page)).toContainText('Kommt noch: g');
  await expect(card(page)).toContainText('Falsch heißt: Willi hat den gestrichelten Buchstaben als Hilfe gebraucht.');

  // The last choice of the child, wherever it has something to show.
  await exercise(page, 'Buchstaben nachfahren').check();
  await expect(way(page, 'Groß')).toBeChecked();
  await expect(bar(page, 'M')).toHaveAccessibleName('M: 6 richtig, 1 falsch. Hat einen Stern');
  await expect(card(page)).toContainText('Bei „Fertig“ stand etwas anderes da');
  await way(page, 'Beides').check();
  await expect(bar(page, 'A a')).toHaveAccessibleName(/^A a: 1 richtig/);

  await exercise(page, 'Buchstaben lernen').check();
  await expect(way(page, 'Groß')).toBeChecked();
  await expect(bar(page, 'G')).toHaveAccessibleName('G: 7 richtig, 3 falsch. Noch kein Stern');
  await expect(card(page)).toContainText('Es zählt der erste Versuch.');
  await expect(card(page)).not.toContainText('Falsch heißt');
  await exercise(page, 'Buchstaben frei schreiben').check();
  await way(page, 'Groß').check();
  await expect(card(page)).toContainText('Noch nicht gespielt');
  await expect(card(page)).toContainText('welche Buchstaben Willi schon allein schreibt');
  await expect(card(page)).not.toContainText('früher');

  // What is chosen stays when the letters below change.
  await active(page, 'L').uncheck();
  await expect(exercise(page, 'Buchstaben frei schreiben')).toBeChecked();
  await expect(way(page, 'Groß')).toBeChecked();
});

test('what was written appears in the statistics', async ({ page }) => {
  await start(page, [child('Willi', { active: ['L'] })]);
  await button(page, 'Fertig').tap();
  await button(page, 'Willi').tap();
  await openWriting(page, 'Nachfahren', 'Groß');
  await write(page, strokesOf('L'));
  await expect(button(page, 'Nächster Buchstabe')).toBeVisible();
  await button(page, 'Zum Menü').tap();
  await openSettings(page);
  await row(page, 'Willi').tap();
  await expect(exercise(page, 'Buchstaben nachfahren')).toBeChecked();
  await expect(way(page, 'Groß')).toBeChecked();
  await expect(bar(page, 'L')).toHaveAccessibleName('L: 1 richtig, 0 falsch. Noch kein Stern');
});

test('a child from before says that nothing is lost', async ({ page }) => {
  await openChild(page, { letters: old });
  await expect(card(page)).toContainText('Noch nicht gespielt');
  await expect(card(page)).toContainText('Was Willi früher gelernt hat, ist nicht verloren');
  await expect(button(page, 'Lernstand zurücksetzen')).toBeVisible();
});

test('is reset for everything the child has practised after a confirmation', async ({ page }) => {
  await openChild(page, {
    'letters:upper': progress({ G: [1, 0] }), 'letters:both': progress({ M: [2, 0] }), letters: old,
    'write:free:upper': progress({ G: [1, 0] }), 'write:trace:lower': progress({ G: [1, 0] }),
  });
  await store(page, [{ store: 'profiles', value: child('Mia') }, { store: 'progress', value: old, key: ['Mia', 'letters'] }]);
  await button(page, 'Lernstand zurücksetzen').tap();
  await expect(dialog(page)).toHaveAccessibleName('Ganzen Lernstand von Willi zurücksetzen?');
  await expect(dialog(page)).toHaveAccessibleDescription(/Buchstaben lernen, frei schreiben und nachfahren.*Groß, Klein und Beides.*Statistik.*Bilder und Aufnahmen bleiben/);
  await button(page, 'Abbrechen').tap();
  await expect(bar(page, 'M m')).toBeVisible();
  expect(await read(page, 'progress')).toHaveLength(6);

  await button(page, 'Lernstand zurücksetzen').tap();
  await button(page, 'Alles zurücksetzen').tap();
  await expect(dialog(page)).toHaveCount(0);
  await expect(card(page)).toContainText('Noch nicht gespielt');
  await expect(card(page)).not.toContainText('früher');
  for (const name of ['Buchstaben lernen', 'Buchstaben frei schreiben', 'Buchstaben nachfahren']) {
    await exercise(page, name).check();
    await way(page, 'Groß').check();
    await expect(bars(page)).toHaveCount(0);
  }
  await expect(button(page, 'Lernstand zurücksetzen')).toHaveCount(0);
  // Only that of the other child.
  expect(await read(page, 'progress')).toEqual([old]);
  expect(await profiles(page)).toHaveLength(2);
});

test('can be reset when only writing was practised', async ({ page }) => {
  await openChild(page, { 'write:trace:lower': progress({ G: [1, 0] }) });
  await button(page, 'Lernstand zurücksetzen').tap();
  await button(page, 'Alles zurücksetzen').tap();
  await expect(card(page)).toContainText('Noch nicht gespielt');
  expect(await read(page, 'progress')).toEqual([]);
});

for (const [name, viewport] of Object.entries(sizes)) {
  test.describe(name, () => {
    test.use({ viewport });
    if (name === 'iPhone quer') test.beforeEach(({ page }) => addNotch(page));

    test('hundreds of answers beside a few can be read and tapped', async ({ page }) => {
      const counts = Object.fromEntries(LETTERS.map((letter, i): [string, [number, number]] => [letter, [i % 7, i % 3]]));
      const all = { ...counts, A: [1, 0], M: [888, 777], W: [345, 1] } as Counts;
      await openChild(page, {
        'letters:upper': progress(all, LETTERS), 'letters:both': progress(all, LETTERS),
        'write:free:upper': progress(all, LETTERS), 'write:trace:both': progress(all, LETTERS),
      }, { caseMode: 'upper', active: LETTERS.slice(0, 24) }, 'Maximiliane-Alexandrinaa');
      for (const [practised, choice] of [
        ['Buchstaben frei schreiben', 'Groß'], ['Buchstaben nachfahren', 'Beides'], ['Buchstaben lernen', 'Groß'], ['Buchstaben lernen', 'Beides'],
      ]) {
        await exercise(page, practised).check();
        await way(page, choice).check();
        await expect(bars(page)).toHaveCount(26);
        await expectReadable(page);
        await expectTapSize(targets(page), 48);
        // Every part stays inside of its row, beside the others and large enough to be seen.
        const problems = await bars(page).evaluateAll((rows) => rows.flatMap((node) => {
          const outer = node.getBoundingClientRect();
          const parts = [...node.querySelectorAll('.bar-row__letter, .bar-row__letter svg, .bar-row__right, .answers__right, .answers__wrong, .answers__number')]
            .map((part) => {
              const range = document.createRange();
              range.selectNodeContents(part);
              const { left, right } = /letter|row__right/.test(part.getAttribute('class')!) ? range.getBoundingClientRect() : part.getBoundingClientRect();
              return { part: part.getAttribute('class')!, left, right };
            });
          const inLine = parts.filter(({ part }) => part !== 'icon');
          return [
            ...parts.filter((r) => r.left < outer.left || r.right > outer.right + 0.5).map((r) => `${node.ariaLabel}: ${r.part} sticks out`),
            ...inLine.slice(1).filter((r, i) => r.left < inLine[i].right - 0.5).map((r) => `${node.ariaLabel}: ${r.part} overlaps`),
            ...parts.filter((r) => r.part.startsWith('answers') && r.right - r.left < 4.5).map((r) => `${node.ariaLabel}: ${r.part} is hardly to be seen`),
          ];
        }));
        expect(problems).toEqual([]);
      }
      await bar(page, 'A a').tap();
      await expect(card(page).getByRole('status')).toBeInViewport({ ratio: 1 });
    });
  });
}
