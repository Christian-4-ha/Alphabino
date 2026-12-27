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
    content.append(
      el('header', { className: 'page-head' }, el('h2', {}, 'Buchstaben')),
      el('p', { className: 'recorded-count' }, icon('speaker'), soundsText(all.filter((l) => l.sound !== null).length)),
      hint('Tippe auf einen Buchstaben, um seinen Laut anzuhören oder selbst aufzunehmen und seine Bilder zu ändern.'),
      el('ul', { className: 'letter-tiles', role: 'list', ariaLabel: 'Buchstaben' }, ...tiles.map((tile) => el('li', {}, tile))),
    );
    const last = tiles[all.findIndex((l) => l.letter === from)];
    last?.scrollIntoView({ block: 'center' });
    last?.focus({ preventScroll: true });
  }, () => content.append(troubleMessage()));
});

/** Recording is a choice, so nothing is missing without it. */
const soundsText = (recorded: number): string => (recorded === 0 ? 'Alle Laute sind schon dabei'
  : `Alle Laute sind dabei, ${recorded === 1 ? 'einer' : recorded} davon mit eigener Aufnahme`);

function letterTile({ letter, sound, pictures }: LetterSettings, onTap: () => void): HTMLButtonElement {
  const standard = pictures.find((p) => p.isStandard)!;
  const label = `${letter}: ${standard.word}, ${sound === null ? 'mitgelieferter Laut' : 'eigene Aufnahme'}`;
  return button({ className: `letter-tile ${sound === null ? '' : 'is-recorded'}`, label, onTap },
    el('span', { className: 'letter-tile__letter' }, letter),
    thumb(standard.image),
    el('span', { className: 'letter-tile__sound' }, ...(sound === null ? [icon('speaker')] : [icon('microphone'), icon('check')])));
}
