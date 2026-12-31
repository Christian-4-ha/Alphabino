import type { Point } from '../../writing/path';
import { shapeOf } from '../../writing/shapes';

/** One stroke of the letters asked, at the place where they are shown. */
export interface ModelStroke {
  /** SVG path, still to be moved to the right by `x`. */
  path: string;
  x: number;
  /** Where it runs, moved already. */
  points: Point[];
}

/** A part of the writing field, in the units of `LINES`, the middle being at x = 0. */
export interface Frame {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The same for all letters, so that size and place give nothing away. */
const TOP = -90;
const HEIGHT = 125;
const WIDTH = 125;
/** Two letters are smaller, for they need the room side by side. */
const PAIR_WIDTH = 180;
/** Where the space of the capital ends and that of the small letter begins: capitals are wider. */
export const PAIR_BORDER = 10;

/** What has to be seen of the writing field for one letter or for two. */
export function frameFor(count: number): Frame {
  const width = count > 1 ? PAIR_WIDTH : WIDTH;
  return { left: -width / 2, top: TOP, width, height: HEIGHT };
}

/** The strokes of `forms`, a single letter or capital and small letter side by side, in the order of writing. */
export function modelOf(forms: readonly string[]): ModelStroke[] {
  const frame = frameFor(forms.length);
  const middles = forms.length > 1 ? [(frame.left + PAIR_BORDER) / 2, (PAIR_BORDER + frame.left + frame.width) / 2] : [0];
  return forms.flatMap((form, i) => {
    const { strokes } = shapeOf(form);
    const xs = strokes.flatMap(({ points }) => points.map(({ x }) => x));
    const x = middles[i]! - (Math.min(...xs) + Math.max(...xs)) / 2;
    return strokes.map(({ path, points }) => ({ path, x, points: points.map((point) => ({ x: point.x + x, y: point.y })) }));
  });
}

/** How a field shows the units: CSS px per unit, and which units are in its upper left corner. */
export interface View {
  scale: number;
  left: number;
  top: number;
}

/** `frame` as large as possible in the middle of a field of `width` and `height`, like an SVG shows its view box. */
export function viewOf(frame: Frame, width: number, height: number): View {
  const scale = Math.max(0.01, Math.min(width / frame.width, height / frame.height));
  return {
    scale,
    left: frame.left + frame.width / 2 - width / scale / 2,
    top: frame.top + frame.height / 2 - height / scale / 2,
  };
}
