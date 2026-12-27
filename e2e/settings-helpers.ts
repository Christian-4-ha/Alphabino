import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { openSettings, store } from './helpers';

export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** The row of a child shows a summary as well. */
export const row = (page: Page, name: string) => page.getByRole('listitem').getByRole('button', { name });
export const dialog = (page: Page) => page.getByRole('alertdialog');
export const targets = (page: Page): Locator => page.getByRole('button').or(page.getByRole('radio')).or(page.getByRole('checkbox'));

export interface Stored { name: string; avatar: unknown; caseMode: string; active: string[] }
export const read = <T>(page: Page, name: string) => page.evaluate((storeName) => new Promise<unknown[]>((resolve) => {
  const request = indexedDB.open('alphabino');
  request.onsuccess = () => {
    const all = request.result.transaction(storeName).objectStore(storeName).getAll();
    all.onsuccess = () => { request.result.close(); resolve(all.result); };
  };
}), name) as Promise<T[]>;
export const profiles = (page: Page) => read<Stored>(page, 'profiles');

/** Starts with the children given and goes through the gate. */
export async function start(page: Page, children: object[], letterProgress?: object): Promise<void> {
  await page.goto('./');
  await expect(page.getByLabel('Name des Kindes')).toBeVisible();
  await store(page, children.map((value) => ({ store: 'profiles', value })));
  if (letterProgress) await store(page, [{ store: 'progress', value: letterProgress, key: ['Willi', 'letters'] }]);
  await page.goto('./');
  await openSettings(page);
}

/** The next writing `times` into the storage fails. */
export const failWrites = (page: Page, times = 1) => page.evaluate((count) => {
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
export async function blockStorage(page: Page): Promise<() => Promise<void>> {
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

/** Lists may scroll up and down, but nothing sticks out sideways and no text is small. */
export async function expectReadable(page: Page): Promise<void> {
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

export const openSection = async (page: Page, name: string): Promise<void> => {
  await page.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name, exact: true }).tap();
  await expect(page.getByRole('heading', { name, exact: true, level: 2 })).toBeVisible();
};

/** From any page of the settings to that of `letter`. */
export async function openLetter(page: Page, letter: string): Promise<void> {
  await openSection(page, 'Buchstaben');
  await page.getByRole('button', { name: new RegExp(`^${letter}: `) }).tap();
  await expect(page.getByRole('heading', { name: `Buchstabe ${letter}` })).toBeVisible();
}

/** Goes to the page of a picture of `letter`. */
export async function openPicture(page: Page, letter: string, word: string): Promise<void> {
  await openLetter(page, letter);
  await row(page, word).tap();
  await expect(page.getByRole('heading', { name: word, exact: true })).toBeVisible();
}

export interface PhotoFile { name: string; mimeType: string; buffer: Buffer }

/**
 * A drawn face as a picture file; the left half of the background is red, the
 * right one blue. `turned` says in the metadata that it belongs a quarter turn
 * to the right, as cameras do.
 */
export async function drawPhoto(
  page: Page, width: number, height: number, { type = 'image/jpeg', turned = false } = {},
): Promise<PhotoFile> {
  const base64 = await page.evaluate(async ([w, h, mime]) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const context = canvas.getContext('2d')!;
    if (mime === 'image/jpeg') {
      context.fillStyle = '#c0392b';
      context.fillRect(0, 0, w / 2, h);
      context.fillStyle = '#2e6da4';
      context.fillRect(w / 2, 0, w / 2, h);
    }
    const r = Math.min(w, h) * 0.3;
    const [x, y] = [w / 2, h * 0.42];
    const disc = (cx: number, cy: number, radius: number, colour: string) => {
      context.beginPath();
      context.fillStyle = colour;
      context.arc(cx, cy, radius, 0, 7);
      context.fill();
    };
    disc(x, y, r, '#f2c9a1');
    disc(x - r * 0.35, y - r * 0.1, r * 0.1, '#333');
    disc(x + r * 0.35, y - r * 0.1, r * 0.1, '#333');
    context.beginPath();
    context.lineWidth = r * 0.08;
    context.arc(x, y + r * 0.1, r * 0.5, 0.4, 2.7);
    context.stroke();
    const blob = await new Promise<Blob>((resolve) => { canvas.toBlob((b) => resolve(b!), mime, 0.7); });
    const url = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsDataURL(blob);
    });
    canvas.width = 0;
    return url.slice(url.indexOf(',') + 1);
  }, [width, height, type] as const);
  let buffer = Buffer.from(base64, 'base64');
  if (turned) {
    // An EXIF segment with nothing but orientation 6, right after the start of the file.
    const exif = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000', 'hex');
    buffer = Buffer.concat([buffer.subarray(0, 2), exif, buffer.subarray(2)]);
  }
  return { name: 'foto', mimeType: type, buffer };
}

export interface StoredImage { width: number; height: number; mime: string; top: number[]; left: number[]; corner: number[] }

/** The images in the storage, with the colours of a few places. */
export const storedImages = (page: Page): Promise<StoredImage[]> => page.evaluate(async () => {
  const media = await new Promise<{ bytes: ArrayBuffer; mime: string }[]>((resolve) => {
    const request = indexedDB.open('alphabino');
    request.onsuccess = () => {
      const all = request.result.transaction('media').objectStore('media').getAll();
      all.onsuccess = () => { request.result.close(); resolve(all.result); };
    };
  });
  return Promise.all(media.filter((m) => m.mime.startsWith('image/')).map(async ({ bytes, mime }) => {
    const bitmap = await createImageBitmap(new Blob([bytes], { type: mime }));
    const canvas = Object.assign(document.createElement('canvas'), { width: bitmap.width, height: bitmap.height });
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    const at = (x: number, y: number) => [...context.getImageData(Math.floor(x), Math.floor(y), 1, 1).data].slice(0, 3);
    const { width, height } = bitmap;
    return { width, height, mime, top: at(width / 2, 3), left: at(3, height / 2), corner: at(3, 3) };
  }));
});
