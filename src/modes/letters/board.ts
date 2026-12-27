import type { Picture } from '../../content';
import type { LetterTask } from '../../learning/task';
import { button, el } from '../../screens/dom';
import { icon } from '../../screens/icons';
import type { IconName } from '../../screens/icons';
import type { Images } from './images';
import { drawLetter } from './letter-card';

export interface BoardTaps {
  onLetter(): void;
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
  showTask(task: LetterTask): void;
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

export function createBoard(images: Images, taps: BoardTaps): Board {
  // A shortcut only: the speaker below it does the same and can be reached by everybody.
  const letter = el('div', { className: 'letter-card block', role: 'img', onclick: taps.onLetter });
  const options = el('div', { className: 'picks' });
  const solution = el('div', { className: 'solution', hidden: true });

  const listen = tool('', 'speaker', '', taps.onListen);
  const more = tool('tool--more', 'arrow', 'Noch ein Bild', taps.onMore);
  const next = tool('tool--next', 'nextLetter', 'Nächster Buchstabe', taps.onNext);

  const element = el('div', { className: 'board' },
    el('div', { className: 'board__grid' },
      letter,
      el('div', { className: 'pictures' }, options, solution),
      el('div', { className: 'tools' }, tool('', 'speaker', 'Buchstaben anhören', taps.onLetter)),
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

  return {
    element,
    showTask(task) {
      letter.setAttribute('aria-label', `Buchstabe ${task.display}`);
      letter.replaceChildren(drawLetter(task.display));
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
    wiggle(picture) {
      const node = shown.get(picture.id);
      node?.classList.add('is-wiggling');
      setTimeout(() => node?.classList.remove('is-wiggling'), WIGGLE_MS);
    },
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
