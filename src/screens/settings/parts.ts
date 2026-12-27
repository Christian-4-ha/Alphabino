import type { MediaRef } from '../../storage/media';
import { button, el } from '../dom';
import { icon } from '../icons';
import type { IconName } from '../icons';
import { storedImage } from '../stored-image';

/** A part of a page with its heading as its name; `beside` stands in one line with it. */
export function card(id: string, title: string, beside: Node[], ...children: Node[]): HTMLElement {
  const section = el('section', { className: 'card' },
    el('header', { className: 'card__head' }, el('h3', { id }, title), ...beside), ...children);
  section.setAttribute('aria-labelledby', id);
  return section;
}

/** A group of inputs with the heading of its card as its name. */
export function group(headingId: string, className: string, ...children: Node[]): HTMLElement {
  const fieldset = el('fieldset', { className }, ...children);
  fieldset.setAttribute('aria-labelledby', headingId);
  return fieldset;
}

/** Where messages about a change appear. */
export const note = (): HTMLElement => el('p', { className: 'note', role: 'alert' });

export const hint = (...children: (Node | string)[]): HTMLElement => el('p', { className: 'card__hint' }, ...children);

/** The way to the page above. */
export const backButton = (text: string, onTap: () => void): HTMLButtonElement =>
  button({ className: 'button button--quiet', onTap }, icon('back'), text);

export const textButton = (iconName: IconName, text: string, onTap: () => void, className = 'button'): HTMLButtonElement =>
  button({ className, onTap }, icon(iconName), text);

/** One line of a list that leads to a page of its own. */
export function entry(image: HTMLElement, name: string, summary: (Node | string)[], onTap: () => void): HTMLElement {
  return el('li', {}, button({ className: 'entry', onTap },
    image,
    el('span', { className: 'entry__text' },
      el('span', { className: 'entry__name' }, name),
      el('span', { className: 'entry__summary' }, ...summary)),
    icon('forward')));
}

/** A picture in the small, square. */
export const thumb = (image: string | MediaRef): HTMLImageElement => storedImage(image, 'thumb');
