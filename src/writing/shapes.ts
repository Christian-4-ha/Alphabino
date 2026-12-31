import type { Point } from './path';
import { pointsOf } from './path';

/** One movement of the hand. */
export interface ShapeStroke {
  /** SVG path. A dot has no length and only shows with round line caps. */
  path: string;
  /** Points along the path, in the direction of writing; a single one for a dot. */
  points: readonly Point[];
}

export interface LetterShape {
  /** In the order of writing. */
  strokes: readonly ShapeStroke[];
}

/*
 * The middle lines of Andika Bold, the typeface of the letter cards, with the
 * card's own l. The units are those of `LINES`, and x = 0 is where the font
 * puts the letter, so a shape drawn at the place of its glyph lies inside it.
 * Upwards and downwards the shapes reach the writing lines, as a child is
 * to do, instead of keeping half a stroke away from them.
 *
 * Order, start and direction are those taught for German print letters. Where
 * the hand would go back on its own line without being lifted (b, h, m, n, p,
 * r), a new stroke begins, for a dashed line that is drawn twice is no use.
 */
const SHAPES: Record<string, string[]> = {
  A: ['M35.6 -70L10 -1', 'M35.6 -70L61.5 -1', 'M18 -22.5L53.4 -22.5'],
  B: ['M14.8 -70L14.8 -1', 'M14.8 -70L31 -70C44 -70 50.5 -64.5 50.5 -55C50.5 -43 41 -38.8 15 -37.8C43 -37 54 -31.5 54 -19.5C54 -7 45 -1 31 -1L14.8 -1'],
  C: ['M59 -62C52.5 -67.5 45.5 -70 38.5 -70C21.5 -70 11.2 -56 11.2 -35.5C11.2 -13.5 21.5 -1 38.5 -1C46.5 -1 54 -4 60 -10'],
  D: ['M14.8 -70L14.8 -1', 'M14.8 -70L27 -70C49 -70 60 -57.5 60 -36C60 -13.5 48 -1 27 -1L14.8 -1'],
  E: ['M14.8 -70L14.8 -1', 'M14.8 -70L51 -70', 'M14.8 -37.3L47 -37.3', 'M14.8 -1L52.5 -1'],
  F: ['M14.8 -70L14.8 -1', 'M14.8 -70L51.5 -70', 'M14.8 -36.5L47.5 -36.5'],
  G: ['M62 -62C55 -67.5 47.5 -70 40.5 -70C23 -70 11.5 -56 11.5 -35C11.5 -13.5 22 -1 40 -1C47.5 -1 53.5 -3 58.8 -7', 'M38 -33L58.8 -33L58.8 -7'],
  H: ['M14.8 -70L14.8 -1', 'M58 -70L58 -1', 'M14.8 -36.5L58 -36.5'],
  I: ['M25 -70L25 -1', 'M8 -70L42 -70', 'M8 -1L42 -1'],
  J: ['M34.8 -70L34.8 -23C34.8 -8 29 -1 18 -1C12 -1 7 -4 3.5 -10'],
  K: ['M14.8 -70L14.8 -1', 'M54 -70L16 -36.5L57 -1'],
  L: ['M14.8 -70L14.8 -1L51.5 -1'],
  M: ['M17.5 -70L13.8 -1', 'M17.5 -70L44.8 -1L71.5 -70L75.3 -1'],
  N: ['M14.8 -70L14.8 -1', 'M14.8 -70L59.5 -1L59.5 -70'],
  O: ['M36 -70C22 -70 11.2 -56 11.2 -35.5C11.2 -14.5 21.5 -1 36 -1C50.5 -1 60.8 -14.5 60.8 -35.5C60.8 -56 50 -70 36 -70'],
  P: ['M14.8 -70L14.8 -1', 'M14.8 -70L31 -70C45 -70 51.5 -62 51.5 -50C51.5 -37 43.5 -31 30 -31L14.8 -31'],
  Q: ['M36 -70C22 -70 11.2 -56 11.2 -35.5C11.2 -14.5 21.5 -1 36 -1C50.5 -1 60.8 -14.5 60.8 -35.5C60.8 -56 50 -70 36 -70', 'M47 -14C53 -5 61 2.5 70 6'],
  R: ['M14.8 -70L14.8 -1', 'M14.8 -70L30 -70C44 -70 50.3 -63 50.3 -53C50.3 -41 42 -34 30 -34L14.8 -34', 'M33 -34L56 -1'],
  S: ['M53 -62C46.5 -67.5 40 -70 32 -70C20.5 -70 13.3 -63 13.3 -53.5C13.3 -43 22 -39.8 31 -36.5C41.5 -32.7 48.5 -29 48.5 -19.5C48.5 -7.5 40.5 -1 28.5 -1C20 -1 12 -4.5 6 -11'],
  T: ['M30.4 -70L30.4 -1', 'M4 -70L57 -70'],
  U: ['M14.8 -70L14.8 -26C14.8 -9 22 -1 35.8 -1C49.5 -1 56.8 -9 56.8 -26L56.8 -70'],
  V: ['M8.7 -70L35.3 -1L61.8 -70'],
  W: ['M9.2 -70L29.7 -1L51.3 -70L73.5 -1L94 -70'],
  X: ['M11.5 -70L56 -1', 'M55 -70L9 -1'],
  Y: ['M9 -70L32.9 -33', 'M57 -70L32.9 -33L32.9 -1'],
  Z: ['M6.5 -70L50.5 -70L8 -1L55.5 -1'],
  a: ['M47.3 -48.3C43 -49 39 -49.3 35 -49.3C20 -49.3 12 -36 12 -20C12 -8 15.5 -1.2 22.5 -1.2C33 -1.2 43.5 -18 47.3 -45L47.3 -20C47.5 -12 48.5 -6 50.3 -1'],
  b: ['M13 -76.5L13 -2', 'M13 -27C17.5 -40 25 -49.3 35 -49.3C44 -49.3 48.3 -40 48.3 -27C48.3 -10.5 41.5 -1.2 30 -1.2C23 -1.2 17.5 -2.5 13 -5'],
  c: ['M44 -43C40 -47.3 35 -49.3 30 -49.3C18.5 -49.3 11.3 -40 11.3 -24.5C11.3 -9 18 -1.2 30 -1.2C36 -1.2 41 -3.7 45 -8'],
  d: ['M47 -45.5C42 -48.3 36 -49.3 30 -49.3C18.5 -49.3 11.7 -38 11.7 -22.5C11.7 -9 16.5 -1.2 25.5 -1.2C35 -1.2 42 -9.5 47 -20', 'M47 -76.5L47.3 -20C47.5 -11 49 -5 51 -1'],
  e: ['M11.5 -26.5L43.5 -26.5C43.5 -41 39.5 -49.3 29 -49.3C18 -49.3 11.2 -40 11.2 -24.5C11.2 -9 18 -1.2 30 -1.2C37 -1.2 43 -4 48 -8.5'],
  f: ['M40 -72.5C37 -76 34 -77 30.5 -77C21.5 -77 18 -70 18 -60L18 -12C18 -7 18.3 -4 18.5 -1', 'M4 -44.2L35 -44.2'],
  g: ['M45 -47.2C41 -48.7 37 -49.3 33 -49.3C19 -49.3 11.7 -37 11.7 -21.5C11.7 -8 16 -1.2 25 -1.2C35 -1.2 43 -15 45 -44L45 1C45 15 38 22 26.5 22C19 22 13.5 19.5 9.5 13.5'],
  h: ['M13.3 -76.5L13.3 -1', 'M13.3 -27C18 -40.5 26 -49.3 36 -49.3C44.5 -49.3 47.3 -42 47.3 -31L47.3 -1'],
  i: ['M15.3 -49L15.8 -1', 'M15.6 -67.5h0'],
  j: ['M17.7 -49L17.7 2C17.7 16 12.5 22 2.5 22C-2 22 -5 19.5 -7.3 15', 'M17.6 -67.5h0'],
  k: ['M13.3 -76.5L13.3 -1', 'M45 -49L15 -27.5L47 -1'],
  l: ['M15.5 -76.5L15.5 -19C15.5 -6 19 -1.2 26 -1.2C30.5 -1.2 34 -3 37.5 -7.5'],
  m: ['M14 -49L14.8 -1', 'M14.8 -28C19 -40 26.5 -49.3 34.5 -49.3C41.5 -49.3 43.3 -42.5 43.3 -33L43.3 -1', 'M43.3 -28C47 -40 55 -49.3 63 -49.3C70 -49.3 72 -42.5 72 -33L72 -1'],
  n: ['M13 -49L13.8 -1', 'M13.8 -27C18 -40 26 -49.3 36.5 -49.3C45 -49.3 47.8 -42 47.8 -31L47.8 -1'],
  o: ['M28.3 -49.3C18.5 -49.3 11.3 -40 11.3 -25.2C11.3 -10 18.5 -1.2 28.3 -1.2C38 -1.2 45.3 -10 45.3 -25.2C45.3 -40 38 -49.3 28.3 -49.3'],
  p: ['M12.7 -49L13.8 22', 'M13.8 -27C18 -40 26 -49.3 35 -49.3C45 -49.3 49.3 -40 49.3 -26.5C49.3 -10 42.5 -1.2 33.5 -1.2C25 -1.2 19 -4.5 13.8 -9.5'],
  q: ['M45.5 -47.2C41 -48.7 37 -49.3 33 -49.3C19 -49.3 11.7 -37 11.7 -21.5C11.7 -8 16 -1.2 25 -1.2C35 -1.2 43.5 -15 45.5 -44L45.8 22'],
  r: ['M13 -49L13.8 -1', 'M13.8 -27C17.5 -39.5 25 -49.3 33.5 -49.3C40 -49.3 42.8 -43 43 -34'],
  s: ['M42 -43C37.5 -47.3 32 -49.3 26.5 -49.3C17.5 -49.3 12 -44.5 12 -37.5C12 -30 17 -28 26 -25.5C35 -23 40.3 -20.5 40.3 -14C40.3 -6 34.5 -1.2 25 -1.2C17.5 -1.2 11.5 -3.5 6.5 -9'],
  t: ['M17.6 -63L17.6 -18C17.6 -6 21 -1.2 28 -1.2C32 -1.2 35.5 -3 39 -7.5', 'M3.5 -44.2L37.5 -44.2'],
  u: ['M13.5 -49L13.9 -20C13.9 -7 16.5 -1.2 23.5 -1.2C33 -1.2 43 -16 46.3 -49L46.8 -20C47 -12 48 -6 50 -1'],
  v: ['M8 -49L27.2 -1L46 -49'],
  w: ['M8.5 -49L23 -1L38.5 -49L53.7 -1L68.3 -49'],
  x: ['M10.5 -49L48.5 -1', 'M48 -49L9.5 -1'],
  y: ['M8.5 -49L28 -1', 'M45.8 -49L28.3 0C23.5 14 18 21.5 11 21.5C6.5 21.5 3.5 19.5 1 15'],
  z: ['M7 -49L42.5 -49L9 -1L46.5 -1'],
};

/** What children learn or see elsewhere and what therefore is right as well. Only for the check, never shown. */
const ALTERNATIVES: Record<string, string[][]> = {
  // The bar at half height.
  A: [['M35.6 -70L10 -1', 'M35.6 -70L61.5 -1', 'M23.5 -36L48 -36']],
  // Without the bars, as most schools have it.
  I: [['M25 -70L25 -1']],
  // With a bar on top.
  J: [['M34.8 -70L34.8 -23C34.8 -8 29 -1 18 -1C12 -1 7 -4 3.5 -10', 'M15 -70L48 -70']],
  // The waist not going back to the stem, and the upper half smaller.
  B: [['M14.8 -70L14.8 -1', 'M14.8 -70L27 -70C38 -70 42 -65 42 -57C42 -48 38 -44 29 -42C46 -42 54 -34 54 -21C54 -7 45 -1 31 -1L14.8 -1']],
  // The middle ending halfway, the legs upright or apart, or all of it a zigzag.
  M: [['M28 -70L6 -1', 'M28 -70L45 -14L62 -70L84 -1'], ['M17.5 -70L10 -1', 'M17.5 -70L45 -36L71.5 -70L80 -1'], ['M12 -70L12 -1', 'M12 -70L41 -30L70 -70L70 -1']],
  // The tail inside or across the line.
  Q: [['M36 -70C22 -70 11.2 -56 11.2 -35.5C11.2 -14.5 21.5 -1 36 -1C50.5 -1 60.8 -14.5 60.8 -35.5C60.8 -56 50 -70 36 -70', 'M38 -25L62 1']],
  // Like the small one.
  U: [['M14.8 -70L14.8 -26C14.8 -9 22 -1 34 -1C46 -1 54 -12 56.8 -30L56.8 -70L56.8 -1']],
  // The middle only halfway up.
  W: [['M9.2 -70L29.7 -1L51.3 -40L73.5 -1L94 -70']],
  w: [['M8.5 -49L23 -1L38.5 -28L53.7 -1L68.3 -49']],
  // In two slanting strokes.
  Y: [['M9 -70L34 -34', 'M59 -70L16 -1']],
  Z: [['M6.5 -70L50.5 -70L8 -1L55.5 -1', 'M14 -35.5L45 -35.5']],
  // A ball and a stick, or as printed in books.
  a: [['M28 -49.3C18.5 -49.3 11.3 -40 11.3 -25.2C11.3 -10 18.5 -1.2 28.3 -1.2C38 -1.2 46 -10 46 -25.2C46 -40 38 -49.3 28.3 -49.3', 'M47 -54L47 -1'], ['M12 -41C16 -47 21.5 -49.3 28 -49.3C38 -49.3 43 -44 43 -33L43 -1', 'M43 -30C24 -30 10.5 -25.5 10.5 -14C10.5 -6 16 -1.2 23.5 -1.2C32 -1.2 39 -6 43 -13']],
  // Without the foot.
  l: [['M15.5 -76.5L15.5 -1']],
  // The arm short and straight.
  r: [['M13 -49L13.8 -1', 'M13.8 -34C18 -41 24 -46 34 -47.5']],
  // A cross.
  t: [['M20 -63L20 -1', 'M3.5 -44.2L37.5 -44.2']],
  // Without the stroke on the right.
  u: [['M13.5 -49L13.5 -20C13.5 -7 19 -1.2 29 -1.2C39 -1.2 45 -8 45 -20L45 -49']],
  // The tail straight, or below a u.
  y: [
    ['M8.5 -49L28 -4', 'M46 -49L15 22'],
    ['M12 -49L12 -24C12 -10 18 -4 27 -4C37 -4 44 -11 44 -24', 'M44 -49L44 3C44 16 38 22 27 22C20 22 14 19 11 14'],
  ],
  z: [['M7 -49L42.5 -49L9 -1L46.5 -1', 'M13 -25L38 -25']],
};

const shapes = new Map(
  Object.entries(SHAPES).map(([form, paths]): [string, LetterShape] => [form, { strokes: paths.map((path) => ({ path, points: pointsOf(path) })) }]),
);

/** All 52 forms: A to Z and a to z. */
export const FORMS: readonly string[] = [...shapes.keys()];

/** The shape of `form`, a single capital or small letter. */
export function shapeOf(form: string): LetterShape {
  const shape = shapes.get(form);
  if (!shape) throw new Error(`No shape for ${form}`);
  return shape;
}

/** How high the round part is where it is written small beside a long stem. */
const SMALL_BELLY = 0.72;
/** With a smaller one than that, the digit 3 would be a g. */
const SMALL_BELLY_OF_G = 0.92;

/** `strokes` of a letter with a long stem, the round part smaller and the stem longer instead. */
function withSmallBelly(form: string, strokes: Point[][]): Point[][] {
  const [top, base] = [-49, -1];
  const belly = form === 'g' ? SMALL_BELLY_OF_G : SMALL_BELLY;
  const cut = (top - base) * belly;
  const up = (y: number): number => (y > top ? base + (y - base) * belly : base + cut + ((y - top) * (-76.5 - base - cut)) / (-76.5 - top));
  const down = (y: number): number => (y < base ? top + (y - top) * belly : top - cut + ((y - base) * (22 - top + cut)) / (22 - base));
  const move = 'gpq'.includes(form) ? down : up;
  return strokes.map((points) => points.map(({ x, y }) => ({ x, y: move(y) })));
}

/** Other ways of writing `form` that are right as well, as points along their strokes. */
export function alternativesOf(form: string): Point[][][] {
  const others = (ALTERNATIVES[form] ?? []).map((paths) => paths.map(pointsOf));
  if (!'bdghpq'.includes(form)) return others;
  return [...others, withSmallBelly(form, shapeOf(form).strokes.map(({ points }) => [...points]))];
}
