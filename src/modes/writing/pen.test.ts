import { beforeEach, describe, expect, it } from 'vitest';
import type { Point } from '../../writing/path';
import { createPen } from './pen';
import type { Change, Pen } from './pen';

let changes: Change[];
let pen: Pen;
let now: number;

beforeEach(() => {
  changes = [];
  now = 1_000;
  pen = createPen((change) => changes.push(change));
});

const at = (x: number, y = 0): Point => ({ x, y });
const down = (id: number, x: number, type = 'touch', isPrimary = false) => pen.down({ id, type, isPrimary, time: now }, at(x));
const xs = () => pen.strokes.map((stroke) => stroke.map(({ x }) => x));

describe('createPen', () => {
  it('collects the points of a stroke, several at once as well', () => {
    down(1, 0, 'touch', true);
    pen.move(1, [at(5), at(10)]);
    expect(pen.current).toEqual([at(0), at(5), at(10)]);
    expect(pen.isDrawing).toBe(true);
    expect(pen.strokes).toEqual([]);
    pen.up(1, now);
    expect(xs()).toEqual([[0, 5, 10]]);
    expect(pen.current).toBeUndefined();
    expect(changes).toEqual(['begun', 'longer', 'ended']);
  });

  it('takes a tap for the dot of an i', () => {
    down(1, 0, 'touch', true);
    pen.up(1, now + 80);
    expect(xs()).toEqual([[0]]);
  });

  it('knows nothing of a mouse or pencil that only hovers', () => {
    pen.move(7, [at(1), at(50)]);
    pen.up(7, now);
    pen.cancel(7);
    expect(pen.strokes).toEqual([]);
    expect(changes).toEqual([]);
  });

  it('draws no line across to a second finger, and goes on with the first', () => {
    down(1, 0, 'touch', true);
    pen.move(1, [at(10)]);
    down(2, 500);
    pen.move(2, [at(520), at(540)]);
    pen.move(1, [at(20)]);
    pen.up(2, now);
    pen.move(1, [at(30)]);
    pen.up(1, now);
    expect(xs()).toEqual([[0, 10, 20, 30]]);
  });

  it('writes with the finger that moves, although the palm was there first', () => {
    down(1, 500, 'touch', true);
    pen.move(1, [at(501)]);
    down(2, 0);
    pen.move(2, [at(1), at(2)]);
    pen.move(2, [at(20)]);
    expect(pen.current).toEqual([at(0), at(1), at(2), at(20)]);
    // The palm slides a little, without the finger and then with the next stroke.
    pen.move(1, [at(530)]);
    pen.up(2, now);
    pen.move(1, [at(560)]);
    down(3, 40);
    pen.move(3, [at(80)]);
    pen.move(1, [at(600)]);
    pen.up(3, now);
    pen.up(1, now);
    expect(xs()).toEqual([[0, 1, 2, 20], [40, 80]]);
  });

  it('keeps the stroke of the finger when the palm comes down right after it', () => {
    down(1, 0, 'touch', true);
    down(2, 500);
    pen.move(1, [at(15)]);
    pen.up(2, now);
    pen.up(1, now);
    expect(xs()).toEqual([[0, 15]]);
  });

  it('sets a dot beside a resting palm, which leaves none itself', () => {
    down(1, 500, 'touch', true);
    now += 2_000;
    down(2, 0);
    pen.up(2, now + 90);
    expect(xs()).toEqual([[0]]);
    down(3, 10);
    pen.up(1, now + 500);
    pen.move(3, [at(40)]);
    pen.up(3, now + 900);
    expect(xs()).toEqual([[0], [10, 40]]);
  });

  it('prefers the pencil to the hand that lies there, and to what that has drawn', () => {
    down(1, 500, 'touch', true);
    pen.move(1, [at(540)]);
    down(9, 0, 'pen', true);
    expect(pen.current).toEqual([at(0)]);
    pen.move(1, [at(560)]);
    pen.move(9, [at(30)]);
    down(2, 300);
    pen.move(2, [at(350)]);
    pen.up(9, now);
    pen.up(1, now);
    pen.up(2, now);
    expect(xs()).toEqual([[0, 30]]);
    expect(changes).toContain('redraw');
  });

  it('takes no touch for a while after the pencil was used, but then again', () => {
    down(9, 0, 'pen', true);
    pen.up(9, now);
    now += 1_500;
    down(1, 500, 'touch', true);
    pen.move(1, [at(560)]);
    pen.up(1, now);
    expect(xs()).toEqual([[0]]);
    now += 6_000;
    down(2, 10, 'touch', true);
    pen.move(2, [at(60)]);
    pen.up(2, now);
    expect(xs()).toEqual([[0], [10, 60]]);
  });

  it('leaves nothing of a stroke that the system took away', () => {
    down(1, 0, 'touch', true);
    pen.move(1, [at(30)]);
    pen.up(1, now);
    down(2, 0, 'touch', true);
    pen.move(2, [at(60)]);
    pen.cancel(2);
    expect(xs()).toEqual([[0, 30]]);
    expect(pen.current).toBeUndefined();
    expect(pen.isDrawing).toBe(false);
    expect(changes.at(-1)).toBe('redraw');
    down(3, 5, 'touch', true);
    pen.move(3, [at(50)]);
    pen.cancelAll();
    expect([pen.current, pen.isDrawing]).toEqual([undefined, false]);
    down(4, 7, 'touch', true);
    pen.move(4, [at(70)]);
    pen.up(4, now);
    expect(xs()).toEqual([[0, 30], [7, 70]]);
  });

  it('goes on after a finger whose lifting was never reported', () => {
    down(1, 0, 'touch', true);
    pen.move(1, [at(30)]);
    // The first finger of all: there cannot be another one any more.
    down(2, 100, 'touch', true);
    pen.move(2, [at(140)]);
    pen.up(2, now);
    expect(xs()).toEqual([[0, 30], [100, 140]]);
  });

  it('is only drawing once the finger has moved, so that a resting hand stops nothing', () => {
    down(1, 0, 'touch', true);
    expect(pen.isDrawing).toBe(false);
    pen.move(1, [at(1)]);
    expect(pen.isDrawing).toBe(false);
    pen.move(1, [at(9)]);
    expect(pen.isDrawing).toBe(true);
  });

  it('forgets everything when it is cleared, also the stroke that is being drawn', () => {
    down(1, 0, 'touch', true);
    pen.move(1, [at(30)]);
    pen.up(1, now);
    down(2, 0, 'touch', true);
    pen.move(2, [at(60)]);
    pen.clear();
    pen.move(2, [at(90)]);
    pen.up(2, now);
    expect([pen.strokes, pen.current]).toEqual([[], undefined]);
    expect(changes.at(-1)).toBe('redraw');
  });
});
