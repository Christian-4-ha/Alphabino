import type { Picture } from '../../content';
import type { CaseMode } from '../../learning/case-mode';
import { button, drawing, el } from '../../screens/dom';
import type { Images } from '../images';
import { sparks, tool, wiggleNode } from '../parts';
import { createField } from './field';
import type { Field } from './field';
import type { Reaction, WritingTask } from './game';
import { lineOf } from './guide';
import { frameFor } from './model';

export interface BoardTaps {
  /** The picture or its speaker. */
  onWord(): void;
  onMore(): void;
  onErase(): void;
  /** The child says it is done. */
  onFinish(): void;
  /** The letter after the solution, or its speaker. */
  onLetter(): void;
  onNext(): void;
  /** Ink was added or has disappeared. */
  onInk(isDrawing: boolean): void;
}

/** Everything to be seen of a task. Knows nothing of rules, sound and time. */
export interface Board {
  element: HTMLElement;
  field: Pick<Field, 'strokes' | 'isWriting' | 'erase' | 'stop'>;
  showTask(task: WritingTask, isGuided: boolean, picture: Picture): void;
  /** What "Fertig" leads to as long as the task is not solved. */
  react(reaction: Exclude<Reaction, 'right' | 'over'>): void;
  /** The letter as it should be. With applause, unless the child needed too much help. */
  showSolution(task: WritingTask, isCheered: boolean, hasMore: boolean): void;
  showAnother(picture: Picture): void;
}

/** How long it takes to write the letter once more, for the style sheet. */
const WRITING_MS = 900;

/** So long the applause cannot be skipped: "Nächster" appears where "Fertig" was, which a finger may just be on its way to. */
const APPLAUSE_MS = 1_200;

/** `model` drawn by an invisible hand, one stroke after the other. */
function writtenModel({ model, forms }: WritingTask): SVGElement {
  const { left, top, width, height } = frameFor(forms.length);
  const svg = drawing(`<svg viewBox="${left} ${top} ${width} ${height}">${model.map((stroke) => lineOf(stroke, 'model__line')).join('')}</svg>`);
  const weights = model.map(({ points }) => Math.max(8, points.length));
  const sum = weights.reduce((a, b) => a + b);
  let before = 0;
  svg.querySelectorAll<SVGPathElement>('path').forEach((path, i) => {
    // A dot has no length that could be drawn little by little.
    if (model[i]!.points.length === 1) path.classList.add('model__line--dot');
    else path.setAttribute('pathLength', '1');
    path.style.animationDuration = `${Math.round((WRITING_MS * weights[i]!) / sum)}ms`;
    path.style.animationDelay = `${Math.round((WRITING_MS * before) / sum)}ms`;
    before += weights[i]!;
  });
  return svg;
}

/** Tells the size as in the first mode: both forms are always there, the ones to be written stand out. */
function createSign(onTap: () => void): { element: HTMLElement; show(way: CaseMode): void } {
  const forms = { upper: el('span', {}, 'A'), lower: el('span', {}, 'a') };
  const element = el('div', { className: 'case-sign', role: 'img', onclick: onTap }, forms.upper, forms.lower);
  return {
    element,
    show(way) {
      element.setAttribute('aria-label', { upper: 'Groß schreiben', lower: 'Klein schreiben', both: 'Groß und klein schreiben' }[way]);
      for (const form of ['upper', 'lower'] as const) forms[form].classList.toggle('is-asked', way === form || way === 'both');
    },
  };
}

export function createBoard(images: Images, taps: BoardTaps): Board {
  const field = createField(taps.onInk);
  const picture = button({ className: 'shown-picture block', onTap: taps.onWord });
  const sign = createSign(() => field.hint('size'));
  const solution = el('div', { className: 'field-solution', hidden: true });

  const more = tool('tool--more', 'arrow', 'Noch ein Bild', taps.onMore);
  const erase = tool('', 'eraser', 'Radieren', taps.onErase);
  const finish = tool('tool--next', 'check', 'Fertig', taps.onFinish);
  const listen = tool('tool--more', 'speaker', 'Buchstaben anhören', taps.onLetter);
  const next = tool('tool--next', 'nextLetter', 'Nächster Buchstabe', taps.onNext);

  const element = el('div', { className: 'board' },
    el('div', { className: 'board__grid' },
      picture,
      el('div', { className: 'writing-card block' }, field.element, solution),
      el('div', { className: 'tools' }, tool('', 'speaker', 'Wort anhören', taps.onWord), more),
      el('div', { className: 'tools' }, sign.element, erase, finish, listen, next)));

  let applause: ReturnType<typeof setTimeout>;
  function setSolved(solved: boolean, hasMore: boolean): void {
    solution.hidden = !solved;
    more.hidden = !hasMore;
    for (const node of [sign.element, erase, finish]) node.hidden = solved;
    for (const node of [listen, next]) node.hidden = !solved;
    clearTimeout(applause);
    next.disabled = solved;
    if (solved) applause = setTimeout(() => { next.disabled = false; }, APPLAUSE_MS);
  }

  function showPicture(shown: Picture): void {
    picture.setAttribute('aria-label', `${shown.word} anhören`);
    picture.replaceChildren(images.of(shown));
  }

  return {
    element,
    field,
    showTask(task, isGuided, shown) {
      picture.classList.remove('is-cheering');
      showPicture(shown);
      sign.show(task.way);
      solution.replaceChildren();
      field.showTask(task.way, task.model);
      field.showGuide(isGuided);
      setSolved(false, false);
    },
    react(reaction) {
      if (reaction === 'empty') return wiggleNode(finish);
      if (reaction === 'unfinished') return field.hint('unfinished');
      field.erase();
      if (reaction === 'size') return field.hint('size');
      field.showGuide(true);
      field.hint('missed');
    },
    showSolution(task, isCheered, hasMore) {
      field.close();
      picture.classList.toggle('is-cheering', isCheered);
      solution.replaceChildren(
        button({ className: 'model', label: `Buchstabe ${task.forms.join(' ')} anhören`, onTap: taps.onLetter }, writtenModel(task)),
        ...(isCheered ? [sparks()] : []),
      );
      setSolved(true, hasMore);
    },
    showAnother: showPicture,
  };
}
