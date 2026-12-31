export interface Point {
  x: number;
  y: number;
}

/** The longest step between two points of a curve. */
const STEP = 2;

/**
 * The points along an SVG path of `M`, `L` and `C`, all of them absolute. A
 * path that only consists of a dot is written with `h0`, so that it can be drawn.
 */
export function pointsOf(path: string): Point[] {
  const points: Point[] = [];
  for (const [, command, rest] of path.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const values = rest!.trim().split(/[\s,]+/).map(Number);
    if (command === 'M' && points.length === 0 && values.length === 2) {
      points.push({ x: values[0]!, y: values[1]! });
    } else if (command === 'L' && values.length === 2) {
      addLine(points, { x: values[0]!, y: values[1]! });
    } else if (command === 'C' && values.length === 6) {
      addCurve(points, values);
    } else if (command !== 'h' || values[0] !== 0) {
      throw new Error(`Not a path of a letter: ${path}`);
    }
  }
  return points;
}

function addLine(points: Point[], to: Point): void {
  const from = points.at(-1)!;
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / STEP);
  for (let i = 1; i < steps; i++) points.push({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps });
  points.push(to);
}

function addCurve(points: Point[], [x1, y1, x2, y2, x3, y3]: number[]): void {
  const { x: x0, y: y0 } = points.at(-1)!;
  const outline = Math.hypot(x1! - x0, y1! - y0) + Math.hypot(x2! - x1!, y2! - y1!) + Math.hypot(x3! - x2!, y3! - y2!);
  const steps = Math.ceil(outline / STEP);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const at = (a: number, b: number, c: number, d: number): number => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
    points.push({ x: at(x0, x1!, x2!, x3!), y: at(y0, y1!, y2!, y3!) });
  }
  points.push({ x: x3!, y: y3! });
}
