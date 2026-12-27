import { getContent } from '../../content';
import type { Letter } from '../../content';
import { loadLetterSettings } from '../../storage/pictures';
import type { LetterSettings } from '../../storage/pictures';
import { button, el } from '../dom';
import type { Screen } from '../frame';
import { icon } from '../icons';
import { answerInTime, troubleMessage } from '../trouble';
import { letterScreen } from './letter';
import { settingsPage } from './page';
import { hint, thumb } from './parts';

/** All letters; with `from`, the one parents come back from is in view. */
export const lettersScreen = (from?: Letter): Screen => settingsPage('letters', ({ content, nav }) => {
  answerInTime(loadLetterSettings(getContent('de'))).then((all) => {
    const tiles = all.map((letter) => letterTile(letter, () => nav.go(letterScreen(letter.letter))));
    const recorded = all.filter((l) => l.sound !== null).length;
    content.append(
      el('header', { className: 'page-head' }, el('h2', {}, 'Buchstaben')),
      el('p', { className: 'recorded-count' }, icon('microphone'), `${recorded} von ${all.length} Lauten aufgenommen`),
      hint('Tippe auf einen Buchstaben, um seinen Laut aufzunehmen und seine Bilder zu ändern.'),
      el('ul', { className: 'letter-tiles', role: 'list', ariaLabel: 'Buchstaben' }, ...tiles.map((tile) => el('li', {}, tile))),
    );
    const last = tiles[all.findIndex((l) => l.letter === from)];
    last?.scrollIntoView({ block: 'center' });
    last?.focus({ preventScroll: true });
  }, () => content.append(troubleMessage()));
});

function letterTile({ letter, sound, pictures }: LetterSettings, onTap: () => void): HTMLButtonElement {
  const standard = pictures.find((p) => p.isStandard)!;
  const label = `${letter}: ${standard.word}, ${sound === null ? 'Laut fehlt noch' : 'Laut aufgenommen'}`;
  return button({ className: `letter-tile ${sound === null ? '' : 'is-recorded'}`, label, onTap },
    el('span', { className: 'letter-tile__letter' }, letter),
    thumb(standard.image),
    el('span', { className: 'letter-tile__sound' }, icon('microphone'), icon(sound === null ? 'waiting' : 'check')));
}
