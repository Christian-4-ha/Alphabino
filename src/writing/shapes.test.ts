import { describe, expect, it } from 'vitest';
import { getContent } from '../content';
import { LINES } from './lines';
import { alternativesOf, shapeOf } from './shapes';
import type { Point } from './path';
import { pointsOf } from './path';

const capitals = getContent('de').letters as string[];
const small = capitals.map((letter) => letter.toLowerCase());
const all = [...capitals, ...small];
/** Half the width of the line that is drawn, so to speak: that far a shape may end from the writing line it stands on. */
const NEAR = 3;

const inkOf = (form: string): Point[] => shapeOf(form).strokes.flatMap(({ points }) => points);
const top = (form: string): number => Math.min(...inkOf(form).map(({ y }) => y));
const bottom = (form: string): number => Math.max(...inkOf(form).map(({ y }) => y));

describe('the points of a path', () => {
  it('follow straight lines and curves without big steps', () => {
    const points = pointsOf('M0 0L30 0C30 20 20 30 0 30');
    expect(points[0]).toEqual({ x: 0, y: 0 });
    expect(points.at(-1)).toEqual({ x: 0, y: 30 });
    expect(points).toContainEqual({ x: 30, y: 0 });
    for (const [i, { x, y }] of points.slice(1).entries()) expect(Math.hypot(x - points[i]!.x, y - points[i]!.y)).toBeLessThan(4);
  });

  it('are a single one for a dot', () => {
    expect(pointsOf('M15 -67.5h0')).toEqual([{ x: 15, y: -67.5 }]);
  });

  it('refuse what they cannot read', () => {
    expect(() => pointsOf('M0 0A5 5 0 0 1 9 9')).toThrow();
  });
});

describe('the shapes', () => {
  it('exist for every letter, and for nothing else', () => {
    for (const form of all) expect(shapeOf(form).strokes.length, form).toBeGreaterThan(0);
    expect(() => shapeOf('ß')).toThrow();
  });

  it('stand on the writing lines', () => {
    for (const form of all) {
      const hangs = 'gjpqy'.includes(form);
      const expected = hangs ? LINES.descender : LINES.base;
      // The tail of the Q goes a little below the line.
      if (form !== 'Q') expect(Math.abs(bottom(form) - expected), form).toBeLessThan(NEAR);
    }
    for (const form of 'acegmnopqrsuvwxyz') expect(Math.abs(top(form) - LINES.middle), form).toBeLessThan(NEAR);
    for (const form of 'bdfhkl') expect(Math.abs(top(form) - LINES.ascender), form).toBeLessThan(NEAR);
    for (const form of capitals) expect(top(form), form).toBe(-70);
  });

  it('begin where children are taught to begin: at the top, and to the left of what is round', () => {
    for (const form of all) {
      const [first] = shapeOf(form).strokes;
      const { x, y } = first!.points[0]!;
      if (form !== 'e') expect(y, form).toBeLessThan((top(form) + bottom(form)) / 2);
      if ('CGOQSacdgoqs'.includes(form)) expect(first!.points[3]!.x, form).toBeLessThan(x);
    }
    expect(shapeOf('E').strokes).toHaveLength(4);
    expect(shapeOf('i').strokes.map(({ points }) => points.length > 1)).toEqual([true, false]);
  });

  it('have other forms where children learn them', () => {
    for (const form of 'IJMZaltuyz') expect(alternativesOf(form).length, form).toBeGreaterThan(0);
    expect(alternativesOf('O')).toEqual([]);
    for (const form of all) for (const strokes of alternativesOf(form)) expect(strokes.flat().length, form).toBeGreaterThan(1);
  });
});
