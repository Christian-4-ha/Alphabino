import { describe, expect, it } from 'vitest';
import { cloudOf, compare } from './compare';
import type { Point } from './path';
import { pointsOf } from './path';
import { shapeOf } from './shapes';

const linesOf = (form: string): Point[][] => shapeOf(form).strokes.map(({ points }) => [...points]);
const moved = (lines: Point[][], by: (point: Point) => Point): Point[][] => lines.map((line) => line.map(by));
const match = (drawing: Point[][], form: string) => compare(cloudOf(drawing), cloudOf(linesOf(form)))!;

describe('comparing a drawing with a shape', () => {
  it('costs nothing for the same, wherever and however large it is', () => {
    expect(match(linesOf('R'), 'R').cost).toBeLessThan(0.001);
    expect(match(moved(linesOf('R'), ({ x, y }) => ({ x: 3 * x - 200, y: 2.6 * y + 90 })), 'R').cost).toBeLessThan(0.01);
  });

  it('allows for a letter leaning over, but not for one lying down', () => {
    const turned = (degrees: number): Point[][] => {
      const [sin, cos] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];
      return moved(linesOf('T'), ({ x, y }) => ({ x: x * cos - y * sin, y: x * sin + y * cos }));
    };
    expect(match(turned(15), 'T').cost).toBeLessThan(0.02);
    expect(match(turned(90), 'T').cost).toBeGreaterThan(0.2);
  });

  it('does not care for the order, direction and number of the lines', () => {
    const [stem, top, middle, bottom] = linesOf('E') as [Point[], Point[], Point[], Point[]];
    const other = [bottom.reverse(), stem.slice(20), middle, stem.slice(0, 21).reverse(), top];
    expect(match(other, 'E').cost).toBeLessThan(0.005);
  });

  it('tells what is missing from what is too much', () => {
    const [stem, top, middle, bottom] = linesOf('E') as [Point[], Point[], Point[], Point[]];
    const less = match([stem, top, middle], 'E');
    expect(less.gap).toBeGreaterThan(0.3);
    expect(less.excess).toBe(0);
    const more = match([stem, top, middle, bottom], 'F');
    expect(more.gap).toBe(0);
    expect(more.excess).toBeGreaterThan(0.3);
  });

  it('gives up early on what is far off, if told to', () => {
    const [drawing, shape] = [cloudOf(linesOf('W')), cloudOf(linesOf('I'))];
    expect(compare(drawing, shape, 0.01)).toBeUndefined();
    expect(compare(drawing, shape)!.cost).toBeGreaterThan(0.1);
  });

  it('manages with lines that go nowhere and points on the same spot', () => {
    const spot = { x: 5, y: 5 };
    const line = pointsOf('M0 0L0 40');
    expect(match([[spot, spot, spot], [line[0]!, ...line, line.at(-1)!]], 'l').cost).toBeLessThan(0.3);
  });
});
