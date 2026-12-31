import type { Letter, Picture } from '../../content';
import { formsOf } from '../../learning/case-mode';
import type { CaseMode, LetterForm } from '../../learning/case-mode';
import type { LetterTask } from '../../learning/task';
import { button, el } from '../../screens/dom';
import { icon } from '../../screens/icons';
import type { IconName } from '../../screens/icons';
import type { Images } from './images';
import { drawLetter } from './letter-card';

export interface BoardTaps {
  onLetter(): void;
  /** One of the switches for capital and small letters. */
  onForm(form: LetterForm): void;
  onPick(picture: Picture): void;
  /** The big picture after the solution. */
  onFound(): void;
  /** The speaker on the right: all pictures before the solution, one after it. */
  onListen(): void;
  onMore(): void;
  onNext(): void;
}

/** Everything to be seen of a task. Knows nothing of rules, sound and time. */
export interface Board {
  element: HTMLElement;
  showTask(task: LetterTask, mode: CaseMode): void;
  /** The forms of the letter, and which of the switches are on. */
  showLetter(letter: Letter, mode: CaseMode): void;
  /** The switch stays on, because nothing would be left to see. */
  refuseForm(form: LetterForm): void;
  /** The switch that takes no taps for now; null for none. */
  showResting(form: LetterForm | null): void;
  /** Highlights one option while it is named; null for none. */
  highlight(picture: Picture | null): void;
  wiggle(picture: Picture): void;
  /** The option grows until it fills the right side. */
  showSolution(picture: Picture, hasMore: boolean): void;
  showAnother(picture: Picture): void;
}

const SPARKS = 14;
/** As long as the animation in the style sheet. */
const WIGGLE_MS = 400;

/** Little blocks and dots that fly over the picture; see `.spark`. */
function sparks(): HTMLElement {
  return el('div', { className: 'sparks', ariaHidden: 'true' }, ...Array.from({ length: SPARKS }, (_, i) => {
    const spark = el('span', { className: 'spark' });
    spark.style.setProperty('--angle', `${(i * 360) / SPARKS}deg`);
    return spark;
  }));
}

function tool(className: string, name: IconName, label: string, onTap: () => void): HTMLButtonElement {
  return button({ className: `tool ${className}`, label, onTap }, icon(name));
}

const wiggleNode = (node: HTMLElement | undefined): void => {
  node?.classList.add('is-wiggling');
  setTimeout(() => node?.classList.remove('is-wiggling'), WIGGLE_MS);
};

/** Without `hasSwitches` nobody can choose between capital and small letters. */
export function createBoard(images: Images, taps: BoardTaps, hasSwitches = true): Board {
  // A shortcut only: the speaker below it does the same and can be reached by everybody.
  const letter = el('div', { className: 'letter-card block', role: 'img', onclick: taps.onLetter });
  const formSwitch = (form: LetterForm, text: string, label: string) =>
    button({ className: 'tool tool--form', label, onTap: () => taps.onForm(form) }, text);
  const switches = { upper: formSwitch('upper', 'A', 'Großbuchstaben'), lower: formSwitch('lower', 'a', 'Kleinbuchstaben') };
  for (const form of Object.values(switches)) form.hidden = !hasSwitches;

  const options = el('div', { className: 'picks' });
  const solution = el('div', { className: 'solution', hidden: true });

  const listen = tool('', 'speaker', '', taps.onListen);
  const more = tool('tool--more', 'arrow', 'Noch ein Bild', taps.onMore);
  const next = tool('tool--next', 'nextLetter', 'Nächster Buchstabe', taps.onNext);

  const element = el('div', { className: 'board' },
    el('div', { className: 'board__grid' },
      letter,
      el('div', { className: 'pictures' }, options, solution),
      el('div', { className: 'tools' }, switches.upper, tool('', 'speaker', 'Buchstaben anhören', taps.onLetter), switches.lower),
      el('div', { className: 'tools' }, listen, more, next)));

  let shown = new Map<string, HTMLButtonElement>();
  let found: HTMLButtonElement | undefined;

  function setSolved(solved: boolean, hasMore: boolean): void {
    options.classList.toggle('is-over', solved);
    solution.hidden = !solved;
    listen.setAttribute('aria-label', solved ? 'Wort anhören' : 'Bilder anhören');
    more.hidden = !hasMore;
    next.hidden = !solved;
  }

  function fill(target: HTMLButtonElement, picture: Picture): void {
    target.setAttribute('aria-label', `${picture.word} anhören`);
    target.replaceChildren(images.of(picture));
  }

  function showLetter(asked: Letter, mode: CaseMode): void {
    const forms = formsOf(asked, mode);
    letter.setAttribute('aria-label', `Buchstabe ${forms.join(' ')}`);
    letter.replaceChildren(drawLetter(forms));
    for (const form of ['upper', 'lower'] as const) {
      switches[form].setAttribute('aria-pressed', String(mode === form || mode === 'both'));
    }
  }

  return {
    element,
    showLetter,
    refuseForm: (form) => wiggleNode(switches[form]),
    showResting(resting) {
      for (const form of ['upper', 'lower'] as const) switches[form].classList.toggle('is-resting', form === resting);
    },
    showTask(task, mode) {
      showLetter(task.letter, mode);
      shown = new Map(task.options.map((picture) => [picture.id, button(
        { className: 'pick block', label: picture.word, onTap: () => taps.onPick(picture) },
        images.of(picture),
      )]));
      options.replaceChildren(...shown.values());
      solution.replaceChildren();
      setSolved(false, false);
    },
    highlight(picture) {
      for (const [id, node] of shown) node.classList.toggle('is-named', id === picture?.id);
    },
    wiggle: (picture) => wiggleNode(shown.get(picture.id)),
    showSolution(picture, hasMore) {
      found = button({ className: 'found block', onTap: taps.onFound });
      fill(found, picture);
      found.dataset.corner = String([...shown.keys()].indexOf(picture.id));
      // Its own box is empty now, because the image has moved.
      shown.get(picture.id)?.classList.add('is-found');
      solution.replaceChildren(found, sparks());
      setSolved(true, hasMore);
    },
    showAnother(picture) {
      if (!found) return;
      found.classList.add('is-swapped');
      fill(found, picture);
    },
  };
}
