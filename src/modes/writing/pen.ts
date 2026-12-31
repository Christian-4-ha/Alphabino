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
 * at a time, and all others leave no ink at all. A hand that only lies there
 * never becomes the one that writes. If one slides while it settles, it is
 * taken for the writing finger at first; as soon as the real one shows, that
 * one's stroke is there instead. All places are in the units of `LINES`.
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
/** So far a hand may slide while it settles: 30 px on a small iPhone. Who has come farther writes. */
const MOST_SETTLING = 20;
/** Who writes comes this many times as far as the hand has slid. */
const CLEARLY_FARTHER = 1.5;
/** A hand covers this many times as much as a finger, and at least so many px. */
const HAND_TO_FINGER = 1.8;
const SMALLEST_HAND = 50;

interface Trace extends Contact {
  points: Point[];
  /** How far it has come from its beginning. */
  reach: number;
  /** Where it was, and when, after it had moved the last time. */
  place: Point;
  movedAt: number;
}

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const rests = (trace: Trace, time: number): boolean => time - trace.movedAt >= REST_MS;
const isHandBeside = (hand: Trace, finger: Trace): boolean => hand.size >= SMALLEST_HAND && hand.size >= HAND_TO_FINGER * finger.size;

export function createPen(onChange: (change: Change) => void): Pen {
  let strokes: Point[][] = [];
  /** Who may still write. The first one is to be seen: the one that writes if `isDrawing`, else the one that came first. */
  let traces: Trace[] = [];
  let isDrawing = false;
  let pencilUntil = -Infinity;

  const traceOf = (id: number): Trace | undefined => traces.find((trace) => trace.id === id);

  /** Whether `trace` is the finger, and what is to be seen only the hand that has slid while it settled. */
  function isRather(trace: Trace, time: number, isLifted = false): boolean {
    const seen = traces[0]!;
    if (trace === seen || seen.type === 'pen' || isHandBeside(trace, seen)) return false;
    const hasMoved = trace.reach >= LEAST_MOVE;
    if (hasMoved && isHandBeside(seen, trace)) return true;
    if (seen.reach > MOST_SETTLING || !rests(seen, time)) return false;
    // Whoever is lifted will not come any farther.
    return isLifted ? hasMoved || time - trace.time <= LONGEST_TAP_MS : trace.reach >= CLEARLY_FARTHER * seen.reach;
  }

  function write(trace: Trace): void {
    const isSeen = trace === traces[0];
    // The one before was a hand if there was one, and does not write any more.
    traces = [trace, ...traces.filter((other) => other !== trace && !(isDrawing && other === traces[0]))];
    isDrawing = true;
    onChange(isSeen ? 'longer' : 'redraw');
  }

  function end(trace: Trace, isInk: boolean): void {
    const isCurrent = trace === traces[0];
    traces = traces.filter((other) => other !== trace);
    if (isCurrent && isDrawing) {
      // Whoever was there beside a finished stroke is a hand. If there was none, another one may have been writing.
      const [farthest] = isInk ? [] : [...traces].sort((a, b) => b.reach - a.reach);
      isDrawing = !!farthest && farthest.reach >= LEAST_MOVE;
      if (isDrawing) traces = [farthest!, ...traces.filter((other) => other !== farthest)];
      else if (isInk) traces = [];
    }
    if (isInk) strokes = [...strokes, trace.points];
    if (isInk || isCurrent) onChange(isInk && isCurrent && traces.length === 0 ? 'ended' : 'redraw');
  }

  function up(id: number, time: number): void {
    const trace = traceOf(id);
    if (!trace) return;
    if (trace.type === 'pen') pencilUntil = time + PENCIL_MS;
    if (isDrawing && trace !== traces[0]) {
      if (!isRather(trace, time, true)) {
        traces = traces.filter((other) => other !== trace);
        return;
      }
      write(trace);
    }
    const isHand = !isDrawing && traces.length > 1 && time - trace.time > LONGEST_TAP_MS;
    end(trace, !isHand);
  }

  return {
    get strokes() { return strokes; },
    get current() { return traces[0]?.points; },
    get isDrawing() { return isDrawing; },
    isWriting: (time) => isDrawing && !rests(traces[0]!, time),
    down(contact, point) {
      const { type, isPrimary, time } = contact;
      if (type === 'touch' && (time < pencilUntil || traces[0]?.type === 'pen')) return;
      if (isPrimary) {
        // Whoever else of this type is still known was lifted without a word.
        for (const { id, type: other } of traces) if (other === type) up(id, time);
      }
      const trace: Trace = { ...contact, points: [point], reach: 0, place: point, movedAt: time };
      if (type === 'pen' && traces.length > 0) {
        traces = [trace];
        isDrawing = true;
        return onChange('redraw');
      }
      traces.push(trace);
      if (traces.length > 1) return;
      isDrawing = type === 'pen';
      onChange('begun');
    },
    move(id, points, time, size) {
      const trace = traceOf(id);
      if (!trace) return;
      trace.points.push(...points);
      trace.size = Math.max(trace.size, size);
      for (const point of points) {
        trace.reach = Math.max(trace.reach, distance(point, trace.points[0]!));
        if (distance(point, trace.place) >= LEAST_MOVE) [trace.place, trace.movedAt] = [point, time];
      }
      if (isDrawing ? isRather(trace, time) : trace.reach >= LEAST_MOVE) write(trace);
      else if (trace === traces[0]) onChange('longer');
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
