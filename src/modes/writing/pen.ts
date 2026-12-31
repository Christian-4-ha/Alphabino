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
 * at a time: who comes down while another one is writing leaves no ink at all,
 * and a hand that only lies there never becomes the one that writes. All
 * places are in the units of `LINES`.
 */
export interface Pen {
  /** The finished strokes. */
  readonly strokes: Strokes;
  /** The stroke to be seen that is not finished yet. */
  readonly current: readonly Point[] | undefined;
  /** False while something only lies there. */
  readonly isDrawing: boolean;
  down(contact: Contact, point: Point): void;
  move(id: number, points: readonly Point[]): void;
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

interface Trace extends Contact {
  points: Point[];
}

export function createPen(onChange: (change: Change) => void): Pen {
  let strokes: Point[][] = [];
  /** Who may still write, in the order in which they came down. Only one if `isDrawing`. */
  let traces: Trace[] = [];
  let isDrawing = false;
  let pencilUntil = -Infinity;

  const traceOf = (id: number): Trace | undefined => traces.find((trace) => trace.id === id);

  function end(trace: Trace, isInk: boolean): void {
    const isCurrent = trace === traces[0];
    traces = traces.filter((other) => other !== trace);
    if (isCurrent) isDrawing = false;
    if (isInk) strokes = [...strokes, trace.points];
    if (isInk || isCurrent) onChange(isInk && isCurrent && traces.length === 0 ? 'ended' : 'redraw');
  }

  function up(id: number, time: number): void {
    const trace = traceOf(id);
    if (!trace) return;
    if (trace.type === 'pen') pencilUntil = time + PENCIL_MS;
    const isHand = !isDrawing && traces.length > 1 && time - trace.time > LONGEST_TAP_MS;
    end(trace, !isHand);
  }

  return {
    get strokes() { return strokes; },
    get current() { return traces[0]?.points; },
    get isDrawing() { return isDrawing; },
    down(contact, point) {
      const { type, isPrimary, time } = contact;
      if (type === 'touch' && time < pencilUntil) return;
      if (isPrimary) {
        // Whoever else of this type is still known was lifted without a word.
        for (const { id, type: other } of traces) if (other === type) up(id, time);
      }
      const trace = { ...contact, points: [point] };
      if (type === 'pen' && traces.length > 0) {
        traces = [trace];
        isDrawing = true;
        return onChange('redraw');
      }
      if (isDrawing) return;
      traces.push(trace);
      isDrawing = type === 'pen';
      if (traces.length === 1) onChange('begun');
    },
    move(id, points) {
      const trace = traceOf(id);
      if (!trace) return;
      trace.points.push(...points);
      const [start] = trace.points;
      if (!isDrawing && points.some(({ x, y }) => Math.hypot(x - start!.x, y - start!.y) >= LEAST_MOVE)) {
        const isSeen = trace === traces[0];
        traces = [trace];
        isDrawing = true;
        onChange(isSeen ? 'longer' : 'redraw');
      } else if (trace === traces[0]) {
        onChange('longer');
      }
    },
    up,
    cancel(id) {
      const trace = traceOf(id);
      if (trace) end(trace, false);
    },
    cancelAll() {
      for (const trace of traces) end(trace, false);
    },
    clear() {
      strokes = [];
      traces = [];
      isDrawing = false;
      onChange('redraw');
    },
  };
}
