import { describe, expect, it } from 'vitest';
import { checkLetter, checkPair, checkTraced } from '../../writing/check';
import { LINES } from '../../writing/lines';
import { FORMS } from '../../writing/shapes';
import { frameFor, modelOf, viewOf } from './model';

const CAPITALS = FORMS.filter((form) => form === form.toUpperCase());
const pairs = CAPITALS.map((letter) => [letter, letter.toLowerCase()]);
const pointsOf = (forms: string[]) => modelOf(forms).map(({ points }) => points);

describe('modelOf', () => {
  it('puts every letter into the middle of its frame, with space on all sides', () => {
    const frame = frameFor(1);
    for (const form of FORMS) {
      const all = pointsOf([form]).flat();
      const [left, right] = [Math.min(...all.map(({ x }) => x)), Math.max(...all.map(({ x }) => x))];
      expect(left + right, form).toBeCloseTo(0, 1);
      expect(left - frame.left, form).toBeGreaterThan(8);
      expect(frame.left + frame.width - right, form).toBeGreaterThan(8);
    }
    expect(frame.top).toBeLessThan(LINES.ascender - 8);
    expect(frame.top + frame.height).toBeGreaterThan(LINES.descender + 8);
  });

  it('puts capital and small letter side by side, far enough apart to be told from each other', () => {
    const frame = frameFor(2);
    for (const pair of pairs) {
      const all = modelOf(pair);
      const count = modelOf([pair[0]!]).length;
      const [capital, small] = [all.slice(0, count), all.slice(count)].map((strokes) => strokes.flatMap(({ points }) => points.map(({ x }) => x)));
      expect(Math.min(...small!) - Math.max(...capital!), pair.join()).toBeGreaterThan(14);
      expect(Math.min(...capital!) - frame.left, pair.join()).toBeGreaterThan(5);
      expect(frame.left + frame.width - Math.max(...small!), pair.join()).toBeGreaterThan(5);
    }
  });

  it('is what the check takes for the letter', () => {
    for (const form of FORMS) {
      expect(checkLetter(pointsOf([form]), form), form).toBe('fits');
      expect(checkTraced(pointsOf([form]), pointsOf([form])), form).toBe('fits');
    }
    for (const pair of pairs) expect(checkPair(pointsOf(pair), pair[0]!).verdict, pair.join()).toBe('fits');
  });

  it('can be drawn: the path moved by x runs through the points', () => {
    for (const { path, x, points } of modelOf(['I', 'i'])) {
      const [, startX, startY] = /^M(-?[\d.]+) (-?[\d.]+)/.exec(path)!;
      expect(points[0]!.x).toBeCloseTo(Number(startX) + x);
      expect(points[0]!.y).toBe(Number(startY));
    }
    expect(modelOf(['I', 'i'])).toHaveLength(5);
  });
});

describe('viewOf', () => {
  const frame = { left: -50, top: -90, width: 100, height: 125 };

  it('shows the whole frame as large as possible, in the middle', () => {
    expect(viewOf(frame, 200, 500)).toEqual({ scale: 2, left: -50, top: -90 - 62.5 });
    expect(viewOf(frame, 500, 250)).toEqual({ scale: 2, left: -125, top: -90 });
  });

  it('does not divide by nothing while the field has no size', () => {
    for (const value of Object.values(viewOf(frame, 0, 0))) expect(Number.isFinite(value)).toBe(true);
    expect(viewOf(frame, 0, 0).scale).toBeGreaterThan(0);
  });
});
