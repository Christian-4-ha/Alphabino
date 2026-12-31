import type { Letter } from '../../content';
import { CASE_MODES, formsOf } from '../../learning/case-mode';
import type { CaseMode, WritingChoice } from '../../learning/case-mode';
import { resultsOf } from '../../learning/statistics';
import type { Ways } from '../../learning/ways';
import { el } from '../dom';
import { icon } from '../icons';
import { writingNames } from '../writing-names';
import { barsOf, firstWay, hasAnswers, isAnswered, summaryOf, waitingLetters, writtenIn } from './letter-bars';
import type { LetterBar } from './letter-bars';
import { hint } from './parts';

export interface LetterStatistics {
  element: HTMLElement;
  /** Another state of the same child. The way of writing to be seen stays. */
  show(ways: Ways, active: Letter[]): void;
}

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

/**
 * The right and wrong answers for `letters` as bars, one way of writing at a
 * time, for one exercise of the child called `name`. Knows nothing of modes.
 */
export function letterStatistics(
  name: string, letters: Letter[], first: { ways: Ways; active: Letter[]; choice: WritingChoice },
): LetterStatistics {
  let { ways, active } = first;
  let way = firstWay(first.choice, ways);

  const tabs = el('fieldset', { className: 'way-tabs', ariaLabel: 'Schreibweise' }, ...CASE_MODES.map((mode) => el('label', { className: 'way-tab' },
    el('input', {
      type: 'radio', name: 'statistics-way', value: mode, ariaLabel: writingNames[mode], checked: mode === way,
      onchange: () => {
        way = mode;
        draw();
      },
    }),
    el('span', { ariaHidden: 'true' }, el('b', {}, formsOf(EXAMPLE, mode).join(' ')), ' ', writingNames[mode]))));
  const body = el('div', { className: 'statistics__body' });

  function emptyState(): HTMLElement[] {
    const before = ways[way] ? ` Was ${name} früher gelernt hat, ist nicht verloren, nur noch nicht gezählt.` : '';
    return [
      el('p', { className: 'statistics__empty' }, icon('practise'), 'Noch nicht gespielt'),
      hint(`Hier siehst du später, welche Buchstaben ${name} schon erkennt und welche noch schwerfallen.${before}`),
    ];
  }

  function chart(): HTMLElement[] {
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
    body.replaceChildren(...(hasAnswers(ways[way]) ? chart() : emptyState()));
  }

  draw();
  return {
    element: el('div', { className: 'statistics' }, tabs, body,
      hint('Es zählt der erste Versuch. Einen Stern gibt es, wenn die letzten fünf Antworten richtig waren, verteilt auf mindestens zwei Tage. '
        + 'Ein Fehler nimmt ihn wieder weg.'),
      hint('„Beides“ zählt getrennt: Sind A und a zusammen zu sehen, weiß man nicht, welche Form erkannt wurde. „Gemischt“ zählt bei der Form, '
        + 'die gerade zu sehen war.')),
    show(newWays, newActive) {
      ways = newWays;
      active = newActive;
      draw();
    },
  };
}
