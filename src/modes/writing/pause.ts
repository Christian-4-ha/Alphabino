import type { Strokes } from '../../writing/check';
import { shapeOf } from '../../writing/shapes';

/**
 * How long after a stroke the app looks by itself. Children lift the finger
 * for half a second to a second to find the next beginning. Longer than that a
 * finished letter should not have to wait for its applause.
 */
export const NORMAL_MS = 1_000;
/** When the letter is right already but may well go on: an l that becomes an I with bars. */
export const OPEN_MS = 1_800;
/** Along the dashes all of them have to be covered, so nothing can follow. */
export const GUIDED_MS = 400;

/** What is the beginning of another letter or of another way to write it: C of G, F of E, l of nearly everything with a stem. */
export const MAY_GO_ON = 'CFIJLOPTVZclnoruvz';

/** A touch is no stroke, only the dot of an i. */
export const isStroke = (points: readonly { x: number; y: number }[]): boolean =>
  points.some(({ x, y }) => Math.hypot(x - points[0]!.x, y - points[0]!.y) > 7);

/** How long the child has to pause before the app looks whether `strokes` are `forms`. */
export function pauseFor(strokes: Strokes, forms: readonly string[], isGuided: boolean): number {
  if (isGuided) return GUIDED_MS;
  const usual = forms.reduce((count, form) => count + shapeOf(form).strokes.filter(({ points }) => points.length > 1).length, 0);
  const isOpen = forms.some((form) => MAY_GO_ON.includes(form)) || strokes.filter(isStroke).length < usual;
  return isOpen ? OPEN_MS : NORMAL_MS;
}

/** Notices when nothing has been written for a while. */
export interface Watch {
  /** Something is being written. */
  hold(): void;
  /** Nothing is, from now on. Reports it after `ms`, unless something happens before. */
  rest(ms: number): void;
}

export function createWatch(onPause: () => void): Watch {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const hold = () => clearTimeout(timer);
  return {
    hold,
    rest(ms) {
      hold();
      timer = setTimeout(onPause, ms);
    },
  };
}
