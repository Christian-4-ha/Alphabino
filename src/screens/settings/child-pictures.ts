import type { Letter } from '../../content';
import { standardOf } from '../../storage/pictures';
import type { LetterPicture, LetterSettings } from '../../storage/pictures';
import { changeProfile } from '../../storage/profiles';
import type { Profile } from '../../storage/profiles';
import { openDialog } from '../dialog';
import { button, el } from '../dom';
import { icon } from '../icons';
import type { Page } from './page';
import { card, hint, note, thumb } from './parts';
import { keepStored } from './stored-state';

/** What a child sees of a letter. */
function pictureFor({ letter, pictures }: LetterSettings, child: Profile): { chosen: LetterPicture; general: LetterPicture; isOwnChoice: boolean } {
  const general = pictures.find((p) => p.isStandard)!;
  const wanted = child.standardOverrides[letter];
  const visible = pictures.filter((p) => !p.isHidden);
  const chosen = standardOf([general, ...visible], wanted);
  return { chosen, general, isOwnChoice: chosen.id === wanted };
}

const withChoice = (child: Profile, letter: Letter, id: string | undefined): Profile => {
  const { [letter]: _before, ...others } = child.standardOverrides;
  return { ...child, standardOverrides: id === undefined ? others : { ...others, [letter]: id } };
};

/** The pictures of a child where they may differ from the general ones. */
export function childPictures({ root }: Page, first: Profile, all: LetterSettings[], read: () => Promise<Profile>): HTMLElement {
  const tiles = all.map((settings) => button({ className: 'small-tile', onTap: () => choose(settings) }));
  const state = keepStored(first, read, show);

  function show(child: Profile): void {
    all.forEach((settings, i) => {
      const { chosen, isOwnChoice } = pictureFor(settings, child);
      tiles[i].setAttribute('aria-label', `${settings.letter}: ${chosen.word}${isOwnChoice ? ', eigene Wahl' : ''}`);
      tiles[i].classList.toggle('is-own-choice', isOwnChoice);
      tiles[i].replaceChildren(
        el('span', {}, settings.letter), thumb(chosen.image), ...(isOwnChoice ? [icon('child')] : []));
    });
  }

  function choose(settings: LetterSettings): void {
    const { letter, pictures } = settings;
    const { chosen, general, isOwnChoice } = pictureFor(settings, state.current);
    const problem = note();

    async function save(id: string | undefined): Promise<void> {
      const saved = await state.save(problem, () => changeProfile(first.id, (newest) => withChoice(newest, letter, id)));
      if (saved) dialog.close();
    }
    function option(image: LetterPicture, isChosen: boolean, id: string | undefined, prefix = ''): HTMLElement {
      const node = button(
        { className: 'picture-choice', label: `${prefix}${image.word}`, onTap: () => void save(id) },
        thumb(image.image), el('span', {}, id === undefined ? 'Wie bei allen' : image.word), icon('check'),
      );
      node.setAttribute('aria-pressed', String(isChosen));
      return node;
    }

    const visible = pictures.filter((p) => !p.isHidden);
    const dialog = openDialog(root, {
      title: `Bild für ${letter}`,
      className: 'dialog--wide',
      beside: [button({ className: 'button', onTap: () => dialog.close() }, 'Schließen')],
    },
    problem,
    el('div', { className: 'picture-choices' },
      option(general, !isOwnChoice, undefined, 'Wie bei allen: '),
      ...(visible.length > 1 ? visible.map((p) => option(p, isOwnChoice && p === chosen, p.id)) : [])),
    ...(visible.length > 1 ? [] : [hint(`Für ${letter} gibt es nur ein Bild. Unter „Buchstaben“ kannst du eigene hinzufügen.`)]));
  }

  show(first);
  return card('child-pictures-title', 'Bilder für dieses Kind', [],
    hint('Tippe auf einen Buchstaben, wenn hier ein anderes Bild erscheinen soll als bei allen.'),
    el('div', { className: 'small-tiles' }, ...tiles));
}
