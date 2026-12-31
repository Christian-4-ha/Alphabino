import type { Point } from '../../writing/path';
import type { ModelStroke } from './model';

/** The first arrow stands clear of the start point, the others follow in these steps. */
const FIRST_ARROW = 17;
const ARROW_STEP = 30;
/** Closer together they could not be told apart, where the hand goes back on its own line. */
const APART = 12;

const numbers = (value: number): string => String(Math.round(value * 10) / 10);

/** SVG source of `stroke` as a line of its own. */
export const lineOf = ({ path, x }: ModelStroke, className: string): string =>
  `<path class="${className}" transform="translate(${numbers(x)} 0)" d="${path}"/>`;

interface Arrow extends Point {
  /** Degrees, 0 being to the right. */
  angle: number;
}

/** Arrows along `points`, in the direction of writing. None on a dot. */
export function arrowsAlong(points: readonly Point[]): Arrow[] {
  const arrows: Arrow[] = [];
  let length = 0;
  let wanted = FIRST_ARROW;
  points.forEach((point, i) => {
    const before = points[i - 1];
    if (!before) return;
    length += Math.hypot(point.x - before.x, point.y - before.y);
    if (length < wanted || [points[0]!, ...arrows].some(({ x, y }) => Math.hypot(x - point.x, y - point.y) < APART)) return;
    // Over some points, for the direction of a single step trembles.
    const [from, to] = [points[Math.max(0, i - 2)]!, points[Math.min(points.length - 1, i + 2)]!];
    arrows.push({ ...point, angle: (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI });
    wanted = length + ARROW_STEP;
  });
  return arrows;
}

/** SVG source of the dashed letter, in two parts. */
export interface Guide {
  /** To lie below the ink. */
  dashes: string;
  /**
   * The start point and the arrows of the stroke that comes next, to lie above
   * the ink, which may cover the beginning. Only of this one, because several
   * strokes may begin in the same place.
   */
  marks: string;
}

export function guideOf(model: readonly ModelStroke[], isDone: readonly boolean[]): Guide {
  const next = isDone.indexOf(false);
  // The next one last, so that nothing covers it.
  const order = model.map((_, i) => i).sort((a, b) => Number(a === next) - Number(b === next));
  const lines = order.map((i) => lineOf(model[i]!, `dashes${i === next ? ' is-next' : isDone[i] ? ' is-done' : ''}`));
  const dashes = lines.join('');
  const points = model[next]?.points;
  if (!points) return { dashes, marks: '' };
  const [start] = points;
  const arrows = arrowsAlong(points).map(({ x, y, angle }) =>
    `<path class="guide__arrow" transform="translate(${numbers(x)} ${numbers(y)}) rotate(${numbers(angle)})" d="M-2.500 -4.500L3 0L-2.500 4.500"/>`);
  return {
    dashes,
    marks: `${arrows.join('')}<g transform="translate(${numbers(start!.x)} ${numbers(start!.y)})"><circle class="guide__start" r="5.500"/></g>`,
  };
}
