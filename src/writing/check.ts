import type { LetterForm } from '../learning/case-mode';
import { cloudOf, compare, directionsAt, evenly, lengthOf, mirrored } from './compare';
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
const MOST_GAP = 0.33;
const MOST_EXCESS = 0.3;
/** Less for a plain line, which an r or t is as well, but for a little more. */
const MOST_BESIDE_LINE = 0.1;
const PLAIN_LINES = 'Il';
/** How high such a line has to be at least, for else any tick would be one. That it is upright `compare` sees to. */
const LOWEST_LINE = 40;
/** The letter asked for wins against a better match as long as that is not better by this factor and this much. */
const BENEFIT = 1.15;
const HEAD_START = 0.015;
/** When going over a line again becomes scribbling, in lengths of the shape. */
const MOST_INK = 2.6;
/** How often a line may go round before it is a spiral. Only an O may be painted round and round. */
const MOST_TURNS = 1.6;
const ROUND = 'Oo';
/** Nothing speaks against a letter as long as this much of the drawing does not belong to it. */
const STRAY = 0.15;

/** After a first look, a rival this far off (and more, for a poor match) is not looked at any closer. */
const HOPELESS = 0.12;

/** Smaller marks come from touching the screen, unless they are the dot of an i. */
const SPECK = 7;
/** No letter is as small as this. */
const SMALLEST = 18;
/** A line no larger than that and this far away from all others was made by the ball of the hand. */
const LARGEST_SMEAR = 18;
const APART = 12;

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

/**
 * Two legs that wobble are close to an A, for the check knows several heights
 * for its bar. So something has to be there where only the bar can be: on the
 * way from the tip to the middle between the feet, this far down at least.
 */
const HIGHEST_BAR = 0.34;
/** How near the bar has to come to that way, in sizes of the letter. */
const REACH_OF_BAR = 0.02;
/** The cosine of the angle from which on it runs across that way. */
const ACROSS = 0.5;

interface Template {
  form: string;
  /** Without the dot. */
  cloud: Cloud;
}

const templates = new Map(FORMS.map((form): [string, Template[]] => [
  form,
  [shapeOf(form).strokes.map(({ points }) => points), ...alternativesOf(form)].map((strokes) => ({ form, cloud: cloudOf(strokes) })),
]));

/** Letters that are wrong in the mirror. The others are the same there, or nearly so. */
const ONE_SIDED = 'BCDEFGJKLNPQRSZabcdefghjkpqrsyz';
const inMirror = (form: string): string => `${form} in the mirror`;
for (const form of ONE_SIDED) {
  templates.set(inMirror(form), templates.get(form)!.map(({ cloud }) => ({ form: inMirror(form), cloud: mirrored(cloud) })));
}

const isSmall = (form: string): boolean => form === form.toLowerCase();
const otherCaseOf = (form: string): string => (isSmall(form) ? form.toUpperCase() : form.toLowerCase());

/** Capital and small letter have the same shape and only differ in size, in where they stand or in the width of the foot. */
const SAME_BUT_SIZE = 'cosuvwxz';
const SAME_BUT_PLACE = 'py';
const SAME_BUT_FOOT = 'l';
// Drawn exactly, they are 50 and 70 high, have their middle at -13 and -35, and the foot is 0.29 and 0.53 as wide as
// the letter is high. Between these limits both are right.
const SMALL_UP_TO = 68;
const CAPITAL_FROM = 50.5;
const SMALL_BELOW = -30;
const CAPITAL_ABOVE = -18;
const SMALL_FOOT_UP_TO = 0.51;
const CAPITAL_FOOT_FROM = 0.34;

function lookAlike(a: string, b: string): boolean {
  // Without its bars the I is the l without its foot.
  if (a === b || (PLAIN_LINES.includes(a) && PLAIN_LINES.includes(b))) return true;
  return a.toLowerCase() === b.toLowerCase() && (SAME_BUT_SIZE + SAME_BUT_PLACE + SAME_BUT_FOOT).includes(a.toLowerCase());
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

const around = (boxes: readonly Box[]): Box => boxOf(boxes.flatMap(({ left, right, top, bottom }) => [{ x: left, y: top }, { x: right, y: bottom }]));

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const extentOf = ({ left, right, top, bottom }: Box): number => Math.max(right - left, bottom - top);
const isLine = (stroke: readonly Point[]): boolean => extentOf(boxOf(stroke)) >= SPECK;

/** How often `line` goes round in one direction, in a letter of this `size`. */
function turnsOf(line: readonly Point[], size: number): number {
  // Coarse, so that trembling does not count.
  const directions = directionsAt(evenly(line, Math.ceil((8 * lengthOf(line)) / size)));
  const angles = directions.slice(1).map(({ x, y }, i) => Math.atan2(directions[i]!.x * y - directions[i]!.y * x, directions[i]!.x * x + directions[i]!.y * y));
  return Math.abs(angles.reduce((sum, angle) => sum + angle, 0)) / (2 * Math.PI);
}

/** A mark above everything else that can be the dot of an i, be it a touch, a ring or a dash. */
function dotOf(strokes: Strokes, lines: Strokes): { stroke: readonly Point[]; isApart: boolean } | undefined {
  const boxes = lines.map(boxOf);
  for (const stroke of strokes) {
    const rest = boxes.filter((_, i) => lines[i] !== stroke);
    if (stroke.length === 0 || rest.length === 0) continue;
    const [dot, body] = [boxOf(stroke), around(rest)];
    const height = body.bottom - body.top;
    const [x, y] = [(dot.left + dot.right) / 2, (dot.top + dot.bottom) / 2];
    const isAbove = y < body.top && x > body.left - 0.4 * height && x < body.right + 0.4 * height;
    if (isAbove && extentOf(dot) < 0.4 * height) return { stroke, isApart: extentOf(dot) < 0.25 * height };
  }
  return undefined;
}

const isNear = (a: readonly Point[], b: readonly Point[]): boolean => {
  // In steps, for the points of a quick finger lie far apart.
  const [from, to] = [a, b].map((line) => evenly(line, Math.ceil(lengthOf(line) / 4))) as [Point[], Point[]];
  return from.some((point) => to.some((other) => distance(point, other) <= APART));
};

/** `lines` without what the ball of the hand has left beside them. */
function withoutSmears(lines: Strokes): Strokes {
  return lines.filter((line) => {
    if (extentOf(boxOf(line)) >= LARGEST_SMEAR) return true;
    const others = lines.filter((other) => other !== line);
    return !others.some((other) => extentOf(boxOf(other)) >= LARGEST_SMEAR) || others.some((other) => isNear(line, other));
  });
}

/** Whether anything lies between two legs, as the bar of the A does. */
function hasBar(lines: Strokes, size: number): boolean {
  // In steps that grow with the letter and are too short to skip the place that is looked for.
  const parts = lines.map((line) => evenly(line, Math.ceil(lengthOf(line) / (REACH_OF_BAR * size))));
  const [points, directions] = [parts.flat(), parts.flatMap((part) => directionsAt(part, 2))];
  /** The point farthest in one direction. */
  const farthest = (x: number, y: number): Point => points.reduce((best, point) => (x * point.x + y * point.y > x * best.x + y * best.y ? point : best));
  const [tip, left, right] = [farthest(0, -1), farthest(-1, 1), farthest(1, 1)];
  const [dx, dy] = [(left.x + right.x) / 2 - tip.x, (left.y + right.y) / 2 - tip.y];
  const length = Math.hypot(dx, dy) || 1;
  return points.some(({ x, y }, i) => {
    // Legs that cross each other are none.
    if (Math.abs(directions[i]!.x * dx + directions[i]!.y * dy) > ACROSS * length) return false;
    const along = ((x - tip.x) * dx + (y - tip.y) * dy) / length ** 2;
    const beside = Math.abs((x - tip.x) * dy - (y - tip.y) * dx) / length;
    return along >= HIGHEST_BAR && along <= 1 && beside <= REACH_OF_BAR * size;
  });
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
    this.lines = withoutSmears(strokes.filter(isLine));
    this.box = boxOf(this.lines.flat());
    this.isSpiral = this.lines.some((line) => turnsOf(line, extentOf(this.box)) > MOST_TURNS);
    if (this.lines.length === 0 || extentOf(this.box) < SMALLEST) return;
    this.whole = cloudOf(this.lines);
    this.dot = dotOf(strokes, this.lines);
    if (this.dot) this.undotted = cloudOf(this.lines.filter((line) => line !== this.dot!.stroke));
  }

  /** How well `form` matches in the best of its ways of writing; undefined if it does not by far. */
  match(form: string, hopeless?: number): Match | undefined {
    // The first letter, for `form` may be one in the mirror.
    const ink = DOTTED.includes(form[0]!) ? this.undotted : this.whole;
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
    if (!match || match.cost > MOST_COST || match.gap > MOST_GAP || match.excess > (PLAIN_LINES.includes(form) ? MOST_BESIDE_LINE : MOST_EXCESS)) return false;
    if (this.isScribbled(form) || (this.isRing && RING_AND_STEM.includes(form))) return false;
    if (form === 'A' && !hasBar(this.lines, extentOf(this.box))) return false;
    if (PLAIN_LINES.includes(form) && this.height < LOWEST_LINE) return false;
    return !(WOULD_BE_DOTTED.includes(form) && this.dot?.isApart);
  }

  /** Whether it is `form` rather than any other letter, but perhaps in the wrong size. */
  isRather(form: string): boolean {
    if (!this.resembles(form)) return false;
    const own = this.match(form)!.cost;
    // No head start against the mirror, for then it is certain which of the two it is.
    if (ONE_SIDED.includes(form) && (this.match(inMirror(form), HOPELESS + 3 * own)?.cost ?? Infinity) < own) return false;
    const better = (own - HEAD_START) / BENEFIT;
    return FORMS.every((rival) => {
      // The body of an i is a plain line, and with a foot an l.
      if (lookAlike(form, rival) || (form === 'i' && PLAIN_LINES.includes(rival))) return true;
      return (this.match(rival, HOPELESS + 3 * better)?.cost ?? Infinity) >= better;
    });
  }

  /** Whether the size or the place on the writing lines is that of `form`, for those that differ in nothing else. */
  hasSizeOf(form: string): boolean {
    const { box: { left, right }, height } = this;
    const letter = form.toLowerCase();
    if (SAME_BUT_SIZE.includes(letter)) return isSmall(form) ? height < SMALL_UP_TO : height > CAPITAL_FROM;
    if (SAME_BUT_PLACE.includes(letter)) return isSmall(form) ? this.middle > SMALL_BELOW : this.middle < CAPITAL_ABOVE;
    if (SAME_BUT_FOOT.includes(letter)) return isSmall(form) ? right - left < SMALL_FOOT_UP_TO * height : right - left > CAPITAL_FOOT_FROM * height;
    return true;
  }

  /** Whether nothing was drawn that does not belong to `form`. */
  isOnTheWayTo(form: string): boolean {
    if (!this.whole) return true;
    const match = this.match(form) ?? (DOTTED.includes(form) ? compare(this.whole, templates.get(form)![0]!.cloud) : undefined);
    return !!match && match.extra < STRAY;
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
  shapeOf(form); // It complains about anything else.
  const drawing = new Drawing(strokes);
  if (drawing.isRather(form) && drawing.hasSizeOf(form)) return 'fits';
  const other = otherCaseOf(form);
  if (drawing.isRather(other) && drawing.hasSizeOf(other)) return 'otherCase';
  return drawing.isOnTheWayTo(form) ? 'unfinished' : 'no';
}

/** Whether `strokes` clearly are a letter other than those in `forms`. Changes nothing about what fits. */
export function isOtherLetter(strokes: Strokes, forms: readonly string[]): boolean {
  const drawing = new Drawing(strokes);
  const asked = forms.map((form) => form.toLowerCase());
  return FORMS.some((other) => !asked.includes(other.toLowerCase()) && drawing.isRather(other) && drawing.hasSizeOf(other));
}

/** How much larger, or higher up, the capital has to be than the small letter next to it. */
const LARGER = 1.04;
const HIGHER = 8;
/** In how many places it is tried to divide the strokes: between the letters and beside smears, but not everywhere in a scrawl. */
const MOST_CUTS = 4;

/**
 * Whether `strokes` are both forms of `letter`, in any order and place side by
 * side. The strokes are divided into two groups in every way that a line from
 * top to bottom or a moment in time can do it.
 */
export function checkPair(strokes: Strokes, letter: string): PairVerdict {
  const [upper, lower] = [letter.toUpperCase(), letter.toLowerCase()];
  shapeOf(upper);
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
  /** The strokes in two parts, where there is most space between these or least in common. */
  const cutsOf = (order: Strokes): [Strokes, Strokes][] => {
    const boxes = order.map(boxOf);
    return order.slice(1)
      .map((_, i) => {
        const [a, b] = [around(boxes.slice(0, i + 1)), around(boxes.slice(i + 1))];
        return { cut: i + 1, space: Math.max(b.left - a.right, a.left - b.right) };
      })
      .sort((a, b) => b.space - a.space)
      .slice(0, MOST_CUTS)
      .map(({ cut }) => [order.slice(0, cut), order.slice(cut)]);
  };
  const cuts = [...cutsOf(inPlace), ...cutsOf(inTime)];
  for (const [a, b] of cuts) {
    const parts = [drawingOf(a), drawingOf(b)] as const;
    for (const [capital, small] of [parts, [parts[1], parts[0]] as const]) {
      if (!capital.resembles(upper) || !small.resembles(lower)) continue;
      if (SAME_BUT_SIZE.includes(lower) && capital.height < LARGER * small.height) continue;
      if (SAME_BUT_PLACE.includes(lower) && capital.middle > small.middle - HIGHER) continue;
      if (SAME_BUT_FOOT.includes(lower) && !(capital.hasSizeOf(upper) && small.hasSizeOf(lower))) continue;
      if (capital.isRather(upper) && small.isRather(lower)) return { verdict: 'fits', found: ['upper', 'lower'] };
    }
  }
  const whole = drawingOf(inTime);
  // One of them alone, or beside something that is not the other one yet.
  const parts = [whole, ...cuts.flat().map(drawingOf)];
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

/** How many steps with a direction `strokes` have. */
const countOf = (strokes: Strokes): number => strokes.map(lengthOf).reduce((sum, length) => sum + (length < STEP ? 0 : Math.ceil(length / STEP)), 0);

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

/** Whether `ink` runs along `path` everywhere, but for short pieces. */
function isFollowed(path: Step[], ink: Step[]): boolean {
  const inkLines = ink.filter(({ direction }) => direction);
  let leftOut = 0;
  let most = LEFT_OUT;
  for (const step of path) {
    if (!step.direction) {
      if (ink.every(({ point }) => distance(point, step.point) > NEAR_DOT)) return false;
    } else if (follows(step, inkLines)) {
      leftOut = 0;
      most = LEFT_OUT;
    } else {
      leftOut += STEP;
      if (step.isEnd) most = LEFT_OUT_AT_END;
      if (leftOut > most) return false;
    }
  }
  return true;
}

/**
 * Whether `strokes` follow the `dashed` lines everywhere, which may be those
 * of one letter or of two, at the place where they are shown. Simpler and more
 * exact than `checkLetter`, since it is known where every line has to be.
 */
export function checkTraced(strokes: Strokes, dashed: Strokes): Exclude<Verdict, 'otherCase'> {
  const path = steps(dashed);
  if (path.length === 0) throw new Error('No dashed lines to compare with');
  // First of all, for the work below grows with the amount of ink.
  if (countOf(strokes) > MOST_ROUNDS * countOf(dashed)) return 'no';
  const written = steps(strokes);
  if (written.length === 0) return 'unfinished';
  const ink = shifted(written, path);
  const [inkLines, pathLines] = [ink, path].map((all) => all.filter(({ direction }) => direction)) as [Step[], Step[]];
  const onDashes = inkLines.filter((step) => follows(step, pathLines)).length;
  if (onDashes < LEAST_ON_DASHES * inkLines.length) return 'no';
  return isFollowed(path, ink) ? 'fits' : 'unfinished';
}

/** Which of the `dashed` lines are followed everywhere already, whatever else there is. Looks only at as much ink as `checkTraced` allows. */
export function tracedLines(strokes: Strokes, dashed: Strokes): boolean[] {
  const written = steps(strokes).slice(0, Math.ceil(MOST_ROUNDS * countOf(dashed)) + dashed.length);
  const ink = written.length > 0 ? shifted(written, steps(dashed)) : [];
  return dashed.map((line) => isFollowed(steps([line]), ink));
}
