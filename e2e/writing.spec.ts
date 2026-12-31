import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { addNotch, child, expectFits, expectTapSize, fakeSounds, fakeVoice, lastChoice, lettersOf, sizes, speechLog, store } from './helpers';
import { button, profiles } from './settings-helpers';
import { hasInkAt, inkAmount, moved, openWriting, send, startWriting, strokesOf, write } from './writing-helpers';
import type { PointerStep, Stroke } from './writing-helpers';

test.use({ hasTouch: true, viewport: sizes['iPad quer'] });

const model = (page: Page) => page.getByRole('button', { name: /^Buchstabe .* anhören$/ });
const finish = (page: Page) => button(page, 'Fertig');
const next = (page: Page) => button(page, 'Nächster Buchstabe');
const dashes = (page: Page) => page.locator('.field .dashes');

/** Longer than the longest pause the app waits for. */
const LONG = 2_300;

interface Stored { taskCount: number; missesInRow: number; states: Record<string, { stage: number }> }
/** All progress there is, like "Willi write:free:upper". */
const progress = (page: Page) => page.evaluate(() => new Promise<Record<string, Stored>>((resolve) => {
  const request = indexedDB.open('alphabino');
  request.onsuccess = () => {
    const all = request.result.transaction('progress').objectStore('progress');
    const [keys, values] = [all.getAllKeys(), all.getAll()];
    values.onsuccess = () => {
      request.result.close();
      resolve(Object.fromEntries(keys.result.map((key, i) => [(key as string[]).join(' '), values.result[i]])));
    };
  };
}));

/** What was to be heard, sounds as "sound W". */
async function said(page: Page): Promise<string[]> {
  const heard: string[] = [];
  for (const line of await speechLog(page)) {
    if (line.startsWith('say ')) heard.push(line.slice(4));
    if (line.startsWith('play ')) heard.push(`sound ${await lettersOf(page, line.slice(5))}`);
  }
  return heard;
}

const expectStored = (page: Page, expected: Record<string, Record<string, unknown>>) => expect.poll(() => progress(page)).toEqual(
  Object.fromEntries(Object.entries(expected).map(([key, value]) => [key, expect.objectContaining(value)])),
);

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

test.describe('the choice before', () => {
  test('asks for the way to practise and the way of writing, in silence, and remembers both', async ({ page }) => {
    await page.goto('./');
    await expect(page.getByLabel('Name des Kindes')).toBeVisible();
    await store(page, [{ store: 'profiles', value: child('Mia') }, { store: 'profiles', value: child('Ben', { caseMode: 'upper' }) }]);
    await page.goto('./');
    await button(page, 'Mia').tap();
    await button(page, 'Buchstaben schreiben').tap();
    await expect(page.locator('.start-card')).toHaveText([/Frei$/, /Nachfahren$/]);
    await expect(lastChoice(page)).toHaveCount(0);
    await button(page, 'Nachfahren').tap();
    await expect(page.locator('.start-card')).toHaveCount(4);
    await button(page, 'Klein').tap();
    await expect(page.getByRole('img', { name: 'Klein schreiben' })).toBeVisible();
    await page.waitForTimeout(600);
    expect(await said(page)).toEqual(['Buchstaben schreiben']);

    // The other child has chosen nothing yet.
    await button(page, 'Zum Menü').tap();
    await button(page, 'Mia: Kind wechseln').tap();
    await button(page, 'Ben').tap();
    await button(page, 'Buchstaben schreiben').tap();
    await expect(button(page, 'Frei')).toBeVisible();
    await expect(lastChoice(page)).toHaveCount(0);
    await button(page, 'Frei').tap();
    await expect(lastChoice(page)).toHaveAccessibleName('Groß');
    await expect.poll(async () => (await profiles(page))[1]).toEqual(child('Ben', { caseMode: 'upper', writingVariant: 'free' }));

    await page.goto('./');
    await button(page, 'Mia').tap();
    await button(page, 'Buchstaben schreiben').tap();
    await expect(lastChoice(page)).toHaveAccessibleName('Nachfahren');
    await lastChoice(page).tap();
    await expect(lastChoice(page)).toHaveAccessibleName('Klein');
    expect(await profiles(page)).toEqual([
      child('Mia', { caseMode: 'lower', writingVariant: 'trace' }), child('Ben', { caseMode: 'upper', writingVariant: 'free' }),
    ]);
  });
});

for (const [name, viewport] of Object.entries(sizes)) {
  test.describe(name, () => {
    test.use({ viewport });

    test('nothing of the drawings on the cards is cut off', async ({ page }) => {
      await page.goto('./');
      await expect(page.getByLabel('Name des Kindes')).toBeVisible();
      await store(page, [{ store: 'profiles', value: child('Willi') }]);
      await page.goto('./');
      await button(page, 'Willi').tap();
      const tooClose = () => page.locator('.start-card svg[viewBox^="-"]').evaluateAll((all) => all.flatMap((node) => {
        const svg = node as SVGSVGElement;
        const content = svg.getBBox();
        const box = svg.viewBox.baseVal;
        // Half of the thickest line around the drawings.
        const room = Math.min(content.x - box.x, content.y - box.y,
          box.x + box.width - content.x - content.width, box.y + box.height - content.y - content.height);
        return room < 1.5 ? [`${svg.closest('button')!.textContent}: ${room.toFixed(1)}`] : [];
      }));
      await button(page, 'Buchstaben schreiben').tap();
      await expect(page.locator('.start-card svg[viewBox^="-"]')).toHaveCount(2);
      expect(await tooClose()).toEqual([]);
    });
  });
}

test.describe('writing freely', () => {
  test('shows a picture and an empty field, and says the word only when asked', async ({ page }) => {
    await startWriting(page, ['W']);
    await expect(page.getByRole('img', { name: 'Schreibfeld für einen großen Buchstaben' })).toBeVisible();
    await expect(dashes(page)).toHaveCount(0);
    await page.waitForTimeout(600);
    expect(await said(page)).toEqual(['Buchstaben schreiben']);
    await button(page, 'Wal anhören').tap();
    await expect.poll(() => said(page)).toEqual(['Buchstaben schreiben', 'Wal']);
    await button(page, 'Wort anhören').tap();
    await expect.poll(() => said(page)).toEqual(['Buchstaben schreiben', 'Wal', 'Wal']);
  });

  test('knows a right letter by itself, says the word once and stores one answer', async ({ page }) => {
    await startWriting(page, ['E']);
    await write(page, strokesOf('E'), { gap: 300 });
    await expect(model(page)).toHaveAccessibleName('Buchstabe E anhören');
    await expect(finish(page)).toBeHidden();
    await expectStored(page, { 'Willi write:free:upper': { taskCount: 1, missesInRow: 0, states: { E: { stage: 1, lastSeen: 1 } } } });
    await page.waitForTimeout(800);
    expect(await said(page)).toEqual(['Buchstaben schreiben', 'Elefant']);

    await model(page).tap();
    await expect.poll(() => said(page)).toEqual(['Buchstaben schreiben', 'Elefant', 'sound E']);
    await button(page, 'Buchstaben anhören').tap();
    await expect.poll(async () => (await said(page)).at(-1)).toBe('sound E');
    await button(page, 'Noch ein Bild').tap();
    await expect(button(page, 'Elefant anhören')).toHaveCount(0);

    await next(page).tap();
    await expect(finish(page)).toBeVisible();
    await expect(model(page)).toHaveCount(0);
    expect(await inkAmount(page)).toBe(0);
    await expect(button(page, 'Elefant anhören')).toBeVisible();
    expect((await progress(page))['Willi write:free:upper']!.taskCount).toBe(1);
  });

  for (const form of ['E', 'B', 'A', 'M']) {
    test(`does not interrupt a child that pauses for long before ${form} is finished`, async ({ page }) => {
      await startWriting(page, [form]);
      const strokes = strokesOf(form);
      for (let i = 0; i < strokes.length - 1; i++) {
        await write(page, [strokes[i]!]);
        await page.waitForTimeout(LONG);
        await expect(model(page)).toHaveCount(0);
      }
      await write(page, strokes.slice(-1));
      await expect(model(page)).toBeVisible();
    });
  }

  test('waits a little longer where a right letter may still go on, such as an I that gets its bars', async ({ page }) => {
    await startWriting(page, ['I']);
    for (const stroke of strokesOf('I')) {
      await write(page, [stroke]);
      await page.waitForTimeout(1_200);
      await expect(model(page)).toHaveCount(0);
    }
    await expect(model(page)).toBeVisible();
  });

  test('"Fertig" says so at once if it is right, and counts once however often it is tapped', async ({ page }) => {
    await startWriting(page, ['I']);
    await write(page, strokesOf('I'));
    const box = (await finish(page).boundingBox())!;
    for (let i = 0; i < 3; i++) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(model(page)).toBeVisible();
    await page.waitForTimeout(700);
    await expect(next(page)).toBeVisible();
    await expectStored(page, { 'Willi write:free:upper': { taskCount: 1, missesInRow: 0 } });
  });

  test('"Fertig" in an empty field only shakes the button', async ({ page }) => {
    await startWriting(page, ['E']);
    expect(await finish(page).evaluate((node: HTMLElement) => { node.click(); return node.className; })).toContain('is-wiggling');
    await page.waitForTimeout(600);
    await expect(dashes(page)).toHaveCount(0);
    expect(await progress(page)).toEqual({});
  });

  test('another letter brings the dashes, which count as wrong once they are traced', async ({ page }) => {
    await startWriting(page, ['E']);
    await write(page, strokesOf('O'));
    await page.waitForTimeout(LONG);
    // Nothing is ever wrong by itself.
    await expect(dashes(page)).toHaveCount(0);
    await finish(page).tap();
    await expect(dashes(page)).toHaveCount(4);
    await expect(page.locator('.guide__start')).toHaveCount(1);
    expect(await inkAmount(page)).toBe(0);
    expect(await said(page)).toEqual(['Buchstaben schreiben']);
    expect(await progress(page)).toEqual({});
    await write(page, strokesOf('E'));
    await expect(model(page)).toBeVisible();
    await expect(dashes(page)).toHaveCount(0);
    await expectStored(page, { 'Willi write:free:upper': { taskCount: 1, missesInRow: 1, states: { E: { stage: 0, lastSeen: 1 } } } });
  });

  test('something unfinished and the other size cost nothing at first', async ({ page }) => {
    await startWriting(page, ['B']);
    await write(page, strokesOf('B').slice(0, 1));
    await finish(page).tap();
    await expect(page.locator('.field')).toHaveAttribute('data-hint', 'unfinished');
    // Large, and with its tip where the child has stopped.
    const [pencil, field] = [(await page.locator('.field__pencil').boundingBox())!, (await page.locator('.field').boundingBox())!];
    expect(pencil.height).toBeGreaterThan(field.height * 0.2);
    const end = await page.locator('.field__paper').evaluate((paper, { x, y }) => {
      const { x: px, y: py } = new DOMPoint(x, y).matrixTransform((paper as unknown as SVGSVGElement).getScreenCTM()!);
      return { x: px, y: py };
    }, strokesOf('B')[0]!.at(-1)!);
    expect(Math.abs(pencil.x + pencil.width * 0.21 - end.x)).toBeLessThan(6);
    expect(Math.abs(pencil.y + pencil.height * 0.79 - end.y)).toBeLessThan(6);
    // Impatient, but the letter is still there.
    await page.waitForTimeout(500);
    await finish(page).tap();
    await expect(dashes(page)).toHaveCount(0);
    expect(await inkAmount(page)).toBeGreaterThan(0);
    // Out of the way as soon as the child goes on.
    await expect(page.locator('.field__pencil')).toBeVisible();
    await write(page, strokesOf('B').slice(1, 2).map((points) => points.slice(0, 20)));
    await expect(page.locator('.field__pencil')).toBeHidden({ timeout: 500 });
    await button(page, 'Radieren').tap();
    await write(page, strokesOf('b'));
    await finish(page).tap();
    await expect(page.locator('.field')).toHaveAttribute('data-hint', 'size');
    expect(await inkAmount(page)).toBe(0);
    await expect(dashes(page)).toHaveCount(0);
    await write(page, strokesOf('B'));
    await expect(model(page)).toBeVisible();
    await expectStored(page, { 'Willi write:free:upper': { taskCount: 1, missesInRow: 0 } });
  });

  test('a "Fertig" that comes too late does not skip the applause', async ({ page }) => {
    await startWriting(page, ['E']);
    const box = (await finish(page).boundingBox())!;
    await write(page, strokesOf('E'));
    await expect(model(page)).toBeVisible();
    for (const pause of [500, 200]) {
      await page.waitForTimeout(pause);
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    }
    await page.waitForTimeout(300);
    await expect(model(page)).toBeVisible();
    // Playwright waits until the button may be used.
    await next(page).tap();
    await expect(model(page)).toHaveCount(0);
  });

  test('the eraser empties the field and does not count', async ({ page }) => {
    await startWriting(page, ['E']);
    await write(page, strokesOf('O'));
    expect(await inkAmount(page)).toBeGreaterThan(0);
    await button(page, 'Radieren').tap();
    expect(await inkAmount(page)).toBe(0);
    await write(page, strokesOf('E'));
    await expect(model(page)).toBeVisible();
    await expectStored(page, { 'Willi write:free:upper': { missesInRow: 0 } });
  });

  test('capital and small letter together', async ({ page }) => {
    await startWriting(page, ['E'], 'Frei', 'Beides');
    await expect(page.getByRole('img', { name: 'Groß und klein schreiben' })).toBeVisible();
    await write(page, strokesOf('E', 'e').slice(0, 4));
    await page.waitForTimeout(LONG);
    await expect(model(page)).toHaveCount(0);
    await write(page, strokesOf('E', 'e').slice(4));
    await expect(model(page)).toHaveAccessibleName('Buchstabe E e anhören');
    await expectStored(page, { 'Willi write:free:both': { taskCount: 1, missesInRow: 0 } });
  });

  test('mixed asks for one form at a time and shows which', async ({ page }) => {
    await startWriting(page, ['E'], 'Frei', 'Gemischt');
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      await expect(finish(page)).toBeVisible();
      const isSmall = await page.getByRole('img', { name: 'Klein schreiben' }).count() > 0;
      seen.push(isSmall ? 'lower' : 'upper');
      const band = (await page.locator('.band').getAttribute('height'))!;
      expect(Math.round(Number(band))).toBe(isSmall ? 51 : 79);
      await write(page, strokesOf(isSmall ? 'e' : 'E'));
      await expect(model(page)).toHaveAccessibleName(`Buchstabe ${isSmall ? 'e' : 'E'} anhören`);
      await next(page).tap();
    }
    expect(new Set(seen).size).toBe(2);
    const count = (way: string) => seen.filter((s) => s === way).length;
    await expectStored(page, { 'Willi write:free:upper': { taskCount: count('upper') }, 'Willi write:free:lower': { taskCount: count('lower') } });
  });
});

test.describe('tracing', () => {
  test('goes on from stroke to stroke and is right by itself', async ({ page }) => {
    await startWriting(page, ['E'], 'Nachfahren');
    await expect(dashes(page)).toHaveCount(4);
    const start = () => page.locator('.field__marks g').getAttribute('transform');
    const starts = [await start()];
    for (const stroke of strokesOf('E').slice(0, 3)) {
      await write(page, [stroke]);
      starts.push(await start());
      await expect(page.locator('.dashes.is-done')).toHaveCount(starts.length - 1);
    }
    expect(new Set(starts.slice(1)).size).toBe(3);
    await page.waitForTimeout(700);
    await expect(model(page)).toHaveCount(0);
    await write(page, strokesOf('E').slice(3));
    await expect(model(page)).toBeVisible();
    await expectStored(page, { 'Willi write:trace:upper': { taskCount: 1, missesInRow: 0 } });
  });

  test('takes any order and direction', async ({ page }) => {
    await startWriting(page, ['B'], 'Nachfahren', 'Klein');
    await write(page, strokesOf('b').reverse().map((points) => [...points].reverse()));
    await expect(model(page)).toBeVisible();
    await expectStored(page, { 'Willi write:trace:lower': { taskCount: 1, missesInRow: 0 } });
  });

  test('is wrong only after "Fertig" with something else, and lets nobody get stuck', async ({ page }) => {
    await startWriting(page, ['E'], 'Nachfahren');
    const scrawl = moved(strokesOf('S'), 25, 20);
    for (let i = 0; i < 3; i++) {
      await write(page, scrawl);
      await page.waitForTimeout(700);
      await expect(model(page)).toHaveCount(0);
      await finish(page).tap();
    }
    await expect(model(page)).toBeVisible();
    await expect(page.locator('.spark')).toHaveCount(0);
    await expectStored(page, { 'Willi write:trace:upper': { taskCount: 1, missesInRow: 1 } });
  });
});

test.describe('the hand', () => {
  /** `steps` with another contact that lies at `at` all the time and trembles, being there first. */
  function besidePalm(strokes: Stroke[], at: { x: number; y: number }): PointerStep[] {
    const steps: PointerStep[] = [{ type: 'down', id: 1, at }];
    strokes.forEach((points, i) => {
      const id = 10 + i;
      points.forEach((point, k) => {
        steps.push({ type: k === 0 ? 'down' : 'move', id, at: point, isPrimary: false });
        // Slides away in the end.
        if (k > 5) steps.push({ type: 'move', id: 1, at: { x: at.x + k / 2 + 5 * i, y: at.y } });
      });
      steps.push({ type: 'up', id, at: points.at(-1)!, isPrimary: false });
    });
    return [...steps, { type: 'up', id: 1, at }];
  }

  test('that lies on the field leaves no ink and does not disturb the letter', async ({ page }) => {
    await startWriting(page, ['E']);
    await send(page, besidePalm(strokesOf('E'), { x: 40, y: 20 }));
    expect(await hasInkAt(page, { x: 40, y: 20 })).toBe(false);
    expect(await hasInkAt(page, { x: 46, y: 20 })).toBe(false);
    expect(await hasInkAt(page, strokesOf('E')[0]![10]!)).toBe(true);
    await expect(model(page)).toBeVisible();
  });

  test('a second finger draws no line across', async ({ page }) => {
    await startWriting(page, ['E']);
    const [stem] = strokesOf('E') as [Stroke];
    await send(page, [
      { type: 'down', id: 1, at: stem[0]! }, { type: 'move', id: 1, at: stem[10]! },
      { type: 'down', id: 2, at: { x: 45, y: -60 }, isPrimary: false }, { type: 'move', id: 2, at: { x: 45, y: -20 }, isPrimary: false },
      { type: 'move', id: 1, at: stem.at(-1)! }, { type: 'up', id: 2, at: { x: 45, y: -20 } }, { type: 'up', id: 1, at: stem.at(-1)! },
    ]);
    expect(await hasInkAt(page, { x: 45, y: -40 })).toBe(false);
    expect(await hasInkAt(page, { x: 15, y: -40 })).toBe(false);
    expect(await hasInkAt(page, stem[20]!)).toBe(true);
    await write(page, strokesOf('E').slice(1));
    await expect(model(page)).toBeVisible();
  });

  test('a pencil writes, and touches meanwhile do not', async ({ page }) => {
    await startWriting(page, ['E']);
    await send(page, [{ type: 'down', id: 1, at: { x: 45, y: -60 } }, { type: 'move', id: 1, at: { x: 45, y: -30 } }]);
    await write(page, strokesOf('E').slice(0, 2), { hand: 'pen' });
    await send(page, [{ type: 'move', id: 1, at: { x: 45, y: 0 } }, { type: 'up', id: 1, at: { x: 45, y: 0 } }]);
    await write(page, [[{ x: 50, y: 0 }, { x: 30, y: 20 }]]);
    expect(await hasInkAt(page, { x: 45, y: -45 })).toBe(false);
    expect(await hasInkAt(page, { x: 40, y: 10 })).toBe(false);
    await write(page, strokesOf('E').slice(2), { hand: 'pen' });
    await expect(model(page)).toBeVisible();
  });

  test('a stroke the system takes away leaves nothing, and writing goes on', async ({ page }) => {
    await startWriting(page, ['E']);
    await send(page, [
      { type: 'down', id: 1, at: { x: -50, y: -40 } }, { type: 'move', id: 1, at: { x: 50, y: 20 } }, { type: 'cancel', id: 1, at: { x: 50, y: 20 } },
    ]);
    expect(await inkAmount(page)).toBe(0);
    await write(page, strokesOf('E'));
    await expect(model(page)).toBeVisible();
    await expectStored(page, { 'Willi write:free:upper': { missesInRow: 0 } });
  });

  test('that touches the buttons while the finger writes does nothing', async ({ page }) => {
    await startWriting(page, ['E']);
    await write(page, strokesOf('E').slice(0, 1));
    const [, bar] = strokesOf('E') as [Stroke, Stroke];
    await send(page, [{ type: 'down', id: 1, at: bar[0]! }, { type: 'move', id: 1, at: bar[8]! }]);
    for (const name of ['Radieren', 'Fertig']) await button(page, name).evaluate((node: HTMLElement) => node.click());
    await expect(page.locator('.field')).not.toHaveAttribute('data-hint');
    await send(page, [{ type: 'move', id: 1, at: bar.at(-1)! }, { type: 'up', id: 1, at: bar.at(-1)! }]);
    await write(page, strokesOf('E').slice(2));
    await expect(model(page)).toBeVisible();
  });

  test('that slides while it settles, and rests there, stops neither the finger nor the buttons', async ({ page }) => {
    await startWriting(page, ['E']);
    const strokes = strokesOf('E');
    const palm = { x: 45, y: 25 };
    await send(page, [{ type: 'down', id: 1, at: palm }, { type: 'move', id: 1, at: { x: 38, y: 22 } }, { type: 'move', id: 1, at: { x: 33, y: 20 } }]);
    await page.waitForTimeout(500);
    const beside = (points: Stroke, id: number): PointerStep[] => [
      { type: 'down', id, at: points[0]!, isPrimary: false },
      ...points.slice(1).map((at): PointerStep => ({ type: 'move', id, at, isPrimary: false })),
      { type: 'up', id, at: points.at(-1)!, isPrimary: false },
    ];
    await send(page, strokes.slice(0, 3).flatMap((points, i) => beside(points, 10 + i)));
    expect(await hasInkAt(page, strokes[0]![10]!)).toBe(true);
    expect(await hasInkAt(page, { x: 38, y: 22 })).toBe(false);
    await finish(page).tap();
    await expect(page.locator('.field')).toHaveAttribute('data-hint', 'unfinished');
    await send(page, beside(strokes[3]!, 20));
    await expect(model(page)).toBeVisible();
    await expectStored(page, { 'Willi write:free:upper': { taskCount: 1, missesInRow: 0 } });
  });

  for (const [letter, size] of [['E', 0], ['E', 1], ['L', 0], ['L', 1]] as const) {
    test(`that moves on between the strokes and is pulled away leaves an ${letter} alone, ${size ? 'with' : 'without'} contact sizes`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'Only Chromium can simulate several fingers');
      await startWriting(page, [letter]);
      const devtools = await page.context().newCDPSession(page);
      const toScreen = await page.locator('.field__paper').evaluate((paper) => {
        const { a, e, f } = (paper as unknown as SVGSVGElement).getScreenCTM()!;
        return { scale: a, left: e, top: f };
      });
      const point = ({ x, y }: { x: number; y: number }, id: number) => ({
        x: toScreen.left + x * toScreen.scale, y: toScreen.top + y * toScreen.scale, id, ...(size ? { radiusX: id === 0 ? 55 : 22, radiusY: id === 0 ? 55 : 22 } : {}),
      });
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: ReturnType<typeof point>[]) =>
        devtools.send('Input.dispatchTouchEvent', { type, touchPoints });
      const palm = { x: -45, y: 25 };
      const slide = async (by: number) => {
        for (let i = 0; i < 5; i++) {
          palm.x += by / 5;
          await touch('touchMove', point(palm, 0));
        }
      };
      await touch('touchStart', point(palm, 0));
      await slide(12);
      const strokes = strokesOf(letter);
      for (const [i, points] of strokes.entries()) {
        await page.waitForTimeout(i === 0 ? 500 : 50);
        await touch('touchStart', point(palm, 0), point(points[0]!, 1));
        for (const at of points.slice(1)) await touch('touchMove', point(palm, 0), point(at, 1));
        await touch('touchEnd', point(points.at(-1)!, 1));
        if (i < strokes.length - 1) await slide(25);
      }
      for (const points of strokes) expect(await hasInkAt(page, points[Math.floor(points.length / 2)]!)).toBe(true);
      await slide(-50);
      expect(await hasInkAt(page, { x: palm.x + 25, y: palm.y })).toBe(false);
      await touch('touchEnd');
      await expect(model(page)).toBeVisible();
      await expectStored(page, { 'Willi write:free:upper': { taskCount: 1, missesInRow: 0 } });
    });
  }

  test('shows exactly what is stored, whoever takes over', async ({ page }) => {
    await startWriting(page, ['E']);
    const slide = (id: number, from: number, to: number, y: number): PointerStep[] =>
      Array.from({ length: 8 }, (_, i) => ({ type: 'move', id, at: { x: from + ((to - from) * (i + 1)) / 8, y }, isPrimary: id === 1 }));
    // One gives way, the system takes the other one's stroke away, and the first goes on.
    await send(page, [{ type: 'down', id: 1, at: { x: -40, y: 0 } }, ...slide(1, -40, -26, 0)]);
    await page.waitForTimeout(500);
    await send(page, [{ type: 'down', id: 2, at: { x: -40, y: -50 }, isPrimary: false }, ...slide(2, -40, 20, -50)]);
    expect([await hasInkAt(page, { x: -33, y: 0 }), await hasInkAt(page, { x: 0, y: -50 })]).toEqual([false, true]);
    await send(page, [{ type: 'cancel', id: 2, at: { x: 20, y: -50 }, isPrimary: false }, ...slide(1, -26, 40, 0)]);
    expect([await hasInkAt(page, { x: -33, y: 0 }), await hasInkAt(page, { x: 10, y: 0 }), await hasInkAt(page, { x: 0, y: -50 })]).toEqual([true, true, false]);
    await send(page, [{ type: 'up', id: 1, at: { x: 40, y: 0 } }]);
    // The one that is there first is taken away while another one is moving.
    await send(page, [
      { type: 'down', id: 1, at: { x: -40, y: 20 } }, ...slide(1, -40, 40, 20),
      { type: 'down', id: 2, at: { x: -40, y: -50 }, isPrimary: false }, ...slide(2, -40, 20, -50),
      { type: 'cancel', id: 1, at: { x: 40, y: 20 } },
    ]);
    expect([await hasInkAt(page, { x: 0, y: 20 }), await hasInkAt(page, { x: 0, y: -50 }), await hasInkAt(page, { x: 10, y: 0 })]).toEqual([false, true, true]);
  });

  test('that rests on the field lets real fingers use the buttons, once per tap', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Only Chromium can simulate several fingers');
    await startWriting(page, ['E']);
    await write(page, strokesOf('E').slice(0, 2));
    const devtools = await page.context().newCDPSession(page);
    const field = (await page.locator('.field').boundingBox())!;
    const hand = { x: field.x + field.width * 0.8, y: field.y + field.height * 0.9, id: 0 };
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number; id: number }[]) =>
      devtools.send('Input.dispatchTouchEvent', { type, touchPoints });
    const tapBeside = async (name: string) => {
      const box = (await button(page, name).boundingBox())!;
      const finger = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 };
      await touch('touchStart', [hand, finger]);
      // Only this one is lifted.
      await touch('touchEnd', [finger]);
    };
    await touch('touchStart', [hand]);
    for (let i = 0; i < 4; i++) await touch('touchMove', [Object.assign(hand, { x: hand.x - 8 })]);
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      const taps: string[] = [];
      Object.assign(window, { taps });
      for (const node of document.querySelectorAll('.board button')) node.addEventListener('click', () => taps.push(node.getAttribute('aria-label')!));
    });
    await tapBeside('Fertig');
    await expect(page.locator('.field')).toHaveAttribute('data-hint', 'unfinished');
    await page.waitForTimeout(700);
    await tapBeside('Radieren');
    await expect.poll(() => inkAmount(page)).toBe(0);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as unknown as { taps: string[] }).taps)).toEqual(['Fertig', 'Radieren']);
    await touch('touchEnd', []);
  });

  test('a mouse writes as well, also when it leaves the field meanwhile', async ({ page }) => {
    await startWriting(page, ['L']);
    const box = (await page.locator('.field').boundingBox())!;
    const [x, y] = [box.x + box.width * 0.35, box.y + box.height * 0.15];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + box.height * 0.55, { steps: 12 });
    await page.mouse.move(x + box.width * 0.35, y + box.height * 0.55, { steps: 8 });
    await page.mouse.up();
    await expect(model(page)).toBeVisible();
    await next(page).tap();
    await page.waitForTimeout(500);
    await page.mouse.move(x, y + 100);
    await page.mouse.down();
    await page.mouse.move(x - box.width, y + 100, { steps: 5 });
    await page.mouse.up();
    const amount = await inkAmount(page);
    // No button is pressed any more.
    await page.mouse.move(x + 100, y + 200, { steps: 5 });
    expect(await inkAmount(page)).toBe(amount);
    expect(amount).toBeGreaterThan(0);
  });

  test('a real finger draws without moving or enlarging the page', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Only Chromium can simulate moving fingers');
    await startWriting(page, ['E']);
    const box = (await page.locator('.field').boundingBox())!;
    const devtools = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: [number, number][]) =>
      devtools.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x: box.x + x, y: box.y + y, id })) });
    await touch('touchStart', [100, 60]);
    for (let y = 80; y <= 300; y += 20) await touch('touchMove', [100, y]);
    await touch('touchEnd');
    const one = await inkAmount(page);
    expect(one).toBeGreaterThan(1_000);
    // Two fingers going apart, one of them beside the field.
    await touch('touchStart', [200, 200]);
    await touch('touchStart', [200, 200], [-200, 200]);
    for (let d = 0; d <= 150; d += 15) await touch('touchMove', [200 + d, 200], [-200 - d, 200]);
    await touch('touchEnd');
    expect(await page.evaluate(() => [scrollX, scrollY, visualViewport!.scale, document.querySelector('.screen')!.scrollTop, String(getSelection())]))
      .toEqual([0, 0, 1, 0, '']);
    await expect(finish(page)).toBeVisible();
  });

  test('nothing around the field scrolls, zooms, selects or opens a menu', async ({ page }) => {
    await startWriting(page, ['E']);
    await expect(page.locator('.screen')).toHaveCSS('touch-action', 'none');
    await expect(page.locator('.field')).toHaveCSS('touch-action', 'none');
    const refused = await page.locator('.field').evaluate((field) => ['touchstart', 'touchmove', 'contextmenu', 'selectstart', 'dragstart']
      .filter((type) => !field.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }))));
    expect(refused).toEqual(['touchstart', 'touchmove', 'contextmenu', 'selectstart', 'dragstart']);
  });
});

test('a finger that comes down in the very moment the field gets another size writes where it is', async ({ page }) => {
  await startWriting(page, ['E']);
  await page.locator('.field').evaluate((field) => {
    // All at once, so that nobody has told the field about its new size yet.
    field.style.cssText = 'inset: 0 40% 40% 0';
    const { left, top, width, height } = field.getBoundingClientRect();
    ['down', 'move', 'move', 'up'].forEach((type, i) => field.dispatchEvent(new PointerEvent(`pointer${type}`, {
      pointerId: 5, pointerType: 'touch', isPrimary: true, clientX: left + width / 2, clientY: top + height * (0.3 + 0.1 * Math.min(i, 2)),
    })));
  });
  await page.waitForTimeout(200);
  const middle = await page.locator('.field').evaluate((field) => {
    const { left, top, width, height } = field.getBoundingClientRect();
    const toUnits = field.querySelector<SVGSVGElement>('.field__paper')!.getScreenCTM()!.inverse();
    const { x, y } = new DOMPoint(left + width / 2, top + height * 0.4).matrixTransform(toUnits);
    return { x, y };
  });
  expect(await hasInkAt(page, middle)).toBe(true);
});

test('turning the device keeps the drawing in its place on the lines', async ({ page }) => {
  await startWriting(page, ['E']);
  const strokes = strokesOf('E');
  await write(page, strokes.slice(0, 2));
  const places = [strokes[0]![20]!, strokes[1]![8]!];
  await page.setViewportSize({ width: 810, height: 1080 });
  await page.waitForTimeout(300);
  for (const size of [sizes['kleines iPhone quer'], sizes['iPad quer']]) {
    await page.setViewportSize(size);
    for (const place of places) await expect.poll(() => hasInkAt(page, place)).toBe(true);
    expect(await hasInkAt(page, strokes[3]![8]!)).toBe(false);
  }
  await write(page, strokes.slice(2));
  await expect(model(page)).toBeVisible();
});

test.describe('on a display with three pixels for one', () => {
  test.use({ deviceScaleFactor: 3 });

  test('the ink is sharp', async ({ page }) => {
    await startWriting(page, ['E']);
    const [width, shown] = await page.locator('.field__ink').evaluate((canvas) => [(canvas as HTMLCanvasElement).width, canvas.clientWidth]);
    expect(width).toBe(shown! * 3);
  });
});

test('who leaves in the middle has neither answered nor hears anything afterwards', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await startWriting(page, ['E']);
  await write(page, strokesOf('E'));
  await button(page, 'Zum Menü').tap();
  await page.waitForTimeout(LONG);
  expect(await said(page)).toEqual(['Buchstaben schreiben']);
  expect(await progress(page)).toEqual({});
  await openWriting(page);
  expect(await inkAmount(page)).toBe(0);
  await write(page, strokesOf('E'));
  await expect(model(page)).toBeVisible();
  // Solved and left at once: that counts.
  await button(page, 'Zum Menü').tap();
  await expectStored(page, { 'Willi write:free:upper': { taskCount: 1 } });
  expect(errors).toEqual([]);
});

test('every child, every variant and the first mode learn for themselves', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByLabel('Name des Kindes')).toBeVisible();
  const letters = { states: { E: { stage: 3, lastSeen: 5 } }, introduced: ['E'], taskCount: 5, missesInRow: 0, recent: ['E'] };
  await store(page, [
    ...['Mia', 'Ben'].map((name) => ({ store: 'profiles' as const, value: child(name, { active: ['E'] }) })),
    { store: 'progress', value: letters, key: ['Mia', 'letters'] },
    { store: 'progress', value: letters, key: ['Mia', 'letters:upper'] },
  ]);
  for (const [name, variant] of [['Mia', 'Frei'], ['Ben', 'Frei'], ['Mia', 'Nachfahren']] as const) {
    await page.goto('./');
    await button(page, name).tap();
    await openWriting(page, variant);
    await write(page, strokesOf('E'));
    await expect(model(page)).toBeVisible();
  }
  await expectStored(page, {
    'Mia letters': letters, 'Mia letters:upper': letters,
    'Mia write:free:upper': { taskCount: 1, states: { E: { stage: 1, lastSeen: 1 } } }, 'Ben write:free:upper': { taskCount: 1 }, 'Mia write:trace:upper': { taskCount: 1 },
  });
});

test('a failed save does not stop the child, and the answer comes with the next one', async ({ page }) => {
  await startWriting(page, ['E']);
  await page.evaluate(() => {
    const { put } = IDBObjectStore.prototype;
    IDBObjectStore.prototype.put = () => {
      IDBObjectStore.prototype.put = put;
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  for (let i = 0; i < 2; i++) {
    await write(page, strokesOf('E'));
    await expect(model(page)).toBeVisible();
    if (i === 0) await next(page).tap();
    await expect(i === 0 ? finish(page) : next(page)).toBeVisible();
  }
  await expectStored(page, { 'Willi write:free:upper': { taskCount: 2 } });
});

test('the own picture of the child is the one to be seen', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByLabel('Name des Kindes')).toBeVisible();
  await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 60, height: 40 });
    canvas.getContext('2d')!.fillRect(0, 0, 60, 40);
    const blob = await new Promise<Blob>((resolve) => { canvas.toBlob((b) => resolve(b!), 'image/jpeg'); });
    const bytes = await blob.arrayBuffer();
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('alphabino');
      request.onsuccess = () => resolve(request.result);
    });
    const tx = db.transaction(db.objectStoreNames, 'readwrite');
    const child = (name: string, standardOverrides: object) => ({ id: name, name, avatar: 'katze', caseMode: 'both', active: ['W'], standardOverrides });
    tx.objectStore('profiles').put(child('Mia', { W: 'own:1' }));
    tx.objectStore('profiles').put(child('Ben', {}));
    tx.objectStore('media').put({ bytes, mime: 'image/jpeg' }, 'photo');
    tx.objectStore('ownPictures').put({ id: 'own:1', letter: 'W', word: 'Willi', image: { mediaId: 'photo' }, profileIds: ['Mia'] });
    await new Promise((resolve) => { tx.oncomplete = resolve; });
    db.close();
  });
  for (const [name, word] of [['Mia', 'Willi'], ['Ben', 'Wal']] as const) {
    await page.goto('./');
    await button(page, name).tap();
    await openWriting(page);
    await expect(button(page, `${word} anhören`)).toBeVisible();
    expect(await page.locator('.shown-picture img').evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
});

test('nothing moves for children who need calm', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await startWriting(page, ['E']);
  const moving = () => page.evaluate(() => document.getAnimations().length);
  await write(page, strokesOf('O'));
  await finish(page).tap();
  await expect(dashes(page)).toHaveCount(4);
  expect(await moving()).toBe(0);
  await write(page, strokesOf('E'));
  await expect(model(page)).toBeVisible();
  expect(await moving()).toBe(0);
  // The letter is there at once and complete.
  expect(await page.locator('.model__line').evaluateAll((all) => all.map((line) => getComputedStyle(line).strokeDashoffset))).toEqual(Array(4).fill('0px'));
});

for (const [name, viewport] of Object.entries(sizes)) {
  test.describe(name, () => {
    test.use({ viewport });
    if (name === 'iPhone quer') test.beforeEach(({ page }) => addNotch(page));

    test('everything fits, and every button is big enough', async ({ page }) => {
      const check = async () => {
        await expectFits(page);
        await expectTapSize(page.getByRole('button'));
      };
      await startWriting(page, ['M'], 'Nachfahren', 'Beides');
      await check();
      // As large as the letter card of the first mode, which is as large as the picture.
      const [field, picture] = [(await page.locator('.field').boundingBox())!, (await page.locator('.shown-picture').boundingBox())!];
      expect([field.width, field.height].map(Math.round)).toEqual([picture.width, picture.height].map(Math.round));
      await write(page, strokesOf('M', 'm'));
      await expect(model(page)).toBeVisible();
      await check();
      await button(page, 'Zum Menü').tap();
      await expect(button(page, 'Buchstaben schreiben')).toBeVisible();
      await page.waitForTimeout(500);
      await check();
      await button(page, 'Buchstaben schreiben').tap();
      await expect(button(page, 'Frei')).toBeVisible();
      await page.waitForTimeout(500);
      await check();
    });
  });
}
