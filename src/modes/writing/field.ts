import type { CaseMode } from '../../learning/case-mode';
import { drawing, el } from '../../screens/dom';
import { icon } from '../../screens/icons';
import { tracedLines } from '../../writing/check';
import type { Strokes } from '../../writing/check';
import { LINES } from '../../writing/lines';
import type { Point } from '../../writing/path';
import { guideOf } from './guide';
import { frameFor, PAIR_BORDER, viewOf } from './model';
import type { ModelStroke } from './model';
import { createPen } from './pen';

/** Thickness of the ink, in the units of `LINES`. */
const INK = 7;
/** A finished dot is larger. While the finger is down it could still become a stroke. */
const DOT = 9.5;
/** Far beyond the edges of any field; the style sheet cuts the lines off. */
const FAR = 500;
/** As long as the animations in the style sheet. */
const FADE_MS = 350;
/** As long as the animations in the style sheet as well. */
const HINT_MS = 2_400;
/** Size of the pencil, in shares of the field's height, and where its tip is in its picture. */
const PENCIL = 0.3;
const TIP = { x: 5 / 24, y: 19 / 24 };

/** What the field says without words, after "Fertig". */
export type FieldHint = 'unfinished' | 'size' | 'missed';

/** The writing lines, with the space marked in which the letter belongs, and what the child writes on them. */
export interface Field {
  element: HTMLElement;
  /** What is finished of the drawing, in the units of `LINES`. */
  readonly strokes: Strokes;
  /** Somebody is writing right now. False for a hand that rests on the field. */
  readonly isWriting: boolean;
  /** Empties the field for a new task. */
  showTask(way: CaseMode, model: ModelStroke[]): void;
  /** Shows or hides the dashes along the letters. */
  showGuide(isShown: boolean): void;
  /** The ink fades away. */
  erase(): void;
  /** From now on there is nothing to write any more; the ink gets pale. */
  close(): void;
  hint(hint: FieldHint): void;
  /** Lets go of everything outside the field. */
  stop(): void;
}

/** Strokes on a canvas, sharp on any display, and new points at once instead of with the next picture. */
class Ink {
  private readonly context: CanvasRenderingContext2D;
  private colour = '';
  /** Up to which point the current stroke is there. */
  private drawn = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.context = canvas.getContext('2d')!;
  }

  /** Fits the canvas to its box, which empties it. */
  prepare(width: number, height: number, view: { scale: number; left: number; top: number }): void {
    const density = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(width * density);
    this.canvas.height = Math.round(height * density);
    const scale = view.scale * density;
    this.context.setTransform(scale, 0, 0, scale, -view.left * scale, -view.top * scale);
    this.context.lineCap = 'round';
    this.context.lineJoin = 'round';
    this.colour = getComputedStyle(this.canvas).color;
  }

  draw(strokes: Strokes, current?: readonly Point[]): void {
    this.context.save();
    this.context.setTransform(1, 0, 0, 1, 0, 0);
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.context.restore();
    for (const stroke of strokes) this.line(stroke, 0, DOT);
    this.drawn = 0;
    if (current) this.goOn(current);
  }

  /** Adds what is new of the current stroke. */
  goOn(current: readonly Point[]): void {
    this.line(current, this.drawn);
    this.drawn = Math.max(0, current.length - 1);
  }

  begin(): void {
    this.drawn = 0;
  }

  /** Curves from middle to middle of the points, so that quick strokes have no corners, beginning before the point `from`. */
  private line(points: readonly Point[], from: number, dot = INK): void {
    const { context } = this;
    const [first] = points;
    if (!first) return;
    context.strokeStyle = this.colour;
    if (points.length === 1) {
      context.fillStyle = this.colour;
      context.beginPath();
      context.arc(first.x, first.y, dot / 2, 0, 2 * Math.PI);
      context.fill();
      return;
    }
    const between = (a: Point, b: Point): [number, number] => [(a.x + b.x) / 2, (a.y + b.y) / 2];
    context.lineWidth = INK;
    context.beginPath();
    if (from === 0) context.moveTo(first.x, first.y);
    else context.moveTo(...between(points[from - 1]!, points[from]!));
    for (let i = from; i < points.length - 1; i++) {
      context.quadraticCurveTo(points[i]!.x, points[i]!.y, ...between(points[i]!, points[i + 1]!));
    }
    const last = points.at(-1)!;
    context.lineTo(last.x, last.y);
    context.stroke();
  }
}

/** Where a letter of the size asked belongs. The same for all letters, for it must not tell which one it is. */
function bandsOf(way: CaseMode): string {
  const band = (top: number, left: number, right: number): string =>
    `<rect class="band" x="${left}" y="${top}" width="${right - left}" height="${LINES.base - top}" rx="5"/>`;
  if (way !== 'both') return band(way === 'upper' ? LINES.ascender : LINES.middle, -FAR, FAR);
  return band(LINES.ascender, -FAR, PAIR_BORDER - 2) + band(LINES.middle, PAIR_BORDER + 2, FAR);
}

/** `onInk` is called whenever a stroke begins, goes on or ends, or ink disappears. */
export function createField(onInk: (isDrawing: boolean) => void): Field {
  const paper = drawing('<svg class="field__paper"><g class="field__lines"></g><g class="field__dashes"></g></svg>');
  const [lines, dashes] = [...paper.children] as [Element, Element];
  const marks = drawing('<svg class="field__marks"></svg>');
  const newCanvas = () => el('canvas', { className: 'field__ink' });
  let ink = new Ink(newCanvas());
  const pencil = el('span', { className: 'field__pencil', ariaHidden: 'true' }, icon('pencil'));
  const element = el('div', { className: 'field', role: 'img' }, paper, ink.canvas, marks, pencil);

  let frame = frameFor(1);
  let view = viewOf(frame, 0, 0);
  /** The size that `view` is for. */
  let fitted = { width: 0, height: 0 };
  let model: ModelStroke[] = [];
  let isOpen = false;
  let isGuided = false;
  let hintTimer: ReturnType<typeof setTimeout>;

  const pen = createPen((change) => {
    if (change === 'begun') ink.begin();
    if (change === 'begun' || change === 'longer') ink.goOn(pen.current!);
    else if (change === 'redraw' || pen.strokes.at(-1)!.length === 1) ink.draw(pen.strokes, pen.current);
    if (change === 'ended' || change === 'redraw') drawGuide();
    // The pencil must not cover what is being written now.
    if (change === 'longer' && pen.isDrawing && element.dataset.hint) endHint();
    // A hand that only lies there trembles.
    if (change !== 'longer' || pen.isDrawing) onInk(pen.isDrawing);
  });

  const shown = new Map<Element, string>();
  function drawGuide(): void {
    const source = isGuided ? guideOf(model, tracedLines(pen.strokes, model.map(({ points }) => points))) : { dashes: '', marks: '' };
    for (const [node, content] of [[dashes, source.dashes], [marks, source.marks]] as const) {
      // Otherwise the animations would begin anew.
      if (content !== shown.get(node)) node.innerHTML = content;
      shown.set(node, content);
    }
  }

  function fit(): void {
    const { clientWidth: width, clientHeight: height } = element;
    fitted = { width, height };
    view = viewOf(frame, width, height);
    for (const svg of [paper, marks]) svg.setAttribute('viewBox', `${frame.left} ${frame.top} ${frame.width} ${frame.height}`);
    ink.prepare(width, height, view);
    ink.draw(pen.strokes, pen.current);
    placePencil();
  }

  /** Puts the tip of the pencil where the child has stopped, or as near to it as there is room for all of it. */
  function placePencil(): void {
    const end = pen.strokes.at(-1)?.at(-1);
    if (!end) return;
    const { width, height } = fitted;
    const size = PENCIL * height;
    const within = (value: number, most: number): string => `${Math.max(0, Math.min(most - size, value))}px`;
    Object.assign(pencil.style, {
      width: `${size}px`, height: `${size}px`,
      left: within((end.x - view.left) * view.scale - TIP.x * size, width),
      top: within((end.y - view.top) * view.scale - TIP.y * size, height),
    });
  }

  const resizing = new ResizeObserver(fit);
  resizing.observe(element);

  /** Places in the units of the lines. Whatever is animated at the moment only moves them a little. */
  function placesOf(events: readonly PointerEvent[]): Point[] {
    // Right after the device was turned the observer has not told yet.
    if (element.clientWidth !== fitted.width || element.clientHeight !== fitted.height) fit();
    const { left, top } = element.getBoundingClientRect();
    return events.map(({ clientX, clientY }) => ({ x: view.left + (clientX - left) / view.scale, y: view.top + (clientY - top) / view.scale }));
  }

  const sizeOf = ({ width, height }: PointerEvent): number => Math.max(width, height);

  element.addEventListener('pointerdown', (event) => {
    // Not the other buttons of a mouse or pencil.
    if (!isOpen || event.button > 0) return;
    try {
      // The stroke goes on when it leaves the field.
      element.setPointerCapture(event.pointerId);
    } catch {
      // Lifted again already.
    }
    pen.down({ id: event.pointerId, type: event.pointerType, isPrimary: event.isPrimary, time: event.timeStamp, size: sizeOf(event) }, placesOf([event])[0]!);
  });
  element.addEventListener('pointermove', (event) => {
    // All places since the last picture, where the browser tells them. Some versions of Safari give an empty list.
    const all = event.getCoalescedEvents?.() ?? [];
    pen.move(event.pointerId, placesOf(all.length > 0 ? all : [event]), event.timeStamp, sizeOf(event));
  });
  element.addEventListener('pointerup', (event) => pen.up(event.pointerId, event.timeStamp));
  element.addEventListener('pointercancel', (event) => pen.cancel(event.pointerId));
  // Comes after the other two as well, when nothing is left to do.
  element.addEventListener('lostpointercapture', (event) => pen.up(event.pointerId, event.timeStamp));

  // The style sheet already rules out scrolling and zooming. This keeps Safari from its magnifier, from selecting, from
  // going back at the edge, and from waiting whether the pencil wants to write text.
  for (const type of ['touchstart', 'touchmove'] as const) {
    element.addEventListener(type, (event) => { if (isOpen && event.cancelable) event.preventDefault(); }, { passive: false });
  }
  for (const type of ['contextmenu', 'selectstart', 'dragstart']) element.addEventListener(type, (event) => event.preventDefault());
  const onHidden = () => { if (document.hidden) pen.cancelAll(); };
  document.addEventListener('visibilitychange', onHidden);

  function erase(): void {
    if (pen.strokes.length > 0) {
      const old = ink.canvas;
      ink = new Ink(newCanvas());
      old.before(ink.canvas);
      old.classList.add('is-fading');
      setTimeout(() => old.remove(), FADE_MS);
    }
    pen.clear();
    fit();
  }

  function endHint(): void {
    clearTimeout(hintTimer);
    delete element.dataset.hint;
  }

  return {
    element,
    get strokes() { return pen.strokes; },
    get isWriting() { return pen.isWriting(performance.now()); },
    showTask(way, letters) {
      endHint();
      isOpen = true;
      model = letters;
      isGuided = false;
      frame = frameFor(way === 'both' ? 2 : 1);
      delete element.dataset.closed;
      const names = { upper: 'einen großen Buchstaben', lower: 'einen kleinen Buchstaben', both: 'den großen und den kleinen Buchstaben' };
      element.setAttribute('aria-label', `Schreibfeld für ${names[way]}`);
      lines.innerHTML = bandsOf(way) + Object.entries(LINES)
        .map(([name, y]) => `<line class="line line--${name}" x1="${-FAR}" x2="${FAR}" y1="${y}" y2="${y}"/>`).join('');
      pen.clear();
      fit();
    },
    showGuide(isShown) {
      isGuided = isShown;
      drawGuide();
    },
    erase,
    close() {
      endHint();
      isOpen = false;
      isGuided = false;
      pen.cancelAll();
      drawGuide();
      element.dataset.closed = '';
    },
    hint(hint) {
      endHint();
      placePencil();
      // Read, so that the same animation begins anew.
      void element.offsetWidth;
      element.dataset.hint = hint;
      hintTimer = setTimeout(endHint, HINT_MS);
    },
    stop() {
      clearTimeout(hintTimer);
      resizing.disconnect();
      document.removeEventListener('visibilitychange', onHidden);
    },
  };
}
