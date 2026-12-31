import type { Letter } from '../../content';
import { CASE_MODES, formsOf } from '../../learning/case-mode';
import type { CaseMode, WritingChoice } from '../../learning/case-mode';
import { resultsOf } from '../../learning/statistics';
import type { Ways } from '../../learning/ways';
import { el } from '../dom';
import { icon } from '../icons';
import { writingNames } from '../writing-names';
import type { CountedExercise } from './exercises';
import { barsOf, firstWay, hasAnswers, isAnswered, playedLast, summaryOf, waitingLetters, writtenIn } from './letter-bars';
import type { LetterBar } from './letter-bars';
import { hint } from './parts';

export interface LetterStatistics {
  element: HTMLElement;
  /** Another state of the same child. What was chosen to be seen stays. */
  show(progress: Ways[], active: Letter[]): void;
}

/** One of a few, side by side. */
interface Tab<T> { value: T; label: string; content: (Node | string)[] }

const EXAMPLE = 'A';

const swatch = (kind: 'right' | 'wrong'): HTMLElement => el('span', { className: `answers__${kind}` });

/** How many the largest of `counts` has. */
const digits = (counts: number[]): string => String(String(Math.max(...counts)).length);

const legendEntry = (sign: Node, text: string): HTMLElement => el('li', {}, sign, text);

function part(kind: 'right' | 'wrong', share: number): HTMLElement[] {
  if (share === 0) return [];
  const node = swatch(kind);
  node.style.setProperty('--share', String(share));
  return [node];
}

/** What there is to see of a bar. Everything is in the name of its button as well. */
function rowParts(bar: LetterBar, way: CaseMode): HTMLElement[] {
  const name = el('span', { className: 'bar-row__letter' }, writtenIn(bar.letter, way));
  if (bar.isKnown) name.append(icon('star'));
  if (bar.isOff) name.append(icon('off'));
  if (!isAnswered(bar)) return [name, el('span', { className: 'bar-row__none' }, '–')];
  return [
    name,
    el('span', { className: 'bar-row__right' }, String(bar.right)),
    el('span', { className: bar.isCut ? 'answers is-cut' : 'answers' }, ...part('right', bar.rightShare), ...part('wrong', bar.wrongShare),
      el('span', { className: 'answers__number' }, String(bar.wrong))),
  ];
}

/** One row of tabs; `choose` hears of the one that is tapped. */
function tabsOf<T>(label: string, className: string, all: Tab<T>[], choose: (value: T) => void): { element: HTMLElement; mark(value: T): void } {
  const inputs = all.map((tab, i) => el('input', {
    type: 'radio', name: className, value: String(i), ariaLabel: tab.label, onchange: () => choose(tab.value),
  }));
  return {
    element: el('fieldset', { className: `tabs ${className}`, ariaLabel: label }, ...all.map(({ content }, i) =>
      el('label', { className: 'tab' }, inputs[i], el('span', { ariaHidden: 'true' }, ...content)))),
    mark: (value) => inputs.forEach((input, i) => { input.checked = all[i].value === value; }),
  };
}

/**
 * The right and wrong answers for `letters` as bars, for one of the `exercises`
 * and one way of writing at a time, of the child called `name`. `progress` has
 * what it has learnt in each of the `exercises`, in their order.
 */
export function letterStatistics(
  name: string, letters: Letter[], exercises: readonly CountedExercise[],
  first: { progress: Ways[]; active: Letter[]; choice: WritingChoice },
): LetterStatistics {
  let { progress, active } = first;
  let shown = playedLast(progress);
  /** What parents have tapped, or else the last choice of the child. It counts wherever it has something to show. */
  let wanted = first.choice;
  let way = firstWay(wanted, progress[shown]);

  const exerciseTabs = tabsOf('Übung', 'exercise-tabs', exercises.map((exercise, i) => ({
    value: i, label: exercise.fullName, content: [icon(exercise.icon), exercise.name],
  })), (chosen) => {
    shown = chosen;
    way = firstWay(wanted, progress[shown]);
    draw();
  });
  const wayTabs = tabsOf<CaseMode>('Schreibweise', 'way-tabs', CASE_MODES.map((mode) => ({
    value: mode, label: writingNames[mode], content: [el('b', {}, formsOf(EXAMPLE, mode).join(' ')), ' ', writingNames[mode]],
  })), (chosen) => {
    wanted = chosen;
    way = chosen;
    draw();
  });
  const body = el('div', { className: 'statistics__body' });
  const rules = el('div', { className: 'statistics__rules' });

  function emptyState(): HTMLElement[] {
    const before = progress[shown][way] ? ` Was ${name} früher gelernt hat, ist nicht verloren, nur noch nicht gezählt.` : '';
    return [
      el('p', { className: 'statistics__empty' }, icon('practise'), 'Noch nicht gespielt'),
      hint(`${exercises[shown].promise(name)}${before}`),
    ];
  }

  function chart(): HTMLElement[] {
    const ways = progress[shown];
    const bars = barsOf(resultsOf(ways[way]?.statistics, letters), active);
    const known = bars.filter((bar) => bar.isKnown).length;
    const detail = el('p', { className: 'bar-detail', role: 'status' });
    const rows = bars.map((bar) => {
      const { numbers, more } = summaryOf(bar, way);
      const row = el('button', { type: 'button', className: 'bar-row' }, ...rowParts(bar, way));
      row.setAttribute('aria-label', more ? `${numbers}. ${more}` : numbers);
      row.setAttribute('aria-pressed', 'false');
      row.onclick = () => {
        const isChosen = row.getAttribute('aria-pressed') === 'true';
        rows.forEach((other) => { other.setAttribute('aria-pressed', String(other === row && !isChosen)); });
        detail.replaceChildren(...(isChosen ? [] : [el('b', {}, numbers), ...(more ? [el('span', {}, more)] : [])]));
      };
      return row;
    });
    const list = el('ul', { className: `bars bars--${way}`, role: 'list', ariaLabel: 'Antworten je Buchstabe' }, ...rows.map((row) => el('li', {}, row)));
    list.style.setProperty('--rows', String(Math.ceil(bars.length / 2)));
    list.style.setProperty('--right-digits', digits(bars.map(({ right }) => right)));
    list.style.setProperty('--wrong-digits', digits(bars.map(({ wrong }) => wrong)));

    const waiting = waitingLetters(ways[way], active);
    return [
      el('ul', { className: 'bar-legend', role: 'list', ariaLabel: 'Zeichen' },
        legendEntry(swatch('right'), 'richtig'), legendEntry(swatch('wrong'), 'falsch'),
        legendEntry(icon('star'), `kann ${name} schon: ${known}`),
        ...(bars.some((bar) => bar.isCut) ? [legendEntry(el('span', { className: 'answers is-cut' }, swatch('right')), 'Balken gekürzt')] : []),
        ...(bars.some((bar) => bar.isOff) ? [legendEntry(icon('off'), 'ausgeschaltet')] : [])),
      list, detail,
      ...(waiting.length > 0
        ? [hint(el('b', {}, 'Kommt noch: '), waiting.map((letter) => formsOf(letter, way)[0]).join(', '))] : []),
    ];
  }

  function draw(): void {
    exerciseTabs.mark(shown);
    wayTabs.mark(way);
    body.replaceChildren(...(hasAnswers(progress[shown][way]) ? chart() : emptyState()));
    rules.replaceChildren(hint(exercises[shown].rules(name)), hint(exercises[shown].ways));
  }

  draw();
  return {
    element: el('div', { className: 'statistics' }, exerciseTabs.element, wayTabs.element, body, rules),
    show(newProgress, newActive) {
      progress = newProgress;
      active = newActive;
      draw();
    },
  };
}
