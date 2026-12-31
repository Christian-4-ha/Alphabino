import type { Point } from './path';
import { alternativesOf, shapeOf } from './shapes';

/*
 * Letters as children might write them, made from the shapes. Nothing in the
 * check knows how the distortions here are made: it only allows for a letter
 * being moved, stretched and tilted as a whole, and for being near its shape.
 */

type Random = () => number;
export type Ink = Point[][];
export type Level = 'light' | 'medium' | 'strong';

/** Every value is the largest one that occurs, or its likelihood. Lengths are in shares of the height of a letter. */
interface Distortion {
  shift: number;
  /** Factor for the whole letter, and for its width against its height. */
  scale: number;
  stretch: number;
  /** Degrees. */
  rotation: number;
  slant: number;
  /** Everything bends smoothly, as if drawn on rubber. */
  bend: number;
  /** Parts grow at the cost of others: a small belly on a long stem, a short second hill. */
  proportion: number;
  /** Likelihood that what is round becomes a few straight lines, and that corners become round. */
  angular: number;
  rounded: number;
  /** Every stroke is a little off its place, size and direction. */
  strokeShift: number;
  strokeScale: number;
  strokeRotation: number;
  /** A line that trembles slowly, and quickly. */
  wobble: number;
  jitter: number;
  /** Ends that go too far or stop too early. */
  ends: number;
  /** Likelihoods. */
  hook: number;
  touch: number;
  split: number;
  retrace: number;
  reversed: number;
}

const LEVELS: Record<Level, Distortion> = {
  light: { shift: 5, scale: 0.12, stretch: 0.15, rotation: 6, slant: 0.1, bend: 0.03, proportion: 0.06, angular: 0.05, rounded: 0.1, strokeShift: 0.025, strokeScale: 0.08, strokeRotation: 5, wobble: 0.012, jitter: 0.006, ends: 0.05, hook: 0.05, touch: 0.05, split: 0.1, retrace: 0.05, reversed: 0.2 },
  medium: { shift: 10, scale: 0.25, stretch: 0.3, rotation: 12, slant: 0.2, bend: 0.06, proportion: 0.12, angular: 0.1, rounded: 0.2, strokeShift: 0.05, strokeScale: 0.16, strokeRotation: 10, wobble: 0.022, jitter: 0.01, ends: 0.1, hook: 0.1, touch: 0.1, split: 0.2, retrace: 0.1, reversed: 0.3 },
  strong: { shift: 15, scale: 0.35, stretch: 0.45, rotation: 15, slant: 0.3, bend: 0.09, proportion: 0.18, angular: 0.15, rounded: 0.3, strokeShift: 0.075, strokeScale: 0.24, strokeRotation: 15, wobble: 0.032, jitter: 0.015, ends: 0.15, hook: 0.2, touch: 0.2, split: 0.3, retrace: 0.2, reversed: 0.3 },
};

/** Between -1 and 1, mostly in the middle. */
const about = (random: Random): number => (random() + random() + random()) / 1.5 - 1;
const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

const heightOf = (ink: Ink): number => {
  const ys = ink.flat().map(({ y }) => y);
  return Math.max(20, Math.max(...ys) - Math.min(...ys));
};

function centreOf(points: Point[]): Point {
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}

/** Points stretched, slanted and rotated around `centre`. */
function turned(points: Point[], centre: Point, scaleX: number, scaleY: number, degrees: number, slant = 0): Point[] {
  const [sin, cos] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];
  return points.map(({ x, y }) => {
    const dy = (y - centre.y) * scaleY;
    const dx = (x - centre.x) * scaleX - dy * slant;
    return { x: centre.x + dx * cos - dy * sin, y: centre.y + dx * sin + dy * cos };
  });
}

/** A smooth field of displacements of about `strength`: some long waves in random directions. */
function rubber(random: Random, height: number, strength: number): (point: Point) => Point {
  const waves = Array.from({ length: 4 }, () => ({
    kx: about(random) * 7 / height, ky: about(random) * 7 / height, phase: random() * 7, dx: about(random) * strength, dy: about(random) * strength,
  }));
  return ({ x, y }) => {
    let [dx, dy] = [0, 0];
    for (const wave of waves) {
      const s = Math.sin(wave.kx * x + wave.ky * y + wave.phase);
      dx += wave.dx * s;
      dy += wave.dy * s;
    }
    return { x: x + dx, y: y + dy };
  };
}

/** Stretches one side of the letter and squeezes the other, upwards and sideways. */
function uneven(random: Random, ink: Point[], strength: number): (point: Point) => Point {
  const { x: cx, y: cy } = centreOf(ink);
  const half = Math.max(...ink.map(({ x, y }) => Math.max(Math.abs(x - cx), Math.abs(y - cy))), 1);
  const [ax, ay] = [strength * about(random), strength * about(random)];
  return ({ x, y }) => ({ x: x + ax * half * Math.cos(((x - cx) / half) * Math.PI / 2), y: y + ay * half * Math.cos(((y - cy) / half) * Math.PI / 2) });
}

/** Only some of the points, joined by straight lines. */
function angular(points: Point[], random: Random): Point[] {
  const step = 9 + Math.floor(random() * 8);
  const corners = points.filter((_, i) => i % step === 0 || i === points.length - 1);
  return corners.flatMap((from, i) => (i === corners.length - 1 ? [from] : Array.from({ length: step }, (_, k) => lerp(from, corners[i + 1]!, k / step))));
}

/** The average of the neighbours, so that corners are cut. */
function rounded(points: Point[]): Point[] {
  const reach = 5;
  return points.map((_, i) => {
    const near = Math.min(reach, i, points.length - 1 - i);
    const around = points.slice(i - near, i + near + 1);
    return { x: around.reduce((sum, { x }) => sum + x, 0) / around.length, y: around.reduce((sum, { y }) => sum + y, 0) / around.length };
  });
}

function trembling(points: Point[], random: Random, wobble: number, jitter: number): Point[] {
  const [f1, f2, p1, p2] = [0.05 + random() * 0.15, 0.05 + random() * 0.15, random() * 7, random() * 7];
  return points.map(({ x, y }, i) => ({
    x: x + wobble * Math.sin(f1 * i + p1) + jitter * about(random),
    y: y + wobble * Math.sin(f2 * i + p2) + jitter * about(random),
  }));
}

/** The stroke made longer or shorter at its end. */
function withEnd(points: Point[], by: number): Point[] {
  if (points.length < 6) return points;
  if (by < 0) {
    const drop = Math.min(Math.floor(-by / 2), Math.floor(points.length / 4));
    return points.slice(0, points.length - drop);
  }
  const [from, to] = [points.at(-4)!, points.at(-1)!];
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  return [...points, lerp(from, to, 1 + by / length)];
}

/** What a finger leaves that comes down or lifts off sideways. */
function withHook(points: Point[], random: Random, size: number): Point[] {
  const [end, angle] = [points.at(-1)!, random() * 2 * Math.PI];
  return [...points, { x: end.x + size * Math.cos(angle), y: end.y + size * Math.sin(angle) }];
}

const shuffled = <T>(items: T[], random: Random): T[] => items.map((item) => ({ item, key: random() })).sort((a, b) => a.key - b.key).map(({ item }) => item);

/** `ink` as an unsteady hand would write it. */
export function distorted(ink: Ink, random: Random, level: Level): Ink {
  const by = LEVELS[level];
  const height = heightOf(ink);
  const centre = centreOf(ink.flat());
  const bend = rubber(random, height, by.bend * height);
  const shape = uneven(random, ink.flat(), by.proportion);
  const [scale, stretch] = [Math.exp(by.scale * about(random)), Math.exp(by.stretch * about(random) / 2)];
  const [rotation, slant] = [by.rotation * about(random), by.slant * about(random)];
  const [shiftX, shiftY] = [by.shift * about(random), by.shift * about(random)];
  const result: Ink = [];
  for (const stroke of ink) {
    let points = stroke.map(shape).map(bend);
    if (random() < by.angular) points = angular(points, random);
    else if (random() < by.rounded) points = rounded(points);
    const extent = 1 + by.strokeScale * about(random);
    points = turned(points, centreOf(points), extent, extent * (1 + by.strokeScale * about(random) / 2), by.strokeRotation * about(random));
    const [dx, dy] = [by.strokeShift * height * about(random), by.strokeShift * height * about(random)];
    points = points.map(({ x, y }) => ({ x: x + dx, y: y + dy }));
    if (points.length > 1) {
      points = withEnd(points, by.ends * height * about(random));
      points = withEnd(points.reverse(), by.ends * height * about(random)).reverse();
      if (random() < by.hook) points = withHook(points, random, 0.05 * height);
      if (random() < by.reversed) points.reverse();
    }
    points = trembling(points, random, by.wobble * height, by.jitter * height);
    if (points.length > 12 && random() < by.split) {
      const at = Math.floor(points.length * (0.25 + random() / 2));
      result.push(points.slice(0, at), points.slice(at));
    } else {
      result.push(points);
    }
    if (points.length > 1 && random() < by.retrace) {
      const from = Math.floor(random() * points.length * 0.7);
      const again = points.slice(from, from + Math.ceil(points.length * (0.3 + random() * 0.4)));
      result.push(again.map(({ x, y }) => ({ x: x + 0.02 * height * about(random), y: y + 0.02 * height * about(random) })));
    }
  }
  const all = shuffled(result, random).map((points) =>
    turned(points, centre, scale * stretch, scale / stretch, rotation, slant).map(({ x, y }) => ({ x: x + shiftX, y: y + shiftY })));
  if (random() < by.touch) all.push([{ x: centre.x + 60 * about(random), y: centre.y + 60 * about(random) }]);
  return all;
}

/** One of the accepted ways of writing `form`, undistorted. The one that is shown is the most likely. */
export function plain(form: string, random: Random): Ink {
  const own = shapeOf(form).strokes.map(({ points }) => [...points]);
  const others = alternativesOf(form);
  if (others.length === 0 || random() < 0.5) return own;
  return others[Math.floor(random() * others.length)]!.map((points) => [...points]);
}

export const written = (form: string, random: Random, level: Level): Ink => distorted(plain(form, random), random, level);

/*
 * The second way of making children's writing. The limits of the check were
 * found with the one above; this one, which knows letters only as a few places
 * the hand wants to pass, was looked at in between.
 */

/** A smooth curve through `points`, by Catmull and Rom. */
function through(points: Point[]): Point[] {
  return points.slice(1).flatMap((to, i) => {
    const [before, from, after] = [points[i - 1] ?? points[i]!, points[i]!, points[i + 2] ?? to];
    return Array.from({ length: 8 }, (_, k) => {
      const t = (k + 1) / 8;
      const along = (a: number, b: number, c: number, d: number): number => b + (t / 2) * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
      return { x: along(before.x, from.x, to.x, after.x), y: along(before.y, from.y, to.y, after.y) };
    });
  });
}

const CARELESSNESS: Record<Level, number> = { light: 0.6, medium: 1, strong: 1.5 };

/** `ink` drawn again from memory: from place to place, missing each a little, sometimes without lifting the finger. */
export function remembered(ink: Ink, random: Random, level: Level): Ink {
  const care = CARELESSNESS[level];
  const height = heightOf(ink);
  const miss = 0.055 * height * care;
  const all = ink.flat();
  const centre = centreOf(all);
  // Larger or smaller towards the right and the bottom, as if seen at an angle.
  const [towardsX, towardsY] = [0.25 * care * about(random), 0.25 * care * about(random)];
  const seen = ({ x, y }: Point): Point => {
    const by = 1 + (towardsX * (x - centre.x) + towardsY * (y - centre.y)) / height;
    return { x: centre.x + (x - centre.x) * by, y: centre.y + (y - centre.y) * by };
  };
  const strokes = ink.map((stroke) => {
    if (stroke.length < 4) return stroke.map(({ x, y }) => ({ x: x + 2 * miss * about(random), y: y + miss * about(random) }));
    const step = 5 + Math.floor(random() * 5);
    const corner = (i: number): boolean => {
      const [a, b, c] = [stroke[i - 2], stroke[i]!, stroke[i + 2]];
      if (!a || !c) return false;
      return (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) < 0.5 * Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(c.x - b.x, c.y - b.y);
    };
    const places = stroke.filter((_, i) => i % step === 0 || i === stroke.length - 1 || corner(i));
    return through(places.map(({ x, y }) => ({ x: x + 1.5 * miss * about(random), y: y + 1.5 * miss * about(random) })));
  });
  const joined: Ink = [];
  for (const stroke of strokes) {
    const last = joined.at(-1);
    const start = stroke[0]!;
    // Back along the line just written, where the next one begins on it.
    const back = last && last.length > 4 && stroke.length > 4 ? last.findIndex(({ x, y }) => Math.hypot(x - start.x, y - start.y) < 0.12 * height) : -1;
    if (last && back >= 0 && random() < 0.35) last.push(...last.slice(back).reverse().map(({ x, y }) => ({ x: x + 0.3 * miss * about(random), y })), ...stroke);
    else joined.push(random() < 0.3 ? [...stroke].reverse() : stroke);
  }
  const [large, wide] = [1 + 0.3 * care * about(random), 1 + 0.3 * care * about(random)];
  const degrees = 12 * care * about(random);
  const [dx, dy] = [10 * care * about(random), 10 * care * about(random)];
  // Whole steps, like the pixels of a slow screen.
  const grid = 0.3 + random() * 0.7;
  return (random() < 0.4 ? shuffled(joined, random) : joined).map((points) =>
    turned(points.map(seen), centre, large * wide, large, degrees).map(({ x, y }) => ({ x: Math.round((x + dx) / grid) * grid, y: Math.round((y + dy) / grid) * grid })));
}

/*
 * The third way was only added when the check was finished and has had no
 * influence on it: the hand knows where to turn and how far to go, not where
 * it is. Mistakes add up along a line, so rings do not close and lines miss
 * each other.
 */

const UNSTEADINESS: Record<Level, number> = { light: 0.8, medium: 1.6, strong: 2.5 };

/** `ink` drawn blindly, turn by turn. */
export function blindly(ink: Ink, random: Random, level: Level): Ink {
  const by = UNSTEADINESS[level];
  const height = heightOf(ink);
  const centre = centreOf(ink.flat());
  const [large, narrow, lean] = [1 + 0.25 * by * about(random), 1 + 0.2 * by * about(random), 10 * by * about(random)];
  const strokes = ink.map((stroke) => {
    let { x, y } = stroke[0]!;
    x += 0.07 * by * height * about(random);
    y += 0.07 * by * height * about(random);
    const longer = 1 + 0.18 * by * about(random);
    // The mistake in the direction changes slowly; the hand lags behind in corners.
    let wrong = 0.15 * by * about(random);
    let [stepX, stepY] = [0, 0];
    const line = [{ x, y }];
    for (let i = 1; i < stroke.length; i++) {
      wrong = 0.93 * wrong + 0.12 * by * about(random);
      const [dx, dy] = [stroke[i]!.x - stroke[i - 1]!.x, stroke[i]!.y - stroke[i - 1]!.y];
      const [sin, cos] = [Math.sin(wrong), Math.cos(wrong)];
      const lag = i === 1 ? 0 : Math.min(0.6, 0.35 * by);
      stepX = lag * stepX + (1 - lag) * (dx * cos - dy * sin) * longer;
      stepY = lag * stepY + (1 - lag) * (dx * sin + dy * cos) * longer;
      x += stepX;
      y += stepY;
      // Fast parts leave few points.
      if (random() < 0.6 || i === stroke.length - 1) line.push({ x, y });
    }
    return random() < 0.25 ? line.reverse() : line;
  });
  return (random() < 0.3 ? shuffled(strokes, random) : strokes).map((points) => turned(points, centre, large * narrow, large, lean));
}

/** Anything but a letter: a tangle, a zigzag, a spiral or strokes at random. */
export function scribble(random: Random): Ink {
  const [cx, cy, size] = [30 + 20 * about(random), -35 + 15 * about(random), 25 + 20 * random()];
  const kind = Math.floor(random() * 4);
  if (kind === 0) {
    let [x, y, angle] = [cx, cy, random() * 7];
    return [Array.from({ length: 60 + Math.floor(random() * 150) }, () => {
      angle += about(random) * 1.2 + 0.1;
      x += 3.5 * Math.cos(angle) + (cx - x) * 0.04;
      y += 3.5 * Math.sin(angle) + (cy - y) * 0.04;
      return { x, y };
    })];
  }
  if (kind === 1) {
    const [turns, tilt] = [5 + Math.floor(random() * 8), random() * 180];
    const corners = Array.from({ length: turns }, (_, i) => ({ x: cx + size * (i % 2 ? 1 : -1) * (0.7 + random() * 0.4), y: cy + size * (2 * i / turns - 1) }));
    const line = corners.slice(1).flatMap((to, i) => Array.from({ length: 15 }, (_, step) => lerp(corners[i]!, to, step / 15)));
    return [turned(line, { x: cx, y: cy }, 1, 1, tilt)];
  }
  if (kind === 2) {
    const rounds = 2 + random() * 3;
    const [squeeze, inner] = [0.5 + random() * 0.5, random() * 0.5];
    return [Array.from({ length: 120 }, (_, i) => {
      const radius = size * (inner + (1 - inner) * i / 120);
      return { x: cx + squeeze * radius * Math.cos((i / 120) * rounds * 2 * Math.PI), y: cy + radius * Math.sin((i / 120) * rounds * 2 * Math.PI) };
    })];
  }
  return Array.from({ length: 4 + Math.floor(random() * 5) }, () => {
    const from = { x: cx + size * 1.2 * about(random), y: cy + size * 1.5 * about(random) };
    const to = { x: cx + size * 1.2 * about(random), y: cy + size * 1.5 * about(random) };
    return Array.from({ length: 12 }, (_, i) => lerp(from, to, i / 11));
  });
}

/** What is there already where `ink`, a letter as `plain` gives it, is only partly written: whole strokes, and half of the last. */
export function beginnings(ink: Ink): Ink[] {
  return ink.flatMap((stroke, i) => {
    const before = ink.slice(0, i);
    return [...(stroke.length > 12 ? [[...before, stroke.slice(0, Math.floor(stroke.length / 2))]] : []), ...(i > 0 ? [before] : [])];
  });
}
