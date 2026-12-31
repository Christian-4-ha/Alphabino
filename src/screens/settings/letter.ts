import { getContent } from '../../content';
import type { Letter } from '../../content';
import { loadLetterSettings } from '../../storage/pictures';
import type { LetterPicture, LetterSettings } from '../../storage/pictures';
import { listProfiles } from '../../storage/profiles';
import type { Profile } from '../../storage/profiles';
import { el } from '../dom';
import type { Screen } from '../frame';
import { icon } from '../icons';
import { answerInTime, troubleMessage } from '../trouble';
import { audienceText, standardText } from './audience-texts';
import { lettersScreen } from './letters';
import { newPictureScreen } from './own-picture-form';
import { settingsPage } from './page';
import type { Page } from './page';
import { backButton, card, entry, hint, note, textButton, thumb } from './parts';
import { pictureScreen } from './picture';
import { recordingControls } from './recording-controls';
import { keepStored } from './stored-state';

export async function readLetter(letter: Letter): Promise<LetterSettings> {
  return (await loadLetterSettings(getContent('de'))).find((l) => l.letter === letter)!;
}

/** The sound of a letter and all its pictures. */
export const letterScreen = (letter: Letter): Screen => settingsPage('letters', (page) => {
  page.content.append(backButton('Alle Buchstaben', () => page.nav.go(lettersScreen(letter))));
  answerInTime(Promise.all([readLetter(letter), listProfiles()])).then(
    ([stored, children]) => showLetter(page, stored, children),
    () => page.content.append(troubleMessage()),
  );
});

/** What to say when recording. */
function instruction(letter: Letter): string {
  const { sound, name, example } = getContent('de').sounds[letter];
  const like = example ? ` wie in ${example}` : '';
  if (name === letter) return `Sprich „${sound}“${like}. Bei ${letter} klingen Laut und Name gleich.`;
  // Everything but the sounds one can hold.
  const isShort = sound.length < 3;
  return `Sprich den Laut, nicht den Namen: „${sound}“${like}, nicht „${name}“.${isShort ? ' Ganz kurz, ohne „e“ dahinter.' : ''}`;
}

function showLetter(page: Page, first: LetterSettings, children: Profile[]): void {
  const { letter } = first;
  const { content, nav } = page;
  const problem = note();
  const controls = recordingControls(page, {
    key: `letter:${letter}`,
    title: `Laut von ${letter}`,
    instruction: instruction(letter),
    texts: { record: 'Selbst aufnehmen', remove: 'Löschen' },
    listen: async (mediaId) => {
      problem.textContent = '';
      if (mediaId === null) {
        if (!await nav.speaker.bundledSound(letter)) problem.textContent = 'Dieser Laut lässt sich gerade nicht abspielen.';
      } else if (!await nav.speaker.recording(mediaId)) {
        problem.textContent = 'Diese Aufnahme lässt sich nicht abspielen. Bitte nimm sie neu auf.';
      }
    },
    onChanged: () => void state.save(problem, () => readLetter(letter)),
  });
  const source = el('p', {});
  function show({ sound }: LetterSettings): void {
    source.textContent = sound === null
      ? 'Zu hören ist der mitgelieferte Laut. Wenn du magst, nimm ihn mit deiner Stimme auf.'
      : 'Zu hören ist deine Aufnahme. Wenn du sie löschst, kommt wieder der mitgelieferte Laut.';
    controls.show(sound);
  }
  const state = keepStored(first, () => readLetter(letter), show);
  show(first);

  content.append(
    el('header', { className: 'page-head' }, el('h2', {}, `Buchstabe ${letter}`)),
    card('sound-title', 'Laut', [], source, controls.element, problem, hint(`Zum Aufnehmen: ${instruction(letter)}`)),
    card('pictures-title', 'Bilder',
      [],
      el('ul', { className: 'entries', role: 'list' }, ...first.pictures.map((picture) => entry(
        thumb(picture.image), picture.word, summaryOf(picture, children), () => nav.go(pictureScreen(letter, picture.id)),
      ))),
      textButton('plus', 'Eigenes Bild hinzufügen', () => nav.go(newPictureScreen(letter, { children, ownChoices: first.ownChoices })))),
  );
}

function summaryOf(picture: LetterPicture, children: Profile[]): (Node | string)[] {
  const { isHidden, isOwn, audience, recording } = picture;
  const standard = standardText(picture, children);
  const parts = [
    standard, isHidden && 'Ausgeblendet', isOwn && audienceText(audience, children),
    recording !== null && 'Eigene Aufnahme',
  ];
  const text = parts.filter(Boolean).join('\u00a0· ') || 'Im Spiel zu sehen';
  return standard ? [icon('star'), text] : isHidden ? [icon('off'), text] : [text];
}
