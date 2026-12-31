import { expect, test } from '@playwright/test';
import type { Locator, Page, Route } from '@playwright/test';
import { addNotch, child, expectFits, expectTapSize, fakeSounds, fakeVoice, lettersOf, sizes, speechLog, store } from './helpers';

test.use({ hasTouch: true, viewport: sizes['iPad quer'] });

const letterCard = (page: Page) => page.getByRole('img', { name: /^Buchstabe / });
const picks = (page: Page) => page.locator('.pick');
const pick = (page: Page, word: string) => page.getByRole('button', { name: word, exact: true });
const found = (page: Page) => page.locator('.found img');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const more = (page: Page) => button(page, 'Noch ein Bild');
const next = (page: Page) => button(page, 'Nächster Buchstabe');

const wordsOf = (page: Page) => picks(page).evaluateAll((all) => all.map((node) => node.getAttribute('aria-label')!));

/** What was really to be heard, without cancelling and unlocking: words as they are, bundled sounds like "sound W". */
async function said(page: Page): Promise<string[]> {
  const heard: string[] = [];
  for (const line of await speechLog(page)) {
    if (line.startsWith('say ')) heard.push(line.slice(4));
    if (line.startsWith('play ')) heard.push(`sound ${await lettersOf(page, line.slice(5))}`);
  }
  return heard;
}

/** The last things said are `words`. Speech begins a moment after the tap, because a recording is looked for first. */
const expectSaid = (page: Page, words: string[]) =>
  expect.poll(async () => (await said(page)).slice(-words.length)).toEqual(words);

/** Does not wait for the pictures, which never arrive in some tests. */
const visit = (page: Page) => page.goto('./', { waitUntil: 'domcontentloaded' });

/** Opens the mode for a child whose letters are `active`. */
async function openLetters(page: Page, active: string[], over: object = {}): Promise<void> {
  await visit(page);
  await expect(page.getByLabel('Name des Kindes')).toBeVisible();
  await store(page, [{ store: 'profiles', value: child('Willi', { active, ...over }) }]);
  await enter(page);
}

async function enter(page: Page): Promise<void> {
  await visit(page);
  await button(page, 'Willi').tap();
  await button(page, 'Buchstaben lernen').tap();
  await expect(letterCard(page)).toBeVisible();
}

interface StoredProgress { taskCount: number; states: object; statistics?: object }
/** What is stored for one way of writing, or with an empty one from before version 1.2. */
const progress = (page: Page, way = ':both') => page.evaluate((key) => new Promise<StoredProgress | undefined>((resolve) => {
  const request = indexedDB.open('alphabino');
  request.onsuccess = () => {
    const get = request.result.transaction('progress').objectStore('progress').get(['Willi', key]);
    get.onsuccess = () => { request.result.close(); resolve(get.result); };
  };
}), `letters${way}`);

const capital = (page: Page) => button(page, 'Großbuchstaben');
const small = (page: Page) => button(page, 'Kleinbuchstaben');

/** What is stored for the child. */
const storedChild = (page: Page) => page.evaluate(() => new Promise<{ caseMode: string; name: string }>((resolve) => {
  const request = indexedDB.open('alphabino');
  request.onsuccess = () => {
    const all = request.result.transaction('profiles').objectStore('profiles').getAll();
    all.onsuccess = () => { request.result.close(); resolve(all.result[0]); };
  };
}));

/** The forms to be seen, and whether the switches say the same. */
async function expectForms(page: Page, display: string): Promise<void> {
  await expect(letterCard(page)).toHaveAccessibleName(`Buchstabe ${display}`);
  await expect(capital(page)).toHaveAttribute('aria-pressed', String(/[A-Z]/.test(display)));
  await expect(small(page)).toHaveAttribute('aria-pressed', String(/[a-z]/.test(display)));
}

/** Taps at once, unlike tap(), which waits until the target takes taps. */
async function tapFast(page: Page, target: Locator, times: number): Promise<void> {
  const box = (await target.boundingBox())!;
  for (let i = 0; i < times; i++) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

interface Ink { text: string; left: number; right: number; top: number; bottom: number }
interface Card { width: number; height: number; lines: number[]; glyphs: Ink[] }

/** Everything on the letter card, in CSS px from its upper left corner. */
const readCard = (page: Page): Promise<Card> => letterCard(page).evaluate((card) => {
  // Measured at rest.
  document.getAnimations().forEach((animation) => animation.finish());
  const outer = card.getBoundingClientRect();
  const context = document.createElement('canvas').getContext('2d')!;
  const glyphs = [...card.querySelectorAll<SVGGraphicsElement>('.glyph')].map((node) => {
    if (node.tagName !== 'text') {
      const r = node.getBoundingClientRect();
      return { text: node.dataset.letter!, left: r.left - outer.left, right: r.right - outer.left, top: r.top - outer.top, bottom: r.bottom - outer.top };
    }
    // The real ink: the box of an SVG text is that of its font.
    const style = getComputedStyle(node);
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const ink = context.measureText(node.textContent!);
    const m = node.getScreenCTM()!;
    const x = m.e + Number(node.getAttribute('x')) * m.a - outer.left;
    const y = m.f - outer.top;
    return {
      text: node.textContent!,
      left: x - ink.actualBoundingBoxLeft * m.a,
      right: x + ink.actualBoundingBoxRight * m.a,
      top: y - ink.actualBoundingBoxAscent * m.d,
      bottom: y + ink.actualBoundingBoxDescent * m.d,
    };
  });
  const lines = [...card.querySelectorAll('line')].map((line) => {
    const r = line.getBoundingClientRect();
    return r.top + r.height / 2 - outer.top;
  });
  return { width: outer.width, height: outer.height, lines, glyphs };
});

/** Longer than any transition of the mode. */
const settled = (page: Page) => page.waitForTimeout(1300);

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

test('shows a letter with four pictures and does not say it', async ({ page }) => {
  await openLetters(page, ['W'], { caseMode: 'both' });
  await expect(letterCard(page)).toHaveAccessibleName('Buchstabe W w');
  await expect(picks(page)).toHaveCount(4);
  await expect(pick(page, 'Wal')).toBeVisible();
  await expect(more(page)).toBeHidden();
  await expect(next(page)).toBeHidden();
  expect(await page.locator('.pick img').evaluateAll((all) => all.every((img) => (img as HTMLImageElement).naturalWidth > 0))).toBe(true);
  // Hearing the letter would give the answer away.
  await settled(page);
  expect(await said(page)).toEqual(['Buchstaben lernen']);
});

test('no task makes a sound by itself', async ({ page }) => {
  await openLetters(page, ['W', 'M']);
  for (let i = 0; i < 3; i++) {
    const word = (await wordsOf(page)).includes('Wal') ? 'Wal' : 'Maus';
    await pick(page, word).tap();
    await expectSaid(page, [word]);
    const count = (await said(page)).length;
    await next(page).tap();
    await expect(pick(page, word === 'Wal' ? 'Maus' : 'Wal')).toBeVisible();
    await settled(page);
    expect((await said(page)).slice(count)).toEqual([]);
  }
});

test('a wrong picture wiggles, says its name and leaves the task open', async ({ page }) => {
  await openLetters(page, ['W']);
  const wrong = (await wordsOf(page)).find((word) => word !== 'Wal')!;
  await pick(page, wrong).tap();
  expect(await pick(page, wrong).evaluate((node) => node.getAnimations().length)).toBeGreaterThan(0);
  await expectSaid(page, [wrong]);
  await expect(picks(page)).toHaveCount(4);
  await expect(next(page)).toBeHidden();
  expect(await progress(page)).toBeUndefined();
  // Still there to be tapped again.
  await settled(page);
  await pick(page, wrong).tap();
  await expectSaid(page, [wrong, wrong]);

  await pick(page, 'Wal').tap();
  await expect(next(page)).toBeVisible();
  await expect.poll(() => progress(page)).toMatchObject({ taskCount: 1, missesInRow: 1, states: { W: { stage: 0 } } });
});

test('the right picture grows and brings the arrow and the next letter', async ({ page }) => {
  await openLetters(page, ['W', 'M']);
  const letter = (await wordsOf(page)).includes('Wal') ? 'W' : 'M';
  const word = letter === 'W' ? 'Wal' : 'Maus';
  const small = (await pick(page, word).boundingBox())!;
  await pick(page, word).tap();
  await expect(found(page)).toHaveAccessibleName(word);
  await expect(picks(page).first()).toBeHidden();
  await settled(page);
  expect((await page.locator('.found').boundingBox())!.width).toBeGreaterThan(small.width * 1.9);
  await expectSaid(page, [word]);
  await expect.poll(() => progress(page)).toMatchObject({ taskCount: 1, states: { [letter]: { stage: 1 } } });

  await button(page, 'Wort anhören').tap();
  await expectSaid(page, [word, word]);

  await next(page).tap();
  const other = letter === 'W' ? 'Maus' : 'Wal';
  await expect(pick(page, other)).toBeVisible();
  await expect(next(page)).toBeHidden();
  await expect(more(page)).toBeHidden();
});

test('the solved picture says its word again', async ({ page }) => {
  await openLetters(page, ['W']);
  await pick(page, 'Wal').tap();
  await expectSaid(page, ['Wal']);
  await button(page, 'Wal anhören').tap();
  await expectSaid(page, ['Wal', 'Wal']);
  await more(page).tap();
  await expectSaid(page, ['Wolf']);
  await expect(button(page, 'Wal anhören')).toHaveCount(0);
  await button(page, 'Wolf anhören').tap();
  await expectSaid(page, ['Wolf', 'Wolf']);
  expect((await progress(page))?.taskCount).toBe(1);
  await next(page).tap();
  await expect(picks(page)).toHaveCount(4);
  await expect(page.getByRole('button', { name: /^Wo?[a-z]+ anhören$/ })).toHaveCount(0);
});

test('the arrow goes through all pictures of the letter and starts again', async ({ page }) => {
  await openLetters(page, ['W']);
  await pick(page, 'Wal').tap();
  for (const word of ['Wolf', 'Wolke', 'Wurm', 'Wal', 'Wolf']) {
    await more(page).tap();
    await expect(found(page)).toHaveAccessibleName(word);
    await expectSaid(page, [word]);
  }
  await button(page, 'Wort anhören').tap();
  await expectSaid(page, ['Wolf']);
  expect((await progress(page))?.taskCount).toBe(1);
});

test('a letter with a single picture has no arrow', async ({ page }) => {
  await openLetters(page, ['Q']);
  await pick(page, 'Qualle').tap();
  await expect(next(page)).toBeVisible();
  await expect(more(page)).toBeHidden();
});

test('the left speaker says the letter, before and after the solution', async ({ page }) => {
  await openLetters(page, ['W'], { caseMode: 'lower' });
  await expect(letterCard(page)).toHaveAccessibleName('Buchstabe w');
  await button(page, 'Buchstaben anhören').tap();
  await expectSaid(page, ['Buchstaben lernen', 'sound W']);
  await letterCard(page).tap();
  await expectSaid(page, ['sound W', 'sound W']);
  await pick(page, 'Wal').tap();
  await expectSaid(page, ['Wal']);
  await button(page, 'Buchstaben anhören').tap();
  await expectSaid(page, ['Wal', 'sound W']);
});

test('a letter whose sound cannot be played is said by its name', async ({ page }) => {
  await fakeSounds(page, { fail: true });
  await openLetters(page, ['W']);
  await button(page, 'Buchstaben anhören').tap();
  await expectSaid(page, ['Buchstaben lernen', 'sound W', 'W']);
});

test('the sounds are there before they are needed, and are not fetched again', async ({ page }) => {
  const fetched: string[] = [];
  page.on('request', (request) => { if (request.url().includes('/sounds/')) fetched.push(request.url()); });
  await openLetters(page, ['W']);
  await expect.poll(() => new Set(fetched).size).toBe(26);
  await button(page, 'Buchstaben anhören').tap();
  await expectSaid(page, ['sound W']);
  expect(fetched).toHaveLength(26);
});

test.describe('the switches for capital and small letters', () => {
  test('change the letter at once, but neither the task nor the progress, and without a sound', async ({ page }) => {
    await openLetters(page, ['W']);
    await expectForms(page, 'W w');
    const words = await wordsOf(page);
    await settled(page);
    const before = await said(page);
    await capital(page).tap();
    await expectForms(page, 'w');
    await capital(page).tap();
    await expectForms(page, 'W w');
    await small(page).tap();
    await expectForms(page, 'W');
    expect(await wordsOf(page)).toEqual(words);
    expect(await progress(page)).toBeUndefined();
    await settled(page);
    expect(await said(page)).toEqual(before);
  });

  test('work after the solution and hold for the next letters', async ({ page }) => {
    await openLetters(page, ['W', 'M']);
    const isW = (await wordsOf(page)).includes('Wal');
    await pick(page, isW ? 'Wal' : 'Maus').tap();
    await capital(page).tap();
    await expectForms(page, isW ? 'w' : 'm');
    await expect(found(page)).toBeVisible();
    await expect.poll(async () => (await progress(page))?.taskCount).toBe(1);
    await next(page).tap();
    await expect(picks(page)).toHaveCount(4);
    await expectForms(page, isW ? 'm' : 'w');
    expect((await progress(page))?.taskCount).toBe(1);
  });

  for (const [caseMode, only, display] of [['upper', 'Großbuchstaben', 'W'], ['lower', 'Kleinbuchstaben', 'w']]) {
    test(`leave the only one on, which wiggles: ${only}`, async ({ page }) => {
      await openLetters(page, ['W'], { caseMode });
      await settled(page);
      // Looked at in the same moment, because it is soon over.
      expect(await button(page, only).evaluate((node: HTMLElement) => { node.click(); return node.className; })).toContain('is-wiggling');
      await expect(button(page, only)).not.toHaveClass(/is-wiggling/);
      await expectForms(page, display);
      await tapFast(page, button(page, only), 3);
      await expectForms(page, display);
      expect((await storedChild(page)).caseMode).toBe(caseMode);
    });
  }

  test('count a double tap once', async ({ page }) => {
    await openLetters(page, ['W']);
    await settled(page);
    await tapFast(page, capital(page), 2);
    await settled(page);
    await expectForms(page, 'w');
    expect((await storedChild(page)).caseMode).toBe('lower');
    await tapFast(page, capital(page), 3);
    await settled(page);
    await expectForms(page, 'W w');
    await expect.poll(async () => (await storedChild(page)).caseMode).toBe('both');
  });

  for (const gap of [0, 150, 300, 400]) {
    test(`react at once one after the other, ${gap} ms apart`, async ({ page }) => {
      await openLetters(page, ['W'], { caseMode: 'upper' });
      await settled(page);
      const [first, second] = [(await small(page).boundingBox())!, (await capital(page).boundingBox())!];
      const tap = (box: typeof first) => page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await tap(first);
      await page.waitForTimeout(gap);
      await tap(second);
      await expectForms(page, 'w');
      await settled(page);
      await expectForms(page, 'w');
      await expect.poll(async () => (await storedChild(page)).caseMode).toBe('lower');
    });
  }

  test('do not keep the pictures and speakers waiting', async ({ page }) => {
    await openLetters(page, ['W']);
    await settled(page);
    const [form, speaker, picture] = await Promise.all(
      [small(page), button(page, 'Buchstaben anhören'), pick(page, 'Wal')].map(async (target) => (await target.boundingBox())!),
    );
    const tap = (box: typeof form) => page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await tap(form);
    await tap(speaker);
    await expectSaid(page, ['sound W']);
    await settled(page);
    await tap(form);
    await tap(picture);
    await expect(found(page)).toBeVisible();
    await expectForms(page, 'W w');
    await expect.poll(async () => (await progress(page))?.taskCount).toBe(1);
  });

  test('store the last of two quick changes, also when the child leaves right after', async ({ page }) => {
    await openLetters(page, ['W'], { caseMode: 'upper' });
    await settled(page);
    await page.evaluate(() => {
      for (const name of ['Kleinbuchstaben', 'Großbuchstaben', 'Zum Menü']) {
        document.querySelector<HTMLElement>(`button[aria-label="${name}"]`)!.click();
      }
    });
    await expect(button(page, 'Buchstaben lernen')).toBeVisible();
    await expect.poll(async () => (await storedChild(page)).caseMode).toBe('lower');
    await settled(page);
    expect((await storedChild(page)).caseMode).toBe('lower');
    await button(page, 'Buchstaben lernen').tap();
    await expectForms(page, 'w');
    await enter(page);
    await expectForms(page, 'w');
  });

  test('keep the naming of the pictures going', async ({ page }) => {
    await openLetters(page, ['W']);
    const words = await wordsOf(page);
    await button(page, 'Bilder anhören').tap();
    await small(page).tap();
    await expectForms(page, 'W');
    await expectSaid(page, words);
  });

  test('are remembered at once in the menu and after a restart, also when leaving quickly', async ({ page }) => {
    await openLetters(page, ['W']);
    await settled(page);
    await page.evaluate(() => {
      const tap = (name: string) => document.querySelector<HTMLElement>(`button[aria-label="${name}"]`)!.click();
      tap('Großbuchstaben');
      tap('Zum Menü');
    });
    await button(page, 'Buchstaben lernen').tap();
    await expectForms(page, 'w');
    await enter(page);
    await expectForms(page, 'w');
  });

  test('change nothing else that was stored meanwhile', async ({ page }) => {
    await openLetters(page, ['W']);
    await store(page, [{ store: 'profiles', value: child('Willi', { active: ['W'], name: 'Frieda', avatar: 'uhu' }), key: 1 }]);
    await capital(page).tap();
    await expect.poll(() => storedChild(page)).toEqual(child('Willi', { active: ['W'], name: 'Frieda', avatar: 'uhu', caseMode: 'lower' }));
  });

  test('that cannot be saved work all the same', async ({ page }) => {
    await openLetters(page, ['W']);
    await page.evaluate(() => {
      IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); };
    });
    await capital(page).tap();
    await expectForms(page, 'w');
    await button(page, 'Zum Menü').tap();
    await button(page, 'Buchstaben lernen').tap();
    await expectForms(page, 'w');
  });

  test('are both on for a child of version 1.0 with the mixed way of writing', async ({ page }) => {
    await openLetters(page, ['W'], { caseMode: 'mixed' });
    await expectForms(page, 'W w');
    await small(page).tap();
    await expectForms(page, 'W');
    await expect.poll(async () => (await storedChild(page)).caseMode).toBe('upper');
  });
});

test.describe('naming the pictures', () => {
  const named = '.pick.is-named';

  test('says all four in turn and highlights each', async ({ page }) => {
    await openLetters(page, ['W']);
    const words = await wordsOf(page);
    await button(page, 'Bilder anhören').tap();
    for (const word of words) await expect(page.locator(named)).toHaveAccessibleName(word);
    await expect(page.locator(named)).toHaveCount(0);
    await expectSaid(page, words);
  });

  const wrongWord = async (page: Page) => (await wordsOf(page)).filter((w) => w !== 'Wal').at(-1)!;
  for (const [what, tapAndExpect] of Object.entries({
    'a wrong picture': async (page: Page) => {
      const word = await wrongWord(page);
      await pick(page, word).tap();
      return [word];
    },
    'the right picture': async (page: Page) => {
      await pick(page, 'Wal').tap();
      return ['Wal'];
    },
    'the other speaker': async (page: Page) => {
      await button(page, 'Buchstaben anhören').tap();
      return ['sound W'];
    },
    'the way to the menu': async (page: Page) => {
      await button(page, 'Zum Menü').tap();
      return [];
    },
  })) {
    test(`ends at once with ${what}`, async ({ page }) => {
      await openLetters(page, ['W']);
      const first = (await wordsOf(page))[0];
      await button(page, 'Bilder anhören').tap();
      await expectSaid(page, [first]);
      const count = (await said(page)).length;
      const expected = await tapAndExpect(page);
      await expect(page.locator(named)).toHaveCount(0);
      await settled(page);
      expect((await said(page)).slice(count)).toEqual(expected);
    });
  }
});

test.describe('fast taps', () => {
  test('on the right picture count once and do not reach the buttons that appear', async ({ page }) => {
    await openLetters(page, ['W', 'M']);
    const word = (await wordsOf(page)).includes('Wal') ? 'Wal' : 'Maus';
    await settled(page);
    await tapFast(page, pick(page, word), 3);
    await settled(page);
    await expect(found(page)).toHaveAccessibleName(word);
    expect((await said(page)).filter((w) => w === word)).toHaveLength(1);
    expect((await progress(page))?.taskCount).toBe(1);
  });

  test('on the next letter skip no task and touch no picture', async ({ page }) => {
    await openLetters(page, ['W', 'M']);
    const letter = (await wordsOf(page)).includes('Wal') ? 'W' : 'M';
    await pick(page, letter === 'W' ? 'Wal' : 'Maus').tap();
    await settled(page);
    const before = (await said(page)).length;
    await tapFast(page, next(page), 3);
    await settled(page);
    expect((await said(page)).slice(before)).toEqual([]);
    await expect(picks(page)).toHaveCount(4);
  });

  test('on the arrow show one more picture', async ({ page }) => {
    await openLetters(page, ['W']);
    await pick(page, 'Wal').tap();
    await settled(page);
    await tapFast(page, more(page), 2);
    await settled(page);
    await expect(found(page)).toHaveAccessibleName('Wolf');
  });
});

test('every one of many quick answers is counted', async ({ page }) => {
  await openLetters(page, ['W', 'M']);
  for (let i = 0; i < 6; i++) {
    const word = (await wordsOf(page)).includes('Wal') ? 'Wal' : 'Maus';
    await pick(page, word).tap();
    await next(page).tap();
    await expect(pick(page, word === 'Wal' ? 'Maus' : 'Wal')).toBeVisible();
  }
  await expect.poll(async () => (await progress(page))?.taskCount).toBe(6);
  // Both letters were right in turn, so none was lost or counted twice.
  expect(await progress(page)).toMatchObject({ states: { W: { stage: 3 }, M: { stage: 3 } } });
});

test('never waits for the voice', async ({ page }) => {
  await fakeVoice(page, 60_000);
  await openLetters(page, ['W', 'M']);
  const letter = (await wordsOf(page)).includes('Wal') ? 'W' : 'M';
  await pick(page, letter === 'W' ? 'Wal' : 'Maus').tap({ timeout: 1500 });
  await next(page).tap({ timeout: 1500 });
  await expect(pick(page, letter === 'W' ? 'Maus' : 'Wal')).toBeVisible({ timeout: 1500 });
});

test('the next pictures are visible at once', async ({ page }) => {
  await openLetters(page, ['W', 'M']);
  await pick(page, (await wordsOf(page)).includes('Wal') ? 'Wal' : 'Maus').tap();
  await settled(page);
  const visibility = await page.evaluate(async () => {
    const old = document.querySelector('.pick');
    document.querySelector<HTMLElement>('.tool--next')!.click();
    while (document.querySelector('.pick') === old) await new Promise(requestAnimationFrame);
    return getComputedStyle(document.querySelector('.pick')!).visibility;
  });
  expect(visibility).toBe('visible');
});

test.describe('when loading hangs', () => {
  for (const [what, handle] of Object.entries({
    'never loads': () => {},
    'cannot be loaded': (route: Route) => route.abort(),
  })) {
    test(`a picture that ${what} can be tapped all the same, and shows no text`, async ({ page }) => {
      await page.route('**/pictures/wal.svg', handle);
      await openLetters(page, ['W']);
      const box = pick(page, 'Wal');
      await expectTapSize(box);
      await expect(box.locator('img')).toHaveAttribute('alt', '');
      await box.tap();
      await expectSaid(page, ['Wal']);
      await expect(found(page)).toHaveAttribute('alt', '');
      await next(page).tap();
      await expect(box).toBeVisible();
    });
  }

  test('pictures hold up the next letter only for a moment', async ({ page }) => {
    await page.route('**/pictures/**', () => {});
    await openLetters(page, ['W', 'M']);
    const isW = (await wordsOf(page)).includes('Wal');
    await pick(page, isW ? 'Wal' : 'Maus').tap();
    await settled(page);
    await next(page).tap();
    await expect(pick(page, isW ? 'Maus' : 'Wal')).toBeVisible({ timeout: 1200 });
  });

  test('the font does not keep the letter away', async ({ page }) => {
    await page.addInitScript(() => { FontFaceSet.prototype.load = () => new Promise(() => {}); });
    await openLetters(page, ['W']);
    await expect(pick(page, 'Wal')).toBeVisible();
  });
});

test('a tap while the name of the mode is spoken is not talked over', async ({ page }) => {
  await fakeVoice(page, 4500);
  await openLetters(page, ['W']);
  const wrong = (await wordsOf(page)).find((word) => word !== 'Wal')!;
  await pick(page, wrong).tap();
  await settled(page);
  expect(await said(page)).toEqual(['Buchstaben lernen', wrong]);
});

test('leaving while the name of the mode is spoken keeps the menu quiet', async ({ page }) => {
  await fakeVoice(page, 4500);
  await openLetters(page, ['W']);
  await button(page, 'Zum Menü').tap();
  await settled(page);
  expect(await said(page)).toEqual(['Buchstaben lernen']);
});

test('the progress survives a reload and goes on', async ({ page }) => {
  await openLetters(page, ['W']);
  await pick(page, 'Wal').tap();
  await expect.poll(async () => (await progress(page))?.taskCount).toBe(1);
  await enter(page);
  await pick(page, 'Wal').tap();
  await expect.poll(() => progress(page)).toMatchObject({ taskCount: 2, states: { W: { stage: 2 } } });
});

test('progress of version 1.1 goes on in the way of writing to be seen, and is still there for the others', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 31, 18, 0));
  const old = { states: { W: { stage: 3, lastSeen: 8 } }, introduced: ['W'], taskCount: 8, missesInRow: 0, recent: ['W'] };
  await visit(page);
  await expect(page.getByLabel('Name des Kindes')).toBeVisible();
  await store(page, [
    { store: 'profiles', value: child('Willi', { active: ['W'] }) }, { store: 'progress', value: old, key: ['Willi', 'letters'] },
  ]);
  await enter(page);
  await pick(page, 'Wal').tap();
  await expect.poll(() => progress(page)).toMatchObject({
    taskCount: 9, states: { W: { stage: 4 } }, statistics: { days: { '2026-12-31': { W: [1, 0] } } },
  });
  await next(page).tap();
  // The first try decides, and how the letter was to be seen then.
  await capital(page).tap();
  await expectForms(page, 'w');
  await pick(page, (await wordsOf(page)).find((word) => word !== 'Wal')!).tap();
  await settled(page);
  await capital(page).tap();
  await expectForms(page, 'W w');
  await pick(page, 'Wal').tap();
  await expect.poll(() => progress(page, ':lower')).toMatchObject({
    taskCount: 9, states: { W: { stage: 2 } }, statistics: { days: { '2026-12-31': { W: [0, 1] } } },
  });
  expect(await progress(page)).toMatchObject({ taskCount: 9 });
  expect(await progress(page, ':upper')).toBeUndefined();
  expect(await progress(page, '')).toEqual(old);
});

test('a task that is left or reloaded before it is solved does not count', async ({ page }) => {
  await openLetters(page, ['W']);
  const wrong = async () => pick(page, (await wordsOf(page)).find((word) => word !== 'Wal')!).tap();
  await wrong();
  await button(page, 'Zum Menü').tap();
  await button(page, 'Buchstaben lernen').tap();
  await settled(page);
  await wrong();
  await enter(page);
  await pick(page, 'Wal').tap();
  // Left at once: what is solved counts.
  await button(page, 'Zum Menü').tap();
  await expect.poll(() => progress(page)).toMatchObject({ taskCount: 1, missesInRow: 0, states: { W: { stage: 1 } } });
});

test('goes on when parents have chosen other letters', async ({ page }) => {
  await openLetters(page, ['W']);
  await pick(page, 'Wal').tap();
  await expect.poll(async () => (await progress(page))?.taskCount).toBe(1);
  await store(page, [{ store: 'profiles', value: child('Willi', { active: ['Q'] }), key: 1 }]);
  await enter(page);
  await pick(page, 'Qualle').tap();
  await expect.poll(() => progress(page)).toMatchObject({ taskCount: 2, introduced: ['W', 'Q'] });
});

test('a failed save does not stop the child', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await openLetters(page, ['W']);
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); };
  });
  await pick(page, 'Wal').tap();
  await next(page).tap();
  await expect(pick(page, 'Wal')).toBeVisible();
  expect(errors.join()).toContain('QuotaExceededError');
});

test('an answer that could not be saved is saved with the next one', async ({ page }) => {
  await openLetters(page, ['W']);
  await page.evaluate(() => {
    const { put } = IDBObjectStore.prototype;
    IDBObjectStore.prototype.put = () => {
      IDBObjectStore.prototype.put = put;
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await pick(page, 'Wal').tap();
  await next(page).tap();
  expect(await progress(page)).toBeUndefined();
  await pick(page, 'Wal').tap();
  await expect.poll(() => progress(page)).toMatchObject({ taskCount: 2, states: { W: { stage: 2 } } });
});

test('a storage that cannot be read shows parents a message, and the progress stays untouched', async ({ page }) => {
  await openLetters(page, ['W']);
  await button(page, 'Zum Menü').tap();
  await page.evaluate(() => {
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (key) {
      if (this.name === 'progress') throw new DOMException('broken', 'UnknownError');
      return get.call(this, key);
    };
  });
  await button(page, 'Buchstaben lernen').tap();
  await expect(page.getByRole('alert')).toContainText('gespeicherten Daten');
  await expectFits(page);
  await page.setViewportSize(sizes['kleines iPhone quer']);
  await expectFits(page);
  expect((await button(page, 'Zum Menü').boundingBox())!.x).toBeLessThan(100);
  await button(page, 'Zum Menü').tap();
  await expect(button(page, 'Buchstaben lernen')).toBeVisible();
});

test.describe('own photos', () => {
  /** Stores a photo for W as the standard picture; `broken` files are no image at all. */
  async function addPhoto(page: Page, id: string, word: string, [width, height]: [number, number], broken = false): Promise<void> {
    await page.evaluate(async (photo) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: photo.width, height: photo.height });
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#5b8c5a';
      context.fillRect(0, 0, photo.width, photo.height);
      context.fillStyle = '#f0c8a0';
      context.arc(photo.width / 2, photo.height * 0.4, Math.min(photo.width, photo.height) * 0.3, 0, 7);
      context.fill();
      const blob = await new Promise<Blob>((resolve) => { canvas.toBlob((b) => resolve(b!), 'image/jpeg'); });
      const bytes = photo.broken ? new ArrayBuffer(50) : await blob.arrayBuffer();
      const db = await new Promise<IDBDatabase>((resolve) => {
        const request = indexedDB.open('alphabino');
        request.onsuccess = () => resolve(request.result);
      });
      const tx = db.transaction(['media', 'ownPictures', 'settings'], 'readwrite');
      tx.objectStore('media').put({ bytes, mime: 'image/jpeg' }, photo.id);
      tx.objectStore('ownPictures').put({ id: photo.id, letter: 'W', word: photo.word, image: { mediaId: photo.id } });
      tx.objectStore('settings').put({ letterAudio: 'sound', standards: { W: photo.id }, hidden: [] }, 'settings');
      await new Promise((resolve) => { tx.oncomplete = resolve; });
      db.close();
    }, { id, word, width, height, broken });
  }

  test('fill their box whatever their shape', async ({ page }) => {
    await openLetters(page, ['W']);
    for (const [index, size] of ([[300, 1200], [1200, 300]] as [number, number][]).entries()) {
      await addPhoto(page, `own:${index}`, `Opa Willi ${index}`, size);
      await enter(page);
      const box = pick(page, `Opa Willi ${index}`);
      const [outer, inner] = [(await box.boundingBox())!, (await box.locator('img').boundingBox())!];
      expect(inner.width).toBeLessThanOrEqual(outer.width);
      expect(inner.height).toBeLessThanOrEqual(outer.height);
      expect(inner.width).toBeGreaterThan(outer.width * 0.85);
      await expect(box.locator('img')).toHaveCSS('object-fit', 'cover');
      await expectFits(page);
      await box.tap();
      await expect(found(page)).toHaveAccessibleName(`Opa Willi ${index}`);
      await settled(page);
      await expectFits(page);
    }
  });

  test('of which there are many do not keep a slow device from starting', async ({ page }) => {
    await openLetters(page, ['W']);
    await addPhoto(page, 'own:0', 'Opa Willi', [40, 40]);
    // Three more for every letter, one of them its standard.
    await page.evaluate(() => new Promise<void>((resolve) => {
      const request = indexedDB.open('alphabino');
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction(['media', 'ownPictures', 'settings'], 'readwrite');
        const media = tx.objectStore('media').get('own:0');
        media.onsuccess = () => {
          const standards: Record<string, string> = {};
          for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
            for (const n of [1, 2, 3]) {
              const id = `own:${letter}${n}`;
              tx.objectStore('media').put(media.result, id);
              tx.objectStore('ownPictures').put({ id, letter, word: `${letter}${n}`, image: { mediaId: id } });
              standards[letter] = id;
            }
          }
          tx.objectStore('settings').put({ letterAudio: 'sound', standards, hidden: [] }, 'settings');
        };
        tx.oncomplete = () => { db.close(); resolve(); };
      };
    }));
    await page.addInitScript(() => {
      const get = IDBObjectStore.prototype.get;
      IDBObjectStore.prototype.get = function (key) {
        // Reading a photo keeps this device busy.
        if (this.name === 'media') for (const end = performance.now() + 100; performance.now() < end;);
        return get.call(this, key);
      };
    });
    await visit(page);
    await button(page, 'Willi').tap();
    await button(page, 'Buchstaben lernen').tap();
    await expect(letterCard(page)).toBeVisible({ timeout: 4_000 });
    await expect(pick(page, 'W3')).toBeVisible();
    expect(await page.locator('.pick img').evaluateAll((all) => all.every((img) => (img as HTMLImageElement).naturalWidth > 0))).toBe(true);
    await pick(page, 'W3').tap();
    await more(page).tap();
    await expect(found(page)).toHaveAccessibleName('Wal');
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('that cannot be shown make way for the usual picture', async ({ page }) => {
    await openLetters(page, ['W']);
    await addPhoto(page, 'own:broken', 'Opa Willi', [10, 10], true);
    await enter(page);
    await pick(page, 'Wal').tap();
    for (const word of ['Wolf', 'Wolke', 'Wurm', 'Wal']) {
      await more(page).tap();
      await expect(found(page)).toHaveAccessibleName(word);
    }
  });
});

test('nothing moves for children who need calm', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openLetters(page, ['W']);
  const moving = () => page.evaluate(() => document.getAnimations().length);
  await pick(page, (await wordsOf(page)).find((word) => word !== 'Wal')!).tap();
  expect(await moving()).toBe(0);
  await pick(page, 'Wal').tap();
  expect(await moving()).toBe(0);
  await expect(next(page)).toBeVisible();
});

for (const [name, viewport] of Object.entries(sizes)) {
  test.describe(name, () => {
    test.use({ viewport });

    if (name === 'iPhone quer') test.beforeEach(({ page }) => addNotch(page));

    test('everything fits, and every button is big enough', async ({ page }) => {
      await openLetters(page, ['W'], { caseMode: 'both' });
      await settled(page);
      await expectFits(page);
      await expectTapSize(page.getByRole('button'));
      await pick(page, 'Wal').tap();
      await settled(page);
      await expectFits(page);
      await expectTapSize(page.getByRole('button'));
    });

    test('every letter sits on the writing lines, in one size and not cut off', async ({ page }) => {
      test.slow();
      await openLetters(page, ['W']);
      /** What is on the card for each letter, in CSS px from its upper left corner. */
      const seen: Record<string, Card> = {};
      // The other sizes only show the same on another scale.
      for (const capitalLetter of name === 'iPad quer' ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : 'CGJLMQW') {
        await store(page, [{ store: 'profiles', value: child('Willi', { active: [capitalLetter] }), key: 1 }]);
        await enter(page);
        const card = await readCard(page);
        expect(card.glyphs.map((g) => g.text).join('')).toBe(`${capitalLetter}${capitalLetter.toLowerCase()}`);
        seen[capitalLetter] = card;
      }
      const { width, height, lines } = seen.C;
      expect(lines).toHaveLength(4);
      const [ascender, middle, base, descender] = lines;
      expect(ascender).toBeLessThan(middle);
      expect(middle).toBeLessThan(base);
      expect(base).toBeLessThan(descender);
      const unit = base - ascender;
      const near = (a: number, b: number, what: string) => expect(Math.abs(a - b), what).toBeLessThan(unit * 0.04);
      for (const [letter, card] of Object.entries(seen)) {
        // The lines never move, so all letters have the same scale.
        expect(card.lines.map(Math.round), letter).toEqual(lines.map(Math.round));
        const [big, little] = card.glyphs;
        for (const { text, left, right, top, bottom } of card.glyphs) {
          for (const space of [left, width - right, top, height - bottom]) expect(space, text).toBeGreaterThan(5);
          if (!/[gjpqyQ]/.test(text)) near(bottom, base, `${text} stands on the base line`);
        }
        if (/[bdfhkl]/.test(little.text)) near(little.top, ascender, `${little.text} reaches the top`);
        if (/[acegmnopqrsuvwxyz]/.test(little.text)) near(little.top, middle, `${little.text} reaches the middle`);
        if (/[gjpqy]/.test(little.text)) near(little.bottom, descender, `${little.text} hangs below`);
        // Clearly, because form alone does not tell C from c.
        if (/[acegmnopqrsuvwxyz]/.test(little.text)) expect(little.top - big.top, little.text).toBeGreaterThan(unit * 0.2);
        // The two stand apart, but as a pair in the middle.
        expect(little.left - big.right, letter).toBeGreaterThan(unit * 0.12);
        near(big.left, width - little.right, `${letter} is in the middle`);
      }
    });

    test('a letter keeps its size when the other one goes', async ({ page }) => {
      await openLetters(page, ['C']);
      const [big, little] = (await readCard(page)).glyphs;
      const heightOf = (g: Ink) => Math.round(g.bottom - g.top);
      await capital(page).tap();
      await expectForms(page, 'c');
      await settled(page);
      const { glyphs: [alone], width } = await readCard(page);
      expect([heightOf(alone), Math.round(alone.top)]).toEqual([heightOf(little), Math.round(little.top)]);
      expect(Math.abs(alone.left - (width - alone.right))).toBeLessThan(2);
      await capital(page).tap();
      await small(page).tap();
      await expectForms(page, 'C');
      await settled(page);
      const [capitalAlone] = (await readCard(page)).glyphs;
      expect([heightOf(capitalAlone), Math.round(capitalAlone.top)]).toEqual([heightOf(big), Math.round(big.top)]);
    });
  });
}

test('a small l has a foot to the right, unlike a capital I', async ({ page }) => {
  await openLetters(page, ['L'], { caseMode: 'lower' });
  await settled(page);
  // Real pixels: how much ink there is in the upper and in the lower part of the letter, and where.
  const { glyphs: [l] } = await readCard(page);
  const shape = await letterCard(page).locator('.glyph').evaluate((node) => {
    const path = node as SVGPathElement;
    const box = path.getBBox();
    const rowAt = (part: number) => {
      const xs: number[] = [];
      for (let i = 0; i <= 100; i++) {
        const point = new DOMPoint(box.x + (box.width * i) / 100, box.y + box.height * part);
        if (path.isPointInFill(point)) xs.push(i);
      }
      return [Math.min(...xs), Math.max(...xs)];
    };
    return { tagName: node.tagName, top: rowAt(0.98), bottom: rowAt(0.1) };
  });
  expect(l.text).toBe('l');
  expect(shape.tagName).toBe('path');
  // The font counts upwards. The stem is on the left, the foot reaches to the right end.
  expect(shape.top[1]).toBeLessThan(55);
  expect(shape.bottom[1]).toBeGreaterThan(95);
  expect(shape.bottom[0]).toBeGreaterThan(0);
});
