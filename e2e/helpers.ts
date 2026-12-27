import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

export const sizes = {
  'iPad quer': { width: 1080, height: 810 },
  'iPhone quer': { width: 844, height: 390 },
  'kleines iPhone quer': { width: 667, height: 375 },
};

/** Notch and home bar of an iPhone. Only Chromium can pretend to have them; elsewhere the test runs without. */
export async function addNotch(page: Page): Promise<void> {
  if (page.context().browser()?.browserType().name() !== 'chromium') {
    test.info().annotations.push({ type: 'without notch', description: 'Only Chromium can simulate the safe areas of an iPhone' });
    return;
  }
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 47, right: 47, bottom: 21 } });
}

/** Adds a child through the form of the first start; ends on the profile screen. */
export async function createFirstChild(page: Page, name: string, animal = 'Fuchs'): Promise<void> {
  await page.goto('./');
  await page.getByLabel('Name des Kindes').fill(name);
  await page.getByRole('radio', { name: animal }).check();
  await page.getByRole('button', { name: 'Speichern' }).tap();
  await expect(page.getByRole('button', { name })).toBeVisible();
}

interface Entry {
  store: 'profiles' | 'ownPictures' | 'media' | 'settings' | 'progress' | 'recordings';
  value: unknown;
  key?: string | number | string[];
}

/** Writes straight into the storage. The page has to have been opened before. */
export async function store(page: Page, entries: Entry[]): Promise<void> {
  await page.evaluate(async (all) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('alphabino');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction(db.objectStoreNames, 'readwrite');
    for (const { store: name, value, key } of all) tx.objectStore(name).put(value, key);
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = reject; });
    db.close();
  }, entries);
}

export const child = (name: string, over: object = {}) => ({
  id: name, name, avatar: 'katze', caseMode: 'mixed', active: ['A'], standardOverrides: {}, ...over,
});

export const addChildren = (page: Page, names: string[]): Promise<void> =>
  store(page, names.map((name) => ({ store: 'profiles', value: child(name) })));

/** Nothing sticks out of the window and nothing has to be scrolled. */
export async function expectFits(page: Page): Promise<void> {
  const problems = await page.evaluate(() => {
    const found: string[] = [];
    const screen = document.querySelector('.screen')!;
    if (screen.scrollHeight > screen.clientHeight) found.push(`height ${screen.scrollHeight} > ${screen.clientHeight}`);
    if (screen.scrollWidth > screen.clientWidth) found.push(`width ${screen.scrollWidth} > ${screen.clientWidth}`);
    for (const node of document.querySelectorAll('.screen button, .screen input, .screen h1')) {
      const r = node.getBoundingClientRect();
      if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) {
        found.push(`${node.tagName} ${node.textContent}: ${JSON.stringify(r)}`);
      }
    }
    return found;
  });
  expect(problems).toEqual([]);
}

/** Children need 64 px, parents 48 px. */
export async function expectTapSize(targets: Locator, smallest = 64): Promise<void> {
  expect(await targets.count()).toBeGreaterThan(0);
  for (const target of await targets.all()) {
    const box = (await target.boundingBox())!;
    // Rounded, because a pressed or moving target can be a fraction off.
    expect(Math.round(box.width)).toBeGreaterThanOrEqual(smallest);
    expect(Math.round(box.height)).toBeGreaterThanOrEqual(smallest);
  }
}

export const exercise = (page: Page): Locator => page.getByText(/^\d × \d =/);

/** The two factors of the exercise at the gate of the settings. */
export async function factors(page: Page): Promise<number[]> {
  return (await exercise(page).textContent())!.match(/\d+/g)!.slice(0, 2).map(Number);
}

export async function enterResult(page: Page, result: number): Promise<void> {
  for (const digit of String(result)) await page.getByRole('button', { name: digit, exact: true }).tap();
  await page.getByRole('button', { name: 'OK' }).tap();
}

/** From the profiles or the menu through the gate into the settings. */
export async function openSettings(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Einstellungen' }).tap();
  const [a, b] = await factors(page);
  await enterResult(page, a * b);
  await expect(page.getByRole('heading', { name: 'Kinder', exact: true })).toBeVisible();
}

/** Replaces the device voice; what it is told to do ends up in `speechLog`. Speech takes `ms`. */
export async function fakeVoice(page: Page, ms = 50): Promise<void> {
  await page.addInitScript((duration) => {
    const log: string[] = [];
    Object.assign(window, { speechLog: log });
    Object.defineProperty(window, 'speechSynthesis', {
      // A test may set another duration afterwards.
      configurable: true,
      value: {
        getVoices: () => [],
        cancel: () => { log.push('cancel'); },
        speak: (u: SpeechSynthesisUtterance) => {
          log.push(u.volume === 0 ? 'unlock' : `say ${u.text}`);
          setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), duration);
        },
      },
    });
  }, ms);
}

export const speechLog = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { speechLog: string[] }).speechLog);
