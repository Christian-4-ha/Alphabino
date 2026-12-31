import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { modelOf } from '../src/modes/writing/model';
import type { Point } from '../src/writing/path';
import { store, child } from './helpers';
import { button } from './settings-helpers';

export type Hand = 'touch' | 'pen' | 'mouse';
/** One movement, in the units of the writing lines. */
export type Stroke = readonly Point[];

/** The strokes of a letter, or of capital and small letter side by side, as the app shows them. */
export const strokesOf = (...forms: string[]): Stroke[] => modelOf(forms).map(({ points }) => points);
export const moved = (strokes: Stroke[], dx: number, dy = 0): Stroke[] =>
  strokes.map((points) => points.map(({ x, y }) => ({ x: x + dx, y: y + dy })));

export interface PointerStep {
  type: 'down' | 'move' | 'up' | 'cancel';
  id: number;
  at: Point;
  hand?: Hand;
  isPrimary?: boolean;
}

/**
 * Sends events of pointers to the writing field, in the units of its lines.
 * Playwright itself only knows taps outside of Chromium, and no pencil at all.
 */
export async function send(page: Page, steps: PointerStep[]): Promise<void> {
  await page.evaluate((all) => {
    const field = document.querySelector<HTMLElement>('.field')!;
    const paper = field.querySelector<SVGSVGElement>('.field__paper')!;
    const { left, top, width, height } = field.getBoundingClientRect();
    const box = paper.viewBox.baseVal;
    const scale = Math.min(width / box.width, height / box.height);
    for (const { type, id, at, hand = 'touch', isPrimary = true } of all) {
      const target = document.elementFromPoint(left + width / 2, top + height / 2);
      // Like a finger: what covers the field gets the event instead of it.
      if (type === 'down' && !field.contains(target)) throw new Error('The field is covered');
      field.dispatchEvent(new PointerEvent(`pointer${type}`, {
        pointerId: id, pointerType: hand, isPrimary, bubbles: true, cancelable: true, button: type === 'move' ? -1 : 0,
        clientX: left + width / 2 + (at.x - box.x - box.width / 2) * scale,
        clientY: top + height / 2 + (at.y - box.y - box.height / 2) * scale,
      }));
    }
  }, steps);
}

let nextId = 100;
/** Writes one stroke after the other, lifting the finger in between. */
export async function write(page: Page, strokes: Stroke[], { hand = 'touch', gap = 0 }: { hand?: Hand; gap?: number } = {}): Promise<void> {
  for (const points of strokes) {
    const id = nextId++;
    await send(page, [
      { type: 'down', id, hand, at: points[0]! },
      ...points.slice(1).map((at): PointerStep => ({ type: 'move', id, hand, at })),
      { type: 'up', id, hand, at: points.at(-1)! },
    ]);
    if (gap) await page.waitForTimeout(gap);
  }
}

/** From the menu into the game. */
export async function openWriting(page: Page, variant = 'Frei', way = 'Groß'): Promise<void> {
  await button(page, 'Buchstaben schreiben').tap();
  await button(page, variant).tap();
  await button(page, way).tap();
  await expect(page.locator('.field')).toBeVisible();
  await button(page, 'Fertig').click({ trial: true });
}

/** Opens the game for a child whose letters are `active`. */
export async function startWriting(page: Page, active: string[], variant?: string, way?: string): Promise<void> {
  await page.goto('./');
  await expect(page.getByLabel('Name des Kindes')).toBeVisible();
  await store(page, [{ store: 'profiles', value: child('Willi', { active }) }]);
  await page.goto('./');
  await button(page, 'Willi').tap();
  await openWriting(page, variant, way);
}

/** Whether there is ink of the child at a place in the units of the writing lines. */
export const hasInkAt = (page: Page, at: Point): Promise<boolean> => page.evaluate(({ x, y }) => {
  const canvas = document.querySelector<HTMLCanvasElement>('.field__ink:not(.is-fading)')!;
  const box = document.querySelector<SVGSVGElement>('.field__paper')!.viewBox.baseVal;
  const scale = Math.min(canvas.width / box.width, canvas.height / box.height);
  const [left, top] = [canvas.width / 2 + (x - box.x - box.width / 2) * scale, canvas.height / 2 + (y - box.y - box.height / 2) * scale];
  return canvas.getContext('2d')!.getImageData(Math.round(left), Math.round(top), 1, 1).data[3]! > 200;
}, at);

/** The number of pixels with ink. */
export const inkAmount = (page: Page): Promise<number> => page.evaluate(() => {
  const canvas = document.querySelector<HTMLCanvasElement>('.field__ink:not(.is-fading)')!;
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
  let count = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]! > 0) count++;
  return count;
});
