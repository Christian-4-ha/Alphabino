import { getContent } from '../../content';
import type { Letter } from '../../content';
import { loadLetterSettings } from '../../storage/pictures';
import type { LetterPicture, LetterSettings } from '../../storage/pictures';
import { el } from '../dom';
import type { Screen } from '../frame';
import { icon } from '../icons';
import { answerInTime, troubleMessage } from '../trouble';
import { lettersScreen } from './letters';
import { ownPictureScreen } from './own-picture-form';
import { settingsPage } from './page';
import type { Page } from './page';
import { backButton, card, entry, note, textButton, thumb } from './parts';
import { pictureScreen } from './picture';
import { recordingControls } from './recording-controls';
import { keepStored } from './stored-state';

export async function readLetter(letter: Letter): Promise<LetterSettings> {
  return (await loadLetterSettings(getContent('de'))).find((l) => l.letter === letter)!;
}

/** The sound of a letter and all its pictures. */
export const letterScreen = (letter: Letter): Screen => settingsPage('letters', (page) => {
  page.content.append(backButton('Alle Buchstaben', () => page.nav.go(lettersScreen(letter))));
  answerInTime(readLetter(letter)).then(
    (stored) => showLetter(page, stored),
    () => page.content.append(troubleMessage()),
  );
});

/** What to say, for the letter of the page. */
function instruction(letter: Letter): string {
  const { sound, name, example } = getContent('de').sounds[letter];
  const like = example ? ` wie in ${example}` : '';
  if (name === letter) return `Sprich „${sound}“${like}. Bei ${letter} klingen Laut und Name gleich.`;
  // Everything but the sounds one can hold.
  const isShort = sound.length < 3;
  return `Sprich den Laut, nicht den Namen: „${sound}“${like}, nicht „${name}“.${isShort ? ' Ganz kurz, ohne „e“ dahinter.' : ''}`;
}

function showLetter(page: Page, first: LetterSettings): void {
  const { letter } = first;
  const { content, nav } = page;
  const problem = note();
  const controls = recordingControls(page, {
    key: `letter:${letter}`,
    title: `Laut von ${letter}`,
    instruction: instruction(letter),
    texts: { record: 'Aufnehmen', remove: 'Löschen' },
    listen: async (mediaId) => {
      problem.textContent = '';
      if (mediaId === null || await nav.speaker.recording(mediaId)) return;
      problem.textContent = 'Diese Aufnahme lässt sich nicht abspielen. Bitte nimm sie neu auf.';
    },
    needsRecording: true,
    onChanged: () => void state.save(problem, () => readLetter(letter)),
  });
  const state = keepStored(first, () => readLetter(letter), ({ sound }) => controls.show(sound));
  controls.show(first.sound);

  content.append(
    el('header', { className: 'page-head' }, el('h2', {}, `Buchstabe ${letter}`)),
    card('sound-title', 'Laut', [], el('p', {}, instruction(letter)), controls.element, problem),
    card('pictures-title', 'Bilder',
      [],
      el('ul', { className: 'entries', role: 'list' }, ...first.pictures.map((picture) => entry(
        thumb(picture.image), picture.word, summaryOf(picture), () => nav.go(pictureScreen(letter, picture.id)),
      ))),
      textButton('plus', 'Eigenes Bild hinzufügen', () => nav.go(ownPictureScreen(letter)))),
  );
}

function summaryOf({ isStandard, isHidden, isOwn, recording }: LetterPicture): (Node | string)[] {
  const parts = [
    isStandard && 'Standardbild', isHidden && 'Ausgeblendet', isOwn && 'Eigenes Foto', recording !== null && 'Eigene Aufnahme',
  ];
  const text = parts.filter((part) => part !== false).join(' · ') || 'Im Spiel zu sehen';
  return isStandard ? [icon('star'), text] : isHidden ? [icon('off'), text] : [text];
}
