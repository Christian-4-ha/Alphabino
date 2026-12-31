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
const down = (id: number, x: number, type = 'touch', isPrimary = false, size = 1) => pen.down({ id, type, isPrimary, time: now, size }, at(x));
const move = (id: number, points: Point[], size = 1) => pen.move(id, points, now, size);
const xs = () => pen.strokes.map((stroke) => stroke.map(({ x }) => x));

describe('createPen', () => {
  it('collects the points of a stroke, several at once as well', () => {
    down(1, 0, 'touch', true);
    move(1, [at(5), at(10)]);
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
    move(7, [at(1), at(50)]);
    pen.up(7, now);
    pen.cancel(7);
    expect(pen.strokes).toEqual([]);
    expect(changes).toEqual([]);
  });

  it('draws no line across to a second finger, and goes on with the first', () => {
    down(1, 0, 'touch', true);
    move(1, [at(10)]);
    down(2, 500);
    move(2, [at(520), at(540)]);
    move(1, [at(20)]);
    pen.up(2, now);
    move(1, [at(30)]);
    pen.up(1, now);
    expect(xs()).toEqual([[0, 10, 20, 30]]);
  });

  it('writes with the finger that moves, although the palm was there first', () => {
    down(1, 500, 'touch', true);
    move(1, [at(501)]);
    down(2, 0);
    move(2, [at(1), at(2)]);
    move(2, [at(20)]);
    expect(pen.current).toEqual([at(0), at(1), at(2), at(20)]);
    // The palm slides a little, without the finger and then with the next stroke.
    move(1, [at(530)]);
    pen.up(2, now);
    move(1, [at(560)]);
    down(3, 40);
    move(3, [at(80)]);
    move(1, [at(600)]);
    pen.up(3, now);
    pen.up(1, now);
    expect(xs()).toEqual([[0, 1, 2, 20], [40, 80]]);
  });

  it('keeps the stroke of the finger when the palm comes down right after it', () => {
    down(1, 0, 'touch', true);
    down(2, 500);
    move(1, [at(15)]);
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
    move(3, [at(40)]);
    pen.up(3, now + 900);
    expect(xs()).toEqual([[0], [10, 40]]);
  });

  it('prefers the pencil to the hand that lies there, and to what that has drawn', () => {
    down(1, 500, 'touch', true);
    move(1, [at(540)]);
    down(9, 0, 'pen', true);
    expect(pen.current).toEqual([at(0)]);
    move(1, [at(560)]);
    move(9, [at(30)]);
    down(2, 300);
    move(2, [at(350)]);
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
    move(1, [at(560)]);
    pen.up(1, now);
    expect(xs()).toEqual([[0]]);
    now += 6_000;
    down(2, 10, 'touch', true);
    move(2, [at(60)]);
    pen.up(2, now);
    expect(xs()).toEqual([[0], [10, 60]]);
  });

  it('leaves nothing of a stroke that the system took away', () => {
    down(1, 0, 'touch', true);
    move(1, [at(30)]);
    pen.up(1, now);
    down(2, 0, 'touch', true);
    move(2, [at(60)]);
    pen.cancel(2);
    expect(xs()).toEqual([[0, 30]]);
    expect(pen.current).toBeUndefined();
    expect(pen.isDrawing).toBe(false);
    expect(changes.at(-1)).toBe('redraw');
    down(3, 5, 'touch', true);
    move(3, [at(50)]);
    pen.cancelAll();
    expect([pen.current, pen.isDrawing]).toEqual([undefined, false]);
    down(4, 7, 'touch', true);
    move(4, [at(70)]);
    pen.up(4, now);
    expect(xs()).toEqual([[0, 30], [7, 70]]);
  });

  it('goes on after a finger whose lifting was never reported', () => {
    down(1, 0, 'touch', true);
    move(1, [at(30)]);
    // The first finger of all: there cannot be another one any more.
    down(2, 100, 'touch', true);
    move(2, [at(140)]);
    pen.up(2, now);
    expect(xs()).toEqual([[0, 30], [100, 140]]);
  });

  it('is only drawing once the finger has moved, so that a resting hand stops nothing', () => {
    down(1, 0, 'touch', true);
    expect(pen.isDrawing).toBe(false);
    move(1, [at(1)]);
    expect(pen.isDrawing).toBe(false);
    move(1, [at(9)]);
    expect(pen.isDrawing).toBe(true);
  });

  it('gives way to the finger when the hand that slid while settling lies still', () => {
    down(1, 500, 'touch', true);
    move(1, [at(506), at(512)]);
    now += 600;
    down(2, 0);
    move(2, [at(5), at(10)]);
    expect(pen.current).toEqual([at(500), at(506), at(512)]);
    move(2, [at(30)]);
    expect(pen.current).toEqual([at(0), at(5), at(10), at(30)]);
    expect(changes.at(-1)).toBe('redraw');
    // It goes on sliding a little and is lifted some time.
    move(1, [at(560)]);
    pen.up(2, now);
    down(3, 40);
    move(3, [at(80)]);
    pen.up(1, now);
    pen.up(3, now);
    expect(xs()).toEqual([[0, 5, 10, 30], [40, 80]]);
  });

  it('takes a short stroke or a dot beside such a hand when it is finished', () => {
    down(1, 500, 'touch', true);
    move(1, [at(515)]);
    now += 600;
    down(2, 0);
    move(2, [at(10)]);
    pen.up(2, now);
    expect(xs()).toEqual([[0, 10]]);
    expect(pen.current).toBeUndefined();
    down(3, 40);
    pen.up(3, now + 80);
    expect(xs()).toEqual([[0, 10], [40]]);
  });

  it('knows a hand by its size, even while it goes on sliding', () => {
    down(1, 500, 'touch', true, 60);
    move(1, [at(540)], 110);
    down(2, 0, 'touch', false, 40);
    move(2, [at(6)], 40);
    move(1, [at(560)], 110);
    move(2, [at(30)], 42);
    pen.up(2, now);
    pen.up(1, now);
    expect(xs()).toEqual([[0, 6, 30]]);
  });

  it('never gives way to a hand, nor to a second finger while the first one writes or has written', () => {
    down(1, 0, 'touch', true, 40);
    move(1, [at(10)], 40);
    now += 600;
    // The hand settles while the finger pauses.
    down(2, 500, 'touch', false, 110);
    move(2, [at(560)], 110);
    pen.up(2, now);
    move(1, [at(15)], 40);
    down(3, 300, 'touch', false, 40);
    move(3, [at(340)], 40);
    expect(pen.current).toEqual([at(0), at(10), at(15)]);
    move(1, [at(60)], 40);
    now += 600;
    // A long stroke is no hand that settles, however long the finger pauses.
    move(3, [at(400)], 40);
    pen.up(3, now);
    move(1, [at(70)], 40);
    pen.up(1, now);
    expect(xs()).toEqual([[0, 10, 15, 60, 70]]);
  });

  it('goes on with the finger when the system finds out that the first contact was a hand', () => {
    down(1, 500, 'touch', true);
    move(1, [at(540)]);
    down(2, 0);
    move(2, [at(30)]);
    pen.cancel(1);
    expect(pen.current).toEqual([at(0), at(30)]);
    pen.up(2, now);
    expect(xs()).toEqual([[0, 30]]);
  });

  it('knows whether somebody is writing at the moment, or only lies there', () => {
    down(1, 0, 'touch', true);
    move(1, [at(12)]);
    expect(pen.isWriting(now + 100)).toBe(true);
    now += 600;
    move(1, [at(13)]);
    expect([pen.isDrawing, pen.isWriting(now)]).toEqual([true, false]);
    move(1, [at(20)]);
    expect(pen.isWriting(now)).toBe(true);
    pen.up(1, now);
    expect(pen.isWriting(now)).toBe(false);
  });

  it('forgets everything when it is cleared, also the stroke that is being drawn', () => {
    down(1, 0, 'touch', true);
    move(1, [at(30)]);
    pen.up(1, now);
    down(2, 0, 'touch', true);
    move(2, [at(60)]);
    pen.clear();
    move(2, [at(90)]);
    pen.up(2, now);
    expect([pen.strokes, pen.current]).toEqual([[], undefined]);
    expect(changes.at(-1)).toBe('redraw');
  });
});
