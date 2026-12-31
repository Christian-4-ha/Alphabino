import type { Point } from './path';

/** A drawing, or a shape to compare it with, as points in equal steps along its lines. */
export interface Cloud {
  count: number;
  x: Float64Array;
  y: Float64Array;
  /** The direction of the line at each point as a unit vector. */
  u: Float64Array;
  v: Float64Array;
  /** 1 at the first point of every line. */
  starts: Uint8Array;
  /** The middle of all, and how far it extends. */
  middle: Point;
  width: number;
  height: number;
  /** Of all lines together. */
  length: number;
}

/** How well a drawing and a shape lie on each other after moving, stretching and tilting the drawing. */
export interface Match {
  /** 0 for the same, up to about 1 for nothing in common. */
  cost: number;
  /** The part of `cost` that comes from pieces of the shape nobody drew, and from drawn ones the shape does not have. */
  missing: number;
  extra: number;
  /** The longest such pieces, in sizes of the shape. */
  gap: number;
  excess: number;
}

/** Enough for the bends of an m or g; the time grows with the square. */
const POINTS = 48;
const ROUNDS = 6;
/** After so many rounds a comparison that is far off will not become good any more. */
const FIRST_LOOK = 2;

// In sizes of the shape:
/** What a line across the expected direction counts as in distance. */
const TURN = 0.16;
/** Points this far away have nothing to do with each other. */
const REACH = 0.2;
/** Points farther away hardly pull at the drawing while it is moved. */
const PULL = 0.09;
/** What is farther away than this belongs to a gap. */
const FAR = 0.13;

/** How strongly the drawing keeps the proportions it has, against being pulled into those of the shape. */
const STIFFNESS = 0.12;
/** The farthest that width and height are stretched differently at the beginning. */
const MOST_STRETCH = 1.8;
/** What counts as the width of a straight line, in heights, and the other way round. */
const THINNEST = 0.25;
/** Being stretched or tilted by this much is free, more adds to the cost. */
const FREE_STRAIN = 0.2;
const FREE_TILT = 0.3;
const STRAIN_COST = 0.5;

export function lengthOf(line: readonly Point[]): number {
  let length = 0;
  for (let i = 1; i < line.length; i++) length += Math.hypot(line[i]!.x - line[i - 1]!.x, line[i]!.y - line[i - 1]!.y);
  return length;
}

/** The middles of `parts` equal parts of `line`. */
export function evenly(line: readonly Point[], parts: number): Point[] {
  const step = lengthOf(line) / parts;
  const points: Point[] = [];
  let passed = 0;
  for (let i = 1; i < line.length; i++) {
    const [from, to] = [line[i - 1]!, line[i]!];
    const piece = Math.hypot(to.x - from.x, to.y - from.y);
    for (let next = (points.length + 0.5) * step; piece > 0 && next <= passed + piece && points.length < parts; next += step) {
      const t = (next - passed) / piece;
      points.push({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
    }
    passed += piece;
  }
  return points;
}

/** The directions at `points`, taken from the neighbours up to `reach` away, so that a trembling hand changes them little. */
export function directionsAt(points: readonly Point[], reach = 1): Point[] {
  return points.map((_, i) => {
    const [before, after] = [points[Math.max(0, i - reach)]!, points[Math.min(points.length - 1, i + reach)]!];
    const [x, y] = [after.x - before.x, after.y - before.y];
    const length = Math.hypot(x, y) || 1;
    return { x: x / length, y: y / length };
  });
}

/** `lines` without any that is only a dot. */
export function cloudOf(lines: readonly (readonly Point[])[]): Cloud {
  const length = lines.reduce((sum, line) => sum + lengthOf(line), 0);
  const parts = lines.filter((line) => lengthOf(line) > 0).map((line) => evenly(line, Math.max(2, Math.round((lengthOf(line) / length) * POINTS))));
  const points = parts.flat();
  const directions = parts.flatMap((part) => directionsAt(part));
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return {
    count: points.length,
    x: Float64Array.from(xs),
    y: Float64Array.from(ys),
    u: Float64Array.from(directions, ({ x }) => x),
    v: Float64Array.from(directions, ({ y }) => y),
    starts: Uint8Array.from(parts.flatMap((part) => part.map((_, i) => (i === 0 ? 1 : 0)))),
    middle: { x: (left + right) / 2, y: (top + bottom) / 2 },
    width: right - left,
    height: bottom - top,
    length,
  };
}

/** Every point's nearest one on the other side, and the square of the distance. */
interface Nearest {
  to: Int32Array;
  distance: Float64Array;
}

const nearestFor = (count: number): Nearest => ({ to: new Int32Array(count), distance: new Float64Array(count) });

/**
 * Lays `drawing` over `shape` as well as possible and tells how well that is.
 * In every round each point finds the nearest one on the other side, and the
 * drawing is moved, stretched and tilted as a whole so that these pairs come
 * together ("iterative closest points"). The order, direction and number of
 * the lines therefore do not matter. Undefined if early on the cost is above
 * `hopeless` already.
 */
export function compare(drawing: Cloud, shape: Cloud, hopeless = Infinity): Match | undefined {
  const n = drawing.count;
  const m = shape.count;
  const size = Math.max(shape.width, shape.height);
  const own = Math.max(drawing.width, drawing.height);
  const turn2 = (TURN * size) ** 2;
  const pull2 = (PULL * size) ** 2;
  const reach2 = (REACH * size) ** 2;

  // The drawing becomes (a b, c d) times its points, plus (e, f); both are measured from their middles.
  let stretchX = Math.max(shape.width, THINNEST * size) / Math.max(drawing.width, THINNEST * own);
  let stretchY = Math.max(shape.height, THINNEST * size) / Math.max(drawing.height, THINNEST * own);
  const mean = Math.sqrt(stretchX * stretchY);
  const uneven = Math.sqrt(Math.min(MOST_STRETCH, Math.max(1 / MOST_STRETCH, stretchX / stretchY)));
  stretchX = mean * uneven;
  stretchY = mean / uneven;
  let [a, b, c, d, e, f] = [stretchX, 0, 0, stretchY, 0, 0];

  const [px, py, pu, pv] = [new Float64Array(n), new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  const forDrawing = nearestFor(n);
  const forShape = nearestFor(m);

  const place = (): void => {
    for (let i = 0; i < n; i++) {
      const x = drawing.x[i]! - drawing.middle.x;
      const y = drawing.y[i]! - drawing.middle.y;
      px[i] = a * x + b * y + e;
      py[i] = c * x + d * y + f;
      const u = a * drawing.u[i]! + b * drawing.v[i]!;
      const v = c * drawing.u[i]! + d * drawing.v[i]!;
      const length = Math.sqrt(u * u + v * v) || 1;
      pu[i] = u / length;
      pv[i] = v / length;
    }
  };

  const pair = (): void => {
    forDrawing.distance.fill(Infinity);
    for (let j = 0; j < m; j++) {
      const qx = shape.x[j]! - shape.middle.x;
      const qy = shape.y[j]! - shape.middle.y;
      const qu = shape.u[j]!;
      const qv = shape.v[j]!;
      let best = Infinity;
      let to = 0;
      for (let i = 0; i < n; i++) {
        const dx = px[i]! - qx;
        const dy = py[i]! - qy;
        const across = pu[i]! * qv - pv[i]! * qu;
        const distance = dx * dx + dy * dy + turn2 * across * across;
        if (distance < best) {
          best = distance;
          to = i;
        }
        if (distance < forDrawing.distance[i]!) {
          forDrawing.distance[i] = distance;
          forDrawing.to[i] = j;
        }
      }
      forShape.distance[j] = best;
      forShape.to[j] = to;
    }
  };

  /** Weighted least squares, held back by `STIFFNESS`. */
  const move = (): void => {
    let [w, wx, wy, wxx, wxy, wyy] = [0, 0, 0, 0, 0, 0];
    let [wp, wq, xp, yp, xq, yq] = [0, 0, 0, 0, 0, 0];
    for (let k = 0; k < n + m; k++) {
      const i = k < n ? k : forShape.to[k - n]!;
      const j = k < n ? forDrawing.to[k]! : k - n;
      const far = (k < n ? forDrawing.distance[k]! : forShape.distance[k - n]!) / pull2;
      const weight = 1 / ((k < n ? n : m) * (1 + (far * far) / 4));
      const x = drawing.x[i]! - drawing.middle.x;
      const y = drawing.y[i]! - drawing.middle.y;
      const p = shape.x[j]! - shape.middle.x;
      const q = shape.y[j]! - shape.middle.y;
      w += weight; wx += weight * x; wy += weight * y;
      wxx += weight * x * x; wxy += weight * x * y; wyy += weight * y * y;
      wp += weight * p; wq += weight * q;
      xp += weight * x * p; yp += weight * y * p; xq += weight * x * q; yq += weight * y * q;
    }
    const [mx, my, mp, mq] = [wx / w, wy / w, wp / w, wq / w];
    const hold = STIFFNESS * w * (own / 3) ** 2;
    const xx = wxx - w * mx * mx + hold;
    const xy = wxy - w * mx * my;
    const yy = wyy - w * my * my + hold;
    const [xToP, yToP] = [xp - w * mx * mp + hold * stretchX, yp - w * my * mp];
    const [xToQ, yToQ] = [xq - w * mx * mq, yq - w * my * mq + hold * stretchY];
    const determinant = xx * yy - xy * xy;
    a = (xToP * yy - yToP * xy) / determinant;
    b = (yToP * xx - xToP * xy) / determinant;
    c = (xToQ * yy - yToQ * xy) / determinant;
    d = (yToQ * xx - xToQ * xy) / determinant;
    e = mp - a * mx - b * my;
    f = mq - c * mx - d * my;
  };

  const share = (distances: Float64Array): number => distances.reduce((sum, distance) => sum + Math.min(1, distance / reach2), 0) / distances.length;

  for (let round = 0; round < ROUNDS; round++) {
    place();
    pair();
    if (round === FIRST_LOOK && (share(forShape.distance) + share(forDrawing.distance)) / 2 > hopeless) return undefined;
    move();
  }
  place();
  pair();

  const longest = (distances: Float64Array, cloud: Cloud): number => {
    let [most, run] = [0, 0];
    for (let i = 0; i < cloud.count; i++) {
      if (cloud.starts[i]) run = 0;
      run = distances[i]! > (FAR * size) ** 2 ? run + 1 : 0;
      most = Math.max(most, run);
    }
    // Pieces of the drawing count as if all of it were as long as the shape.
    return (most * shape.length) / cloud.count / size;
  };

  // How different the stretching is in two directions, and how far it turned: from the parts that turn and mirror.
  const strain = Math.hypot(a - d, b + c) / Math.hypot(a + d, b - c);
  const tilt = Math.abs(Math.atan2(c - b, a + d));
  const missing = share(forShape.distance);
  const extra = share(forDrawing.distance);
  return {
    cost: (missing + extra) / 2 + STRAIN_COST * Math.max(0, strain + Math.max(0, tilt - FREE_TILT) - FREE_STRAIN),
    missing,
    extra,
    gap: longest(forShape.distance, shape),
    excess: longest(forDrawing.distance, drawing),
  };
}
