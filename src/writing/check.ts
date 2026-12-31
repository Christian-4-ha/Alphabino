import type { LetterForm } from '../learning/case-mode';
import { cloudOf, compare, directionsAt, evenly, lengthOf } from './compare';
import type { Cloud, Match } from './compare';
import type { Point } from './path';
import { alternativesOf, FORMS, shapeOf } from './shapes';

/**
 * What a child has drawn, one entry per movement of the finger, in the units
 * of `LINES`: hundredths of the font size of the letter card, the base line at
 * 0 and `y` growing downwards. Points may carry more, such as the time; only
 * where they are counts, not in what order or how fast they came.
 */
export type Strokes = readonly (readonly Point[])[];

export type Verdict =
  /** It is the letter. */
  | 'fits'
  /** Nothing speaks against the letter, but something is missing. */
  | 'unfinished'
  /** The right letter, but a capital instead of a small one or the other way round. */
  | 'otherCase'
  /** Something else. While a child is still writing this may change, as `unfinished` may. */
  | 'no';

export interface PairVerdict {
  verdict: Exclude<Verdict, 'otherCase'>;
  /** What is there already. */
  found: LetterForm[];
}

/** How far from its shape a letter may be. The values were found with scripts/measure-writing.mjs. */
const MOST_COST = 0.18;
/** The longest piece that may be missing or too much, in sizes of the letter. */
const MOST_GAP = 0.38;
const MOST_EXCESS = 0.3;
/** More may be too much if no other letter comes close, by this factor. */
const MOST_CLEAR_EXCESS = 0.5;
const CLEAR = 1.2;
/** Less for a plain line, which an r or t is as well, but for a little more. */
const MOST_BESIDE_LINE = 0.1;
const PLAIN_LINES = 'Il';
/** The letter asked for wins against a better match as long as that is not better by this factor and this much. */
const BENEFIT = 1.35;
const HEAD_START = 0.015;
/** When going over a line again becomes scribbling, in lengths of the shape. */
const MOST_INK = 2.6;
/** How often a line may go round before it is a spiral. Only an O may be painted round and round. */
const MOST_TURNS = 1.6;
const ROUND = 'Oo';
const SHARP = 1.2;
/** Nothing speaks against a letter as long as this much of the drawing does not belong to it. */
const STRAY = 0.15;

/** After a first look, a rival this far off (and more, for a poor match) is not looked at any closer. */
const HOPELESS = 0.12;

/** Smaller marks come from touching the screen, unless they are the dot of an i. */
const SPECK = 7;
/** No letter is as small as this. */
const SMALLEST = 18;

const DOTTED = 'ij';
/** Letters that become an i or j by a dot. */
const WOULD_BE_DOTTED = 'IlJ';

/**
 * What a line that ends where it began cannot be, for a stem is missing. A
 * child may well begin such a letter with a ring and lift the finger before
 * the stem follows.
 */
const RING_AND_STEM = 'Qabdgpq';
const CLOSED = 0.25;

interface Template {
  form: string;
  /** Without the dot. */
  cloud: Cloud;
}

const templates = new Map(FORMS.map((form): [string, Template[]] => [
  form,
  [shapeOf(form).strokes.map(({ points }) => points), ...alternativesOf(form)].map((strokes) => ({ form, cloud: cloudOf(strokes) })),
]));

const isSmall = (form: string): boolean => form === form.toLowerCase();
const otherCaseOf = (form: string): string => (isSmall(form) ? form.toUpperCase() : form.toLowerCase());

/** Capital and small letter have the same shape and only differ in size, or in where they stand or something begins. */
const SAME_BUT_SIZE = 'cosuvwxz';
const SAME_BUT_PLACE = 'py';
const SAME_BUT_ARMS = 'k';
// Drawn exactly, they are 50 and 70 high, have their middle at -13 and -35, and the arms begin at 0.36 of the height
// and at the top. Between these limits both are right.
const SMALL_UP_TO = 68;
const CAPITAL_FROM = 50.5;
const SMALL_BELOW = -30;
const CAPITAL_ABOVE = -18;
const SMALL_ARMS_BELOW = 0.08;
const CAPITAL_ARMS_ABOVE = 0.3;
/** The share of the width on the right where the arms of a k end. */
const ARMS = 0.35;
/** Without its bars the I is the l without its foot; with it, that is a narrow L. */
const SAME_FOR_ALL = ['Il', 'Ll'];

function lookAlike(a: string, b: string): boolean {
  if (a === b || SAME_FOR_ALL.some((pair) => pair.includes(a) && pair.includes(b))) return true;
  return a.toLowerCase() === b.toLowerCase() && (SAME_BUT_SIZE + SAME_BUT_PLACE + SAME_BUT_ARMS).includes(a.toLowerCase());
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function boxOf(points: readonly Point[]): Box {
  const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  for (const { x, y } of points) {
    box.left = Math.min(box.left, x);
    box.right = Math.max(box.right, x);
    box.top = Math.min(box.top, y);
    box.bottom = Math.max(box.bottom, y);
  }
  return box;
}

const extentOf = ({ left, right, top, bottom }: Box): number => Math.max(right - left, bottom - top);
const isLine = (stroke: readonly Point[]): boolean => extentOf(boxOf(stroke)) >= SPECK;

/** How often `line` goes round in one direction, in a letter of this `size`. */
function turnsOf(line: readonly Point[], size: number): number {
  // Coarse, so that trembling does not count, nor do corners and going back on the same line.
  const directions = directionsAt(evenly(line, Math.ceil((8 * lengthOf(line)) / size)));
  const angles = directions.slice(1).map(({ x, y }, i) => Math.atan2(directions[i]!.x * y - directions[i]!.y * x, directions[i]!.x * x + directions[i]!.y * y));
  return Math.abs(angles.reduce((sum, angle) => sum + (Math.abs(angle) < SHARP ? angle : 0), 0)) / (2 * Math.PI);
}

/** A mark above everything else that can be the dot of an i, be it a touch, a ring or a dash. */
function dotOf(strokes: Strokes): { stroke: readonly Point[]; isApart: boolean } | undefined {
  for (const stroke of strokes) {
    const rest = strokes.filter((one) => one !== stroke && isLine(one));
    if (stroke.length === 0 || rest.length === 0) continue;
    const [dot, body] = [boxOf(stroke), boxOf(rest.flat())];
    const height = body.bottom - body.top;
    const [x, y] = [(dot.left + dot.right) / 2, (dot.top + dot.bottom) / 2];
    const isAbove = y < body.top && dot.bottom < body.top + 0.15 * height && x > body.left - 0.4 * height && x < body.right + 0.4 * height;
    if (isAbove && extentOf(dot) < 0.4 * height) return { stroke, isApart: extentOf(dot) < 0.25 * height && dot.bottom < body.top - 0.04 * height };
  }
  return undefined;
}

/** A drawing that can be asked about several letters. */
class Drawing {
  private readonly lines: Strokes;
  private readonly box: Box;
  private readonly dot: ReturnType<typeof dotOf>;
  /** With everything that is a line, and without the one that is a dot. */
  private readonly whole?: Cloud;
  private readonly undotted?: Cloud;
  private readonly isSpiral: boolean;
  private readonly matches = new Map<Template, Match>();

  constructor(strokes: Strokes) {
    this.lines = strokes.filter(isLine);
    this.box = boxOf(this.lines.flat());
    this.isSpiral = this.lines.some((line) => turnsOf(line, extentOf(this.box)) > MOST_TURNS);
    if (this.lines.length === 0 || extentOf(this.box) < SMALLEST) return;
    this.whole = cloudOf(this.lines);
    this.dot = dotOf(strokes);
    if (this.dot) this.undotted = cloudOf(this.lines.filter((line) => line !== this.dot!.stroke));
  }

  /** How well `form` matches in the best of its ways of writing; undefined if it does not by far. */
  match(form: string, hopeless?: number): Match | undefined {
    const ink = DOTTED.includes(form) ? this.undotted : this.whole;
    if (!ink) return undefined;
    let best: Match | undefined;
    for (const template of templates.get(form)!) {
      const match = this.matches.get(template) ?? compare(ink, template.cloud, hopeless);
      if (match) this.matches.set(template, match);
      if (match && match.cost < (best?.cost ?? Infinity)) best = match;
    }
    return best;
  }

  /** Whether it could be `form`, with no look at other letters. */
  resembles(form: string): boolean {
    const match = this.match(form, HOPELESS + MOST_COST);
    if (!match || match.cost > MOST_COST || match.gap > MOST_GAP || match.excess > (PLAIN_LINES.includes(form) ? MOST_BESIDE_LINE : MOST_CLEAR_EXCESS)) return false;
    if (this.isScribbled(form) || (this.isRing && RING_AND_STEM.includes(form))) return false;
    return !(WOULD_BE_DOTTED.includes(form) && this.dot?.isApart);
  }

  /** Whether it is `form` rather than any other letter, but perhaps in the wrong size. */
  isRather(form: string): boolean {
    if (!this.resembles(form)) return false;
    const { cost: own, excess } = this.match(form)!;
    const better = excess > MOST_EXCESS ? own * CLEAR : (own - HEAD_START) / BENEFIT;
    if (better <= 0) return true;
    return FORMS.every((rival) => {
      if (lookAlike(form, rival) || (DOTTED.includes(rival) && !DOTTED.includes(form))) return true;
      // The body of the i is a plain line, as they are.
      if (form === 'i' && 'Il'.includes(rival)) return true;
      return (this.match(rival, HOPELESS + 3 * better)?.cost ?? Infinity) >= better;
    });
  }

  /** Whether the size or the place on the writing lines is that of `form`, for those that differ in nothing else. */
  hasSizeOf(form: string): boolean {
    const { box: { left, right, top }, height } = this;
    const letter = form.toLowerCase();
    if (SAME_BUT_SIZE.includes(letter)) return isSmall(form) ? height < SMALL_UP_TO : height > CAPITAL_FROM;
    if (SAME_BUT_PLACE.includes(letter)) return isSmall(form) ? this.middle > SMALL_BELOW : this.middle < CAPITAL_ABOVE;
    if (SAME_BUT_ARMS.includes(letter)) {
      const arms = boxOf(this.lines.flat().filter(({ x }) => x > right - ARMS * (right - left)));
      return isSmall(form) ? arms.top - top > SMALL_ARMS_BELOW * height : arms.top - top < CAPITAL_ARMS_ABOVE * height;
    }
    return true;
  }

  /** Whether nothing was drawn that does not belong to `form`. */
  isOnTheWayTo(form: string): boolean {
    if (!this.whole) return true;
    const match = this.match(form) ?? (DOTTED.includes(form) ? compare(this.whole, templates.get(form)![0]!.cloud) : undefined);
    return !!match && match.extra < STRAY && match.excess < MOST_EXCESS && !this.isScribbled(form);
  }

  private isScribbled(form: string): boolean {
    if (this.isSpiral && !ROUND.includes(form)) return true;
    const { cloud } = templates.get(form)![0]!;
    const scale = Math.max(cloud.width, cloud.height) / Math.max(this.whole!.width, this.whole!.height);
    return this.whole!.length * scale > MOST_INK * cloud.length;
  }

  /** A single line that comes back to its beginning. */
  private get isRing(): boolean {
    const [line, more] = this.lines;
    if (!line || more) return false;
    return Math.hypot(line[0]!.x - line.at(-1)!.x, line[0]!.y - line.at(-1)!.y) < CLOSED * extentOf(this.box);
  }

  get height(): number {
    return this.box.bottom - this.box.top;
  }

  get middle(): number {
    return (this.box.bottom + this.box.top) / 2;
  }
}

/**
 * Whether `strokes` are the letter `form`, "A" or "a". To be asked whenever the
 * child has lifted the finger for a moment; only `fits` is final.
 */
export function checkLetter(strokes: Strokes, form: string): Verdict {
  const drawing = new Drawing(strokes);
  if (drawing.isRather(form) && drawing.hasSizeOf(form)) return 'fits';
  const other = otherCaseOf(form);
  if (drawing.isRather(other) && drawing.hasSizeOf(other)) return 'otherCase';
  return drawing.isOnTheWayTo(form) ? 'unfinished' : 'no';
}

/** How much larger, or higher up, the capital has to be than the small letter next to it. */
const LARGER = 1.04;
const HIGHER = 8;
/** Two letters are nine strokes at most, and some more for lifting the finger in between. */
const MOST_IN_TURNS = 14;

/**
 * Whether `strokes` are both forms of `letter`, in any order and place side by
 * side. The strokes are divided into two groups in every way that a line from
 * top to bottom or a moment in time can do it.
 */
export function checkPair(strokes: Strokes, letter: string): PairVerdict {
  const [upper, lower] = [letter.toUpperCase(), letter.toLowerCase()];
  const middleOf = (stroke: readonly Point[]): number => {
    const { left, right } = boxOf(stroke);
    return (left + right) / 2;
  };
  const inTime = strokes.filter((stroke) => stroke.length > 0);
  const inPlace = [...inTime].sort((a, b) => middleOf(a) - middleOf(b));
  const drawings = new Map<string, Drawing>();
  const drawingOf = (part: Strokes): Drawing => {
    const key = part.map((stroke) => inTime.indexOf(stroke)).sort((a, b) => a - b).join();
    if (!drawings.has(key)) drawings.set(key, new Drawing(part));
    return drawings.get(key)!;
  };
  // With more strokes than that a child is not writing in turns but scrawling, and it would take too long.
  for (const order of inTime.length > MOST_IN_TURNS ? [inPlace] : [inPlace, inTime]) {
    for (let cut = 1; cut < order.length; cut++) {
      const parts = [drawingOf(order.slice(0, cut)), drawingOf(order.slice(cut))] as const;
      for (const [capital, small] of [parts, [parts[1], parts[0]] as const]) {
        if (!capital.resembles(upper) || !small.resembles(lower)) continue;
        if (SAME_BUT_SIZE.includes(lower) && capital.height < LARGER * small.height) continue;
        if (SAME_BUT_PLACE.includes(lower) && capital.middle > small.middle - HIGHER) continue;
        if (SAME_BUT_ARMS.includes(lower) && !(capital.hasSizeOf(upper) && small.hasSizeOf(lower))) continue;
        if (capital.isRather(upper) && small.isRather(lower)) return { verdict: 'fits', found: ['upper', 'lower'] };
      }
    }
  }
  const whole = drawingOf(inTime);
  // One of them alone, or beside something that is not the other one yet.
  const parts = [whole, ...inPlace.slice(1).flatMap((_, i) => [drawingOf(inPlace.slice(0, i + 1)), drawingOf(inPlace.slice(i + 1))])];
  for (const part of parts) {
    for (const [form, name] of [[upper, 'upper'], [lower, 'lower']] as const) {
      if (part.isRather(form) && part.hasSizeOf(form)) return { verdict: 'unfinished', found: [name] };
    }
  }
  return { verdict: whole.isOnTheWayTo(upper) || whole.isOnTheWayTo(lower) ? 'unfinished' : 'no', found: [] };
}

/** How far from the dashes a line may be to count for them. */
const NEAR = 13;
/** For the dot of an i. */
const NEAR_DOT = 14;
/** How far everything may be off its place together. */
const MOST_SHIFT = 8;
/** How long a piece may be left out in the middle of a line, and at its ends, where it may be the rest that is still to come. */
const LEFT_OUT = 11;
const LEFT_OUT_AT_END = 2;
/** The share of the lines that has to follow the dashes. */
const LEAST_ON_DASHES = 0.8;
/** How often the letter may be gone over. */
const MOST_ROUNDS = 2.3;
/** The cosine of the angle up to which a line follows the dashes instead of crossing them. */
const ALONG = 0.7;
const STEP = 2;

/** A point of a line and the direction there; a dot is one point without any. */
interface Step {
  point: Point;
  direction?: Point;
  /** The first or last of its line. */
  isEnd: boolean;
}

/** `strokes` in steps of about `STEP`. */
function steps(strokes: Strokes): Step[] {
  return strokes.filter((stroke) => stroke.length > 0).flatMap((stroke): Step[] => {
    const length = lengthOf(stroke);
    if (length < STEP) return [{ point: stroke[0]!, isEnd: true }];
    const points = evenly(stroke, Math.ceil(length / STEP));
    const directions = directionsAt(points, 2);
    return points.map((point, i) => ({ point, direction: directions[i]!, isEnd: i === 0 || i === points.length - 1 }));
  });
}

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Whether `step` runs along one of `others`. */
const follows = ({ point, direction }: Step, others: Step[]): boolean => others.some((other) =>
  distance(point, other.point) <= NEAR && Math.abs(direction!.x * other.direction!.x + direction!.y * other.direction!.y) >= ALONG);

/** `ink` moved as a whole towards the dashes, but not farther than `MOST_SHIFT`. */
function shifted(ink: Step[], path: Step[]): Step[] {
  let [x, y] = [0, 0];
  for (const { point } of ink) {
    const nearest = path.reduce((best, other) => (distance(point, other.point) < distance(point, best.point) ? other : best));
    x += (nearest.point.x - point.x) / ink.length;
    y += (nearest.point.y - point.y) / ink.length;
  }
  const scale = Math.min(1, MOST_SHIFT / (Math.hypot(x, y) || 1));
  return ink.map((step) => ({ ...step, point: { x: step.point.x + x * scale, y: step.point.y + y * scale } }));
}

/**
 * Whether `strokes` follow the `dashed` lines everywhere, which may be those
 * of one letter or of two, at the place where they are shown. Simpler and more
 * exact than `checkLetter`, since it is known where every line has to be.
 */
export function checkTraced(strokes: Strokes, dashed: Strokes): Exclude<Verdict, 'otherCase'> {
  const path = steps(dashed);
  const written = steps(strokes);
  if (written.length === 0) return 'unfinished';
  const ink = shifted(written, path);
  const [inkLines, pathLines] = [ink, path].map((all) => all.filter(({ direction }) => direction)) as [Step[], Step[]];
  const onDashes = inkLines.filter((step) => follows(step, pathLines)).length;
  if (onDashes < LEAST_ON_DASHES * inkLines.length || inkLines.length > MOST_ROUNDS * pathLines.length) return 'no';
  let leftOut = 0;
  let most = LEFT_OUT;
  for (const step of path) {
    if (!step.direction) {
      if (ink.every(({ point }) => distance(point, step.point) > NEAR_DOT)) return 'unfinished';
    } else if (follows(step, inkLines)) {
      leftOut = 0;
      most = LEFT_OUT;
    } else {
      leftOut += STEP;
      if (step.isEnd) most = LEFT_OUT_AT_END;
      if (leftOut > most) return 'unfinished';
    }
  }
  return 'fits';
}
