import type { Strokes } from '../../writing/check';
import type { Point } from '../../writing/path';

/** Something that has come down on the writing field. */
export interface Contact {
  id: number;
  /** "pen", "touch" or "mouse". */
  type: string;
  /** No other contact of its type was there when it came down. */
  isPrimary: boolean;
  /** In milliseconds, on any clock. */
  time: number;
  /** The larger side of the area it covers, in CSS px; 1 where the browser does not know. */
  size: number;
}

/** What has happened to the ink. */
export type Change =
  | 'begun'
  /** Points were added to the current stroke. */
  | 'longer'
  /** The current stroke is one of the `strokes` now. */
  | 'ended'
  /** Something else than was there, or less. */
  | 'redraw';

/**
 * Makes strokes out of fingers, a pencil or a mouse. Only one of them writes
 * at a time, and only its ink is to be seen. A hand that only lies there never
 * becomes the one that writes. If one slides while it settles, it is taken for
 * the writing finger at first. So these rules decide between the one that is to
 * be seen and another contact:
 *
 * - Ink a child sees growing stays, unless it very likely is a hand's: it is
 *   short, it has come to rest, and the other one has clearly written, farther
 *   than it. Then the other one's stroke is there instead. A very large contact
 *   may have come farther, and need not rest but only be slower.
 * - The one that had to give way is not forgotten. If it goes on by more than
 *   a hand slides, its whole stroke is there again.
 * - Where nobody can know, a finished stroke or dot is kept beside the one to
 *   be seen. Only what happens while that one is moving is no ink.
 *
 * All places are in the units of `LINES`.
 */
export interface Pen {
  /** The finished strokes. */
  readonly strokes: Strokes;
  /** The stroke to be seen that is not finished yet. */
  readonly current: readonly Point[] | undefined;
  /** False while something only lies there. */
  readonly isDrawing: boolean;
  /** False also while the one that draws has come to rest. */
  isWriting(time: number): boolean;
  down(contact: Contact, point: Point): void;
  move(id: number, points: readonly Point[], time: number, size: number): void;
  up(id: number, time: number): void;
  /** The system has taken the contact for something else, such as a gesture or a palm: its ink goes. */
  cancel(id: number): void;
  cancelAll(): void;
  clear(): void;
}

/** From here on a contact writes instead of lying there. */
const LEAST_MOVE = 4;
/** Something that lies there for longer beside others is a hand and no dot. */
const LONGEST_TAP_MS = 800;
/** So long after the pencil every touch is the hand that holds it. */
const PENCIL_MS = 4_000;
/** Who has hardly moved for so long rests. */
const REST_MS = 400;
/** So far a hand may slide while it settles: 30 px on a small iPhone. */
const MOST_SETTLING = 20;
/** So far may slide what is as large as a hand. */
const MOST_SLIDING = 40;
/** Who has come so far, and this many times as far as the one to be seen, has clearly written. */
const LEAST_WRITTEN = 16;
const CLEARLY_FARTHER = 1.5;
/** A hand covers this many times as much as a finger, and more px than a finger pressed flat. */
const HAND_TO_FINGER = 1.8;
const SMALLEST_HAND = 70;

interface Trace extends Contact {
  points: Point[];
  /** How far it has come from its beginning, or from where it lay as a hand. */
  reach: number;
  from: Point;
  /** Where it was, and when, after it had moved the last time. */
  place: Point;
  movedAt: number;
  /** It had to give way, or lay there while another one wrote. */
  isHand: boolean;
  /** Where the one to be seen was when this one came. */
  seenAt: Point | undefined;
}

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const rests = (trace: Trace, time: number): boolean => time - trace.movedAt >= REST_MS;
/** From where on `trace` writes instead of lying there. */
const leastOf = ({ isHand }: Trace): number => (isHand ? MOST_SETTLING : LEAST_MOVE);
const isHandBeside = (hand: Trace, finger: Trace): boolean => hand.size >= SMALLEST_HAND && hand.size >= HAND_TO_FINGER * finger.size;

export function createPen(onChange: (change: Change) => void): Pen {
  let strokes: Point[][] = [];
  /** Who may still write: first the one that writes if `isDrawing`, else the one that came first; at the end those that gave way. */
  let traces: Trace[] = [];
  let isDrawing = false;
  let pencilUntil = -Infinity;

  const traceOf = (id: number): Trace | undefined => traces.find((trace) => trace.id === id);
  const seen = (): Trace | undefined => (traces[0]?.isHand ? undefined : traces[0]);
  const without = (trace: Trace): Trace[] => traces.filter((other) => other !== trace);

  /** Whether `trace` is the finger, and what is to be seen most likely only a hand. */
  function isRather(trace: Trace, time: number): boolean {
    const other = traces[0]!;
    if (other.type === 'pen' || isHandBeside(trace, other)) return false;
    if (trace.reach < Math.max(LEAST_WRITTEN, CLEARLY_FARTHER * other.reach)) return false;
    if (!isHandBeside(other, trace)) return other.reach <= MOST_SETTLING && rests(other, time);
    const isSlower = !!trace.seenAt && 2 * distance(other.points.at(-1)!, trace.seenAt) <= trace.reach;
    return other.reach <= MOST_SLIDING && (rests(other, time) || isSlower);
  }

  /** Whether `trace`, which has just been lifted, may have written beside the one to be seen. */
  function isKept(trace: Trace, time: number): boolean {
    const other = traces[0]!;
    if (other.type === 'pen' || isHandBeside(trace, other)) return false;
    if (rests(other, time)) return trace.reach >= leastOf(trace) || (!trace.isHand && time - trace.time <= LONGEST_TAP_MS);
    return !trace.isHand && trace.reach >= LEAST_WRITTEN && isHandBeside(other, trace);
  }

  /** From now on `trace` has to come far before it counts again. */
  function layDown(trace: Trace): void {
    trace.isHand = true;
    trace.reach = 0;
    trace.from = trace.points.at(-1)!;
  }

  function write(trace: Trace): void {
    const before = traces[0]!;
    if (isDrawing && before !== trace) layDown(before);
    trace.isHand = false;
    const others = without(trace);
    for (const other of others) other.seenAt = trace.points.at(-1);
    traces = [trace, ...others.filter(({ isHand }) => !isHand), ...others.filter(({ isHand }) => isHand)];
    isDrawing = true;
    onChange(before === trace ? 'longer' : 'redraw');
  }

  function end(trace: Trace, isInk: boolean): void {
    const isSeen = trace === seen();
    traces = without(trace);
    if (isInk) strokes = [...strokes, trace.points];
    if (isSeen && isDrawing) {
      isDrawing = false;
      if (isInk) {
        // Whoever lay there beside a finished stroke is a hand for good. Who had to give way may still go on.
        traces = traces.filter(({ isHand }) => isHand);
        traces.forEach(layDown);
      } else {
        // If the one to be seen was a hand, another one may have been writing.
        const [farthest] = traces.filter((other) => other.reach >= leastOf(other)).sort((a, b) => b.reach - a.reach);
        if (farthest) return write(farthest);
      }
    }
    if (isInk || isSeen) onChange(isInk && isSeen && !seen() ? 'ended' : 'redraw');
  }

  function up(id: number, time: number): void {
    const trace = traceOf(id);
    if (!trace) return;
    if (trace.type === 'pen') pencilUntil = time + PENCIL_MS;
    if (isDrawing && trace !== traces[0]) {
      // The other one may have come to rest only now.
      if (isRather(trace, time)) write(trace);
      else return end(trace, isKept(trace, time));
    }
    const isHand = trace.isHand || (!isDrawing && traces.length > 1 && time - trace.time > LONGEST_TAP_MS);
    end(trace, !isHand);
  }

  return {
    get strokes() { return strokes; },
    get current() { return seen()?.points; },
    get isDrawing() { return isDrawing; },
    isWriting: (time) => isDrawing && !rests(traces[0]!, time),
    down(contact, point) {
      const { type, isPrimary, time } = contact;
      if (type === 'touch' && (time < pencilUntil || traces[0]?.type === 'pen')) return;
      if (isPrimary) {
        // Whoever else of this type is still known was lifted without a word.
        for (const { id, type: other } of traces) if (other === type) up(id, time);
      }
      const trace: Trace = { ...contact, points: [point], reach: 0, from: point, place: point, movedAt: time, isHand: false, seenAt: seen()?.points.at(-1) };
      if (type === 'pen' && traces.length > 0) {
        traces = [trace];
        isDrawing = true;
        return onChange('redraw');
      }
      const isSeen = !seen();
      // Before those that gave way.
      traces = [...traces.filter(({ isHand }) => !isHand), trace, ...traces.filter(({ isHand }) => isHand)];
      if (!isSeen) return;
      isDrawing = type === 'pen';
      onChange('begun');
    },
    move(id, points, time, size) {
      const trace = traceOf(id);
      if (!trace) return;
      trace.points.push(...points);
      trace.size = Math.max(trace.size, size);
      for (const point of points) {
        trace.reach = Math.max(trace.reach, distance(point, trace.from));
        if (distance(point, trace.place) >= LEAST_MOVE) [trace.place, trace.movedAt] = [point, time];
      }
      const isWriter = isDrawing && trace === traces[0];
      if (!isWriter && (isDrawing ? isRather(trace, time) : trace.reach >= leastOf(trace))) write(trace);
      else if (trace === seen()) onChange('longer');
    },
    up,
    cancel(id) {
      const trace = traceOf(id);
      if (trace) end(trace, false);
    },
    cancelAll() {
      if (traces.length === 0) return;
      traces = [];
      isDrawing = false;
      onChange('redraw');
    },
    clear() {
      strokes = [];
      traces = [];
      isDrawing = false;
      onChange('redraw');
    },
  };
}
