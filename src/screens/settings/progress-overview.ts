import type { Letter } from '../../content';
import type { Progress, Stage } from '../../learning/progress';
import { el } from '../dom';
import { icon } from '../icons';
import type { IconName } from '../icons';
import { groupLetters } from './letter-lists';
import type { LetterGroups, LetterStage } from './letter-lists';

const STAGES = 5;

const groups: { key: keyof LetterGroups; name: string; icon: IconName; empty: string }[] = [
  { key: 'secure', name: 'Sicher', icon: 'check', empty: 'Noch keiner' },
  { key: 'practising', name: 'Wird geübt', icon: 'practise', empty: 'Gerade keiner' },
  { key: 'waiting', name: 'Noch nicht eingeführt', icon: 'waiting', empty: 'Keiner mehr' },
];

function dots(stage: Stage): HTMLElement {
  return el('span', { className: 'dots', ariaHidden: 'true' },
    ...Array.from({ length: STAGES }, (_, i) => el('span', { className: i < stage ? 'is-reached' : '' })));
}

function tile(key: keyof LetterGroups, { letter, stage }: LetterStage): HTMLElement {
  const item = el('li', { className: `stage-tile stage-tile--${key}` }, letter);
  if (key !== 'waiting') item.append(el('span', { className: 'visually-hidden' }, `, Stufe ${stage} von ${STAGES}`), dots(stage));
  return item;
}

/** Where a child stands with each of `letters`, as three groups. */
export function progressOverview(letters: Letter[], progress: Progress | undefined): HTMLElement[] {
  const grouped = groupLetters(letters, progress);
  const rows = groups.map(({ key, name, icon: iconName, empty }) => {
    const members = grouped[key];
    const list = el('ul', { className: 'stage-tiles', role: 'list', ariaLabel: name }, ...members.map((m) => tile(key, m)));
    return el('div', { className: 'stage-group' },
      el('p', { className: 'stage-group__name' }, icon(iconName), el('span', {}, name, ' ', el('b', {}, String(members.length)))),
      members.length > 0 ? list : el('p', { className: 'card__hint' }, empty));
  });
  const hint = progress
    ? 'Auf Anhieb richtig bringt einen Punkt, sonst geht einer verloren. Ab vier Punkten gilt ein Buchstabe als sicher.'
    : 'Noch nicht gespielt. Hier siehst du später, welche Buchstaben schon sitzen.';
  return [el('p', { className: 'card__hint' }, hint), ...rows];
}
