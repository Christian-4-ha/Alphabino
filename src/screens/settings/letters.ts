import { getContent } from '../../content';
import type { Letter } from '../../content';
import { loadLetterSettings } from '../../storage/pictures';
import type { LetterSettings } from '../../storage/pictures';
import { listProfiles } from '../../storage/profiles';
import { button, el } from '../dom';
import type { Screen } from '../frame';
import { icon } from '../icons';
import { answerInTime, troubleMessage } from '../trouble';
import { listText } from './audience-texts';
import { letterScreen } from './letter';
import { oldPicturesCard } from './old-pictures';
import { settingsPage } from './page';
import { hint, thumb } from './parts';

/** All letters; with `from`, the one parents come back from is in view. `news` is something that was just done. */
export const lettersScreen = (from?: Letter, news?: string): Screen => settingsPage('letters', ({ content, nav, leaving }) => {
  answerInTime(Promise.all([loadLetterSettings(getContent('de')), listProfiles()])).then(([all, children]) => {
    const undecided = all.flatMap((l) => l.pictures).filter((p) => p.isUndecided);
    const done = el('p', { className: 'news', tabIndex: -1 }, icon('check'), news ?? '');
    const tiles = all.map((letter) => letterTile(letter, () => nav.go(letterScreen(letter.letter))));
    content.append(
      el('header', { className: 'page-head' }, el('h2', {}, 'Buchstaben')),
      ...(news ? [done] : []),
      ...(children.length > 1 && undecided.length > 0 ? [oldPicturesCard(undecided, children, (text) => {
        if (!leaving.aborted) nav.go(lettersScreen(undefined, text));
      })] : []),
      el('p', { className: 'recorded-count' }, icon('speaker'), soundsText(all.filter((l) => l.sound !== null).length)),
      hint('Tippe auf einen Buchstaben, um seinen Laut anzuhören oder selbst aufzunehmen und seine Bilder zu ändern.'),
      el('ul', { className: 'letter-tiles', role: 'list', ariaLabel: 'Buchstaben' }, ...tiles.map((tile) => el('li', {}, tile))),
    );
    if (news) done.focus();
    const last = tiles[all.findIndex((l) => l.letter === from)];
    last?.scrollIntoView({ block: 'center' });
    last?.focus({ preventScroll: true });
  }, () => content.append(troubleMessage()));
});

/** Recording is a choice, so nothing is missing without it. */
const soundsText = (recorded: number): string => (recorded === 0 ? 'Alle Laute sind schon dabei'
  : `Alle Laute sind dabei, ${recorded === 1 ? 'einer' : recorded} davon mit eigener Aufnahme`);

function letterTile({ letter, sound, pictures }: LetterSettings, onTap: () => void): HTMLButtonElement {
  // Children can have different ones.
  const chosen = pictures.filter((p) => p.standardFor.length > 0);
  const standards = chosen.length > 0 ? chosen : pictures.filter((p) => p.isStandard);
  const label = `${letter}: ${listText(standards.map((p) => p.word))}, ${sound === null ? 'mitgelieferter Laut' : 'eigene Aufnahme'}`;
  return button({ className: `letter-tile ${sound === null ? '' : 'is-recorded'}`, label, onTap },
    el('span', { className: 'letter-tile__letter' }, letter),
    el('span', { className: 'letter-tile__pictures' }, ...standards.slice(0, 2).map((p) => thumb(p.image))),
    el('span', { className: 'letter-tile__sound' }, ...(sound === null ? [icon('speaker')] : [icon('microphone'), icon('check')])));
}
