import { button, drawing, el } from './dom';
import type { Screen } from './frame';
import { icon, iconButton } from './icons';

export interface ChoiceCard<T> {
  value: T;
  /** Stands below the drawing, for whoever can read. */
  name: string;
  /** Source of an SVG that says it without words. */
  picture: string;
}

export interface Choice<T> {
  /** What the choice is for. Not to be seen, only for screen readers. */
  title: string;
  cards: ChoiceCard<T>[];
  /** What was chosen last time, which is marked. Undefined if nothing was. */
  last: T | undefined;
  /** The next screen after a tap on a card. */
  choose(value: T): Screen;
  /** Where the way back leads. */
  back: { label: string; screen: Screen };
}

/**
 * One question for a child before a game, as a few large cards. A tap answers
 * it and goes on, in silence. For a second question `choose` returns another
 * screen of this kind.
 */
export const choiceScreen = <T>({ title, cards, last, choose, back }: Choice<T>): Screen => (root, nav) => {
  root.classList.add('start');
  root.append(
    el('header', { className: 'bar' },
      el('h1', { className: 'visually-hidden' }, title),
      iconButton('home', back.label, () => nav.go(back.screen))),
    el('div', { className: `start-cards${cards.length > 2 ? '' : ' start-cards--two'}` }, ...cards.map(({ value, name, picture }) => {
      const card = button({ className: 'start-card block', onTap: () => nav.go(choose(value)) },
        drawing(picture), el('span', { className: 'start-card__name' }, name));
      if (value === last) {
        card.setAttribute('aria-current', 'true');
        card.append(el('span', { className: 'start-card__mark' }, icon('check')));
      }
      return card;
    })),
  );
  return () => {};
};
