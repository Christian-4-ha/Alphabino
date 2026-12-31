import { button, el } from '../screens/dom';
import { icon } from '../screens/icons';
import type { IconName } from '../screens/icons';

const SPARKS = 14;
/** As long as the animation in the style sheet. */
const WIGGLE_MS = 400;

/** Little blocks and dots that fly over the picture; see `.spark`. */
export function sparks(): HTMLElement {
  return el('div', { className: 'sparks', ariaHidden: 'true' }, ...Array.from({ length: SPARKS }, (_, i) => {
    const spark = el('span', { className: 'spark' });
    spark.style.setProperty('--angle', `${(i * 360) / SPARKS}deg`);
    return spark;
  }));
}

/** A button of the row below a game. */
export function tool(className: string, name: IconName, label: string, onTap: () => void): HTMLButtonElement {
  return button({ className: `tool ${className}`, label, onTap }, icon(name));
}

/** Shakes its head, so to speak. */
export const wiggleNode = (node: HTMLElement | undefined): void => {
  node?.classList.add('is-wiggling');
  setTimeout(() => node?.classList.remove('is-wiggling'), WIGGLE_MS);
};
