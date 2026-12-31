import { beforeEach, describe, expect, it } from 'vitest';
import { seeded } from '../../learning/seeded.testkit';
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

/** What a contact does, by when. */
type Step = [time: number, act: () => void];

const FINGER = 45;
const FLAT_FINGER = 55;
const HAND = 110;

/** Contact `id` comes down at `from` and goes to `to`, ten times within `ms`. */
const line = (id: number, time: number, from: number, to: number, ms = 600, size = 1): Step[] => [
  [time, () => down(id, from, 'touch', false, size)],
  ...goOn(id, time, from, to, ms, size),
];
const goOn = (id: number, time: number, from: number, to: number, ms = 600, size = 1): Step[] => Array.from({ length: 10 }, (_, i): Step =>
  [time + (ms * (i + 1)) / 10, () => move(id, [at(from + ((to - from) * (i + 1)) / 10)], size)]);
const lift = (id: number, time: number): Step => [time, () => pen.up(id, now)];
const stroke = (id: number, time: number, from: number, to: number, ms = 600, size = 1): Step[] => [...line(id, time, from, to, ms, size), lift(id, time + ms)];
const tap = (id: number, time: number, x: number, ms = 100): Step[] => [[time, () => down(id, x)], lift(id, time + ms)];
/** The four strokes of an E, one every second. */
const writtenE = (time: number, size = 1): Step[] => [70, 36, 32, 38].flatMap((length, i) => stroke(10 + i, time + 1_000 * i, 0, length, 600, size));
const E = [[0, 70], [0, 36], [0, 32], [0, 38]];

/** Plays `steps`; gives the beginning and the end of each stroke, and of the one to be seen that is not finished. */
function play(steps: Step[]): { strokes: number[][]; current: number[] | undefined } {
  for (const [time, act] of [...steps].sort(([a], [b]) => a - b)) {
    now = 10_000 + time;
    act();
  }
  const ends = (points: readonly Point[]) => [points[0]!.x, points.at(-1)!.x];
  return { strokes: pen.strokes.map(ends), current: pen.current && ends(pen.current) };
}

describe('a finger beside another contact', () => {
  // Everything of the hand happens at 500 and farther on.
  const cases: { name: string; steps: Step[]; strokes: number[][]; current?: number[] }[] = [
    // The child's own stroke stays.
    { name: 'pauses early in a stroke while another finger taps', strokes: [[200, 200], [0, 60]],
      steps: [...line(1, 0, 0, 18), ...tap(2, 1_100, 200), ...goOn(1, 1_500, 18, 60), lift(1, 2_200)] },
    { name: 'pauses early in a stroke while another finger touches the field and stays', strokes: [[0, 60]],
      steps: [...line(1, 0, 0, 18), [1_100, () => down(2, 200)], ...goOn(1, 2_500, 18, 60), lift(1, 3_200), lift(2, 4_000)] },
    { name: 'pauses early in a stroke while another finger trembles', strokes: [[0, 60]], current: undefined,
      steps: [...line(1, 0, 0, 18), ...line(2, 1_100, 200, 210), ...goOn(1, 2_500, 18, 60), lift(1, 3_200)] },
    { name: 'pauses and is to be seen all the while', strokes: [[200, 200]], current: [0, 18],
      steps: [...line(1, 0, 0, 18), ...tap(2, 1_100, 200)] },
    { name: 'goes on although another one has written meanwhile, but too late', strokes: [[200, 240]],
      steps: [...line(1, 0, 0, 18), ...stroke(2, 1_100, 200, 240), ...goOn(1, 2_500, 18, 60), lift(1, 3_200)] },
    { name: 'goes on although another one has written meanwhile and stays', strokes: [[0, 60], [200, 240]],
      steps: [...line(1, 0, 0, 18), ...line(2, 1_100, 200, 240), ...goOn(1, 2_500, 18, 60), lift(1, 3_200), lift(2, 4_000)] },
    { name: 'is pressed flat, and another one moves a little', strokes: [[0, 70]],
      steps: [...line(1, 0, 0, 40, 600, FLAT_FINGER), ...line(2, 500, 200, 204, 100, 25), ...goOn(1, 700, 40, 70, 600, FLAT_FINGER), lift(1, 1_400), lift(2, 1_500)] },
    { name: 'is pressed flat, and another one slides', strokes: [[0, 70]],
      steps: [...line(1, 0, 0, 40, 600, FLAT_FINGER), ...line(2, 300, 200, 240, 600, 25), ...goOn(1, 610, 40, 70, 600, FLAT_FINGER), lift(1, 1_400), lift(2, 1_500)] },
    { name: 'is as large as a hand, but has come far, and pauses', strokes: [[200, 240], [0, 90]],
      steps: [...line(1, 0, 0, 60, 600, HAND), ...stroke(2, 1_200, 200, 240, 600, FINGER), ...goOn(1, 2_500, 60, 90, 600, HAND), lift(1, 3_200)] },
    { name: 'writes while another one slides', strokes: [[0, 70]],
      steps: [...stroke(1, 0, 0, 70, 1_000), ...stroke(2, 200, 200, 240)] },
    { name: 'pauses while the hand settles', strokes: [[0, 70]],
      steps: [...line(1, 0, 0, 18, 600, FINGER), ...stroke(2, 1_100, 500, 560, 600, HAND), ...goOn(1, 2_000, 18, 70, 600, FINGER), lift(1, 2_700)] },
    // The hand leaves nothing.
    { name: 'writes beside a hand that lies still', strokes: E,
      steps: [[0, () => down(1, 500)], ...writtenE(1_000), lift(1, 6_000)] },
    { name: 'writes beside a hand that has slid while it settled', strokes: E,
      steps: [...line(1, 0, 500, 512, 200), ...writtenE(1_000), lift(1, 6_000)] },
    { name: 'writes beside a hand that has slid and is slid along afterwards', strokes: E,
      steps: [...line(1, 0, 500, 512, 200), ...writtenE(1_000), ...[0, 1, 2, 3].flatMap((i) => goOn(1, 1_500 + 1_000 * i, 512 + 10 * i, 522 + 10 * i, 300)), lift(1, 6_000)] },
    { name: 'writes beside a hand that lies still and is slid along afterwards', strokes: E,
      steps: [[0, () => down(1, 500)], ...writtenE(1_000), ...[0, 1, 2, 3].flatMap((i) => goOn(1, 1_300 + 1_000 * i, 500 + 10 * i, 510 + 10 * i, 300)), lift(1, 6_000)] },
    { name: 'writes beside a large hand that never stops sliding', strokes: E,
      steps: [...line(1, 0, 500, 530, 900, HAND), ...writtenE(1_000, FINGER), ...goOn(1, 1_000, 530, 570, 4_000, HAND), lift(1, 6_000)] },
    // Nobody can know: both.
    { name: 'writes beside something that has come far and lies there', strokes: [...E, [500, 540]],
      steps: [...line(1, 0, 500, 540, 400), ...writtenE(1_000), lift(1, 6_000)] },
  ];

  it.each(cases)('$name', ({ steps, strokes, current }) => {
    const played = play(steps);
    expect(played.strokes.map((ends) => ends.map(Math.round))).toEqual(strokes);
    expect(played.current).toEqual(current);
  });

  it.each([['of unknown size', 1, 1], ['known by their sizes', FINGER, HAND]])('writes letters beside a hand that moves on between the strokes, %s', (_, finger, hand) => {
    const steps = [...line(1, 0, 500, 512, 200, hand), ...writtenE(1_000, finger)];
    const movedOn = [0, 1, 2, 3].flatMap((i) => goOn(1, 1_620 + 1_000 * i, 512 + 25 * i, 537 + 25 * i, 350, hand));
    // In the end it is pulled away.
    expect(play([...steps, ...movedOn, ...goOn(1, 5_000, 612, 670, 300, hand), lift(1, 5_400)])).toEqual({ strokes: E, current: undefined });
    expect(pen.isDrawing).toBe(false);
  });

  it('is there as a whole when the system takes away the stroke of the one it gave way to', () => {
    play([...line(1, 0, 0, 18), ...line(2, 1_100, 200, 240), [1_800, () => pen.cancel(2)], ...goOn(1, 2_500, 18, 60)]);
    expect(pen.current!.map(({ x }) => Math.round(x))).toEqual([0, 2, 4, 5, 7, 9, 11, 13, 14, 16, 18, 22, 26, 31, 35, 39, 43, 47, 52, 56, 60]);
  });
});

describe('what is to be seen', () => {
  /** Paints like the field: goes on where it stopped unless it is told to begin anew. */
  function watched(): { pen: Pen; painted: () => Set<Point> } {
    let painted = new Set<Point>();
    let drawn = 0;
    const paint = (points: readonly Point[], from = 0) => points.slice(from).forEach((point) => painted.add(point));
    const goesOn = () => {
      paint(own.current!, drawn);
      drawn = own.current!.length - 1;
    };
    const own = createPen((change) => {
      if (change === 'begun') drawn = 0;
      if (change === 'begun' || change === 'longer') goesOn();
      if (change !== 'redraw') return;
      painted = new Set();
      drawn = 0;
      own.strokes.forEach((points) => paint(points));
      if (own.current) goesOn();
    });
    return { pen: own, painted: () => painted };
  }

  it('is always what is stored and the stroke being written, whatever happens', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const random = seeded(seed);
      const pick = <T>(all: readonly T[]): T => all[Math.floor(random() * all.length)]!;
      const { pen: own, painted } = watched();
      const places = new Map<number, Point>();
      let time = 10_000;
      for (let id = 0, step = 0; step < 120; step++) {
        time += pick([0, 20, 100, 500, 900]);
        const what = random();
        const known = places.size > 0 ? pick([...places.keys()]) : undefined;
        if (known === undefined || (what < 0.15 && places.size < 4)) {
          const point = at(100 * random(), 100 * random());
          own.down({ id: ++id, type: random() < 0.03 ? 'pen' : 'touch', isPrimary: places.size === 0 || random() < 0.03, time, size: pick([1, 45, 110]) }, point);
          places.set(id, point);
        } else if (what < 0.8) {
          const { x, y } = places.get(known)!;
          const point = at(x + 24 * random() - 8, y + 24 * random() - 8);
          own.move(known, [point], time, 1);
          places.set(known, point);
        } else {
          if (what < 0.93) own.up(known, time);
          else own.cancel(known);
          places.delete(known);
        }
        const stored = new Set([...own.strokes, own.current ?? []].flat());
        if (painted().size !== stored.size || [...stored].some((point) => !painted().has(point))) throw new Error(`Not the same, seed ${seed}, step ${step}`);
      }
    }
  });
});
