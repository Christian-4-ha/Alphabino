import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { addNotch, child, expectFits, expectTapSize, fakeSounds, fakeVoice, lastChoice, sizes, speechLog, store } from './helpers';
import { button, profiles, read } from './settings-helpers';

test.use({ hasTouch: true, viewport: sizes['iPad quer'] });

const letterCard = (page: Page) => page.getByRole('img', { name: /^Buchstabe / });
const switches = (page: Page) => page.getByRole('button', { name: /^(Groß|Klein)buchstaben$/ });
const NAMES = ['Groß', 'Klein', 'Beides', 'Gemischt'];

async function openMenu(page: Page, children: object[], name = 'Willi'): Promise<void> {
  await page.goto('./');
  await expect(page.getByLabel('Name des Kindes')).toBeVisible();
  await store(page, children.map((value) => ({ store: 'profiles', value })));
  await page.goto('./');
  await button(page, name).tap();
}

async function openChoice(page: Page, over: object = {}): Promise<void> {
  await openMenu(page, [child('Willi', over)]);
  await button(page, 'Buchstaben lernen').tap();
  await expect(button(page, 'Gemischt')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await fakeVoice(page);
  await fakeSounds(page);
  // Always the same tasks.
  await page.addInitScript(() => {
    let seed = 7;
    Math.random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
  });
});

test('a tap on the mode brings four ways of writing, and the last one is marked', async ({ page }) => {
  await openChoice(page, { caseMode: 'lower' });
  await expect(page.locator('.start-card')).toHaveText(NAMES.map((name) => new RegExp(`${name}$`)));
  await expect(lastChoice(page)).toHaveCount(1);
  await expect(lastChoice(page)).toHaveAccessibleName('Klein');
  await expect(letterCard(page)).toHaveCount(0);
});

for (const [name, display] of [['Groß', 'G'], ['Klein', 'g'], ['Beides', 'G g']]) {
  test(`${name} starts the game with one tap and stays the last choice`, async ({ page }) => {
    await openChoice(page, { active: ['G'], caseMode: name === 'Beides' ? 'upper' : 'both' });
    await button(page, name).tap();
    await expect(letterCard(page)).toHaveAccessibleName(`Buchstabe ${display}`);
    await expect(switches(page)).toHaveCount(2);
    await button(page, 'Zum Menü').tap();
    await button(page, 'Buchstaben lernen').tap();
    await expect(lastChoice(page)).toHaveAccessibleName(name);
    await page.goto('./');
    await button(page, 'Willi').tap();
    await button(page, 'Buchstaben lernen').tap();
    await expect(lastChoice(page)).toHaveAccessibleName(name);
  });
}

test('Gemischt shows one form at a time, both in turn, without the switches, and counts for the one shown', async ({ page }) => {
  await openChoice(page, { active: ['Q'] });
  await button(page, 'Gemischt').tap();
  const seen: string[] = [];
  for (let i = 0; i < 6; i++) {
    await expect(letterCard(page)).toHaveAccessibleName(/^Buchstabe [Qq]$/);
    await expect(switches(page)).toHaveCount(0);
    seen.push((await letterCard(page).getAttribute('aria-label'))!.at(-1)!);
    await page.locator('.picks').getByRole('button', { name: 'Qualle', exact: true }).tap();
    await button(page, 'Nächster Buchstabe').tap();
    await expect(page.locator('.pick')).toHaveCount(4);
  }
  expect(new Set(seen)).toEqual(new Set(['Q', 'q']));
  const count = (letter: string) => seen.filter((s) => s === letter).length;
  await expect.poll(async () => (await read<{ taskCount: number }>(page, 'progress')).map((p) => p.taskCount).sort())
    .toEqual([count('Q'), count('q')].sort());
  await button(page, 'Zum Menü').tap();
  await button(page, 'Buchstaben lernen').tap();
  await expect(lastChoice(page)).toHaveAccessibleName('Gemischt');
  // Another choice brings the switches back.
  await button(page, 'Beides').tap();
  await expect(letterCard(page)).toHaveAccessibleName('Buchstabe Q q');
  await expect(switches(page)).toHaveCount(2);
});

test('what the switches in the game show is the last choice afterwards', async ({ page }) => {
  await openChoice(page, { active: ['G'] });
  await button(page, 'Groß').tap();
  await button(page, 'Kleinbuchstaben').tap();
  await expect(letterCard(page)).toHaveAccessibleName('Buchstabe G g');
  await button(page, 'Zum Menü').tap();
  await button(page, 'Buchstaben lernen').tap();
  await expect(lastChoice(page)).toHaveAccessibleName('Beides');
});

test('every child has a last choice of its own', async ({ page }) => {
  await openMenu(page, [child('Mia', { caseMode: 'upper' }), child('Ben', { caseMode: 'upper' })], 'Mia');
  await button(page, 'Buchstaben lernen').tap();
  await button(page, 'Gemischt').tap();
  await expect(letterCard(page)).toBeVisible();
  await button(page, 'Zum Menü').tap();
  await button(page, 'Mia: Kind wechseln').tap();
  await button(page, 'Ben').tap();
  await button(page, 'Buchstaben lernen').tap();
  await expect(lastChoice(page)).toHaveAccessibleName('Groß');
  await page.goto('./');
  await button(page, 'Mia').tap();
  await button(page, 'Buchstaben lernen').tap();
  await expect(lastChoice(page)).toHaveAccessibleName('Gemischt');
  expect(await profiles(page)).toEqual([child('Mia', { caseMode: 'upper', isMixed: true }), child('Ben', { caseMode: 'upper' })]);
});

test('the way back leads to the menu and changes nothing', async ({ page }) => {
  await openChoice(page, { caseMode: 'lower' });
  await button(page, 'Zum Menü').tap();
  await expect(button(page, 'Buchstaben lernen')).toBeVisible();
  expect(await profiles(page)).toEqual([child('Willi', { caseMode: 'lower' })]);
});

test('a choice that cannot be saved starts the game all the same', async ({ page }) => {
  await openChoice(page, { active: ['G'] });
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); };
  });
  await button(page, 'Klein').tap();
  await expect(letterCard(page)).toHaveAccessibleName('Buchstabe g');
});

test('choosing is silent, and so is the first letter', async ({ page }) => {
  await openChoice(page);
  await button(page, 'Groß').tap();
  await expect(letterCard(page)).toBeVisible();
  await page.waitForTimeout(800);
  expect((await speechLog(page)).filter((line) => /^(say|play)/.test(line))).toEqual(['say Buchstaben lernen']);
});

test('a double tap on the mode does not choose as well', async ({ page }) => {
  await openMenu(page, [child('Willi')]);
  const box = (await button(page, 'Buchstaben lernen').boundingBox())!;
  await page.waitForTimeout(500);
  // Not in the middle, where there is a gap between the cards.
  for (let i = 0; i < 2; i++) await page.touchscreen.tap(box.x + box.width / 4, box.y + box.height / 4);
  await page.waitForTimeout(700);
  await expect(button(page, 'Gemischt')).toBeVisible();
});

test('the cards keep still for children who need calm', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openChoice(page);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

for (const [name, viewport] of Object.entries(sizes)) {
  test.describe(name, () => {
    test.use({ viewport });
    if (name === 'iPhone quer') test.beforeEach(({ page }) => addNotch(page));

    test('the cards are large and nothing has to be scrolled', async ({ page }) => {
      await openChoice(page);
      await expectFits(page);
      await expectTapSize(page.getByRole('button'));
      await expectTapSize(page.locator('.start-card'), 120);
      expect((await button(page, 'Zum Menü').boundingBox())!.x).toBeLessThan(100);
      const overflowing = await page.locator('.start-card').evaluateAll((cards) => cards.flatMap((card) => {
        const outer = card.getBoundingClientRect();
        return [...card.children].filter((part) => {
          const r = part.getBoundingClientRect();
          return r.width === 0 || r.top < outer.top || r.bottom > outer.bottom || r.left < outer.left || r.right > outer.right;
        });
      }).length);
      // The mark of the last choice sits on the corner.
      expect(overflowing).toBeLessThanOrEqual(1);
      await button(page, 'Gemischt').tap();
      await expect(letterCard(page)).toBeVisible();
      await expectFits(page);
      await expectTapSize(page.getByRole('button'));
    });
  });
}
