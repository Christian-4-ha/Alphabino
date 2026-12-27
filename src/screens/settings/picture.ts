import { getContent } from '../../content';
import type { Letter } from '../../content';
import { deleteOwnPicture, setHidden, setStandard } from '../../storage/pictures';
import type { LetterPicture } from '../../storage/pictures';
import { askToConfirm } from '../dialog';
import { el } from '../dom';
import type { Screen } from '../frame';
import { icon } from '../icons';
import { answerInTime, troubleMessage } from '../trouble';
import { letterScreen, readLetter } from './letter';
import { ownPictureScreen } from './own-picture-form';
import { settingsPage } from './page';
import type { Page } from './page';
import { backButton, card, note, textButton, thumb } from './parts';
import { recordingControls } from './recording-controls';
import { keepStored } from './stored-state';

/** Undefined if the picture does not exist any more. */
const readPicture = async (letter: Letter, id: string): Promise<LetterPicture | undefined> =>
  (await readLetter(letter)).pictures.find((p) => p.id === id);

/** Everything to be set for one picture. */
export const pictureScreen = (letter: Letter, id: string): Screen => settingsPage('letters', (page) => {
  const { content, nav } = page;
  content.append(backButton(`Buchstabe ${letter}`, () => nav.go(letterScreen(letter))));
  answerInTime(readPicture(letter, id)).then((picture) => {
    if (picture) showPicture(page, picture);
    else nav.go(letterScreen(letter));
  }, () => content.append(troubleMessage()));
});

function showPicture(page: Page, first: LetterPicture): void {
  const { content, root, nav } = page;
  const { id, letter, word, image, isOwn } = first;

  async function read(): Promise<LetterPicture> {
    const picture = await readPicture(letter, id);
    if (!picture) throw new Error(`Unknown picture: ${id}`);
    return picture;
  }
  const state = keepStored(first, read, show);
  const after = (change: Promise<unknown>) => change.then(read);

  const problem = note();
  const status = el('p', { className: 'picture-status', tabIndex: -1 });
  const standard = textButton('star', 'Als Standardbild nehmen', () => void state.save(problem, () => after(setStandard(letter, id))));
  const hide = textButton('off', 'Ausblenden', () => void changeHidden(true));
  const reveal = textButton('eye', 'Wieder zeigen', () => void changeHidden(false));

  async function changeHidden(isHidden: boolean): Promise<void> {
    const saved = await state.save(problem, () => after(setHidden(id, isHidden, getContent('de'))));
    if (saved && saved.isHidden !== isHidden) {
      problem.textContent = `Mindestens ein Bild bleibt sichtbar, sonst hat ${letter} keins mehr.`;
    }
  }

  const recordingProblem = note();
  const controls = recordingControls(page, {
    key: `picture:${id}`,
    title: `„${word}“`,
    instruction: `Sprich das Wort „${word}“ deutlich und in Ruhe.`,
    texts: { record: 'Wort aufnehmen', remove: 'Aufnahme löschen' },
    // Exactly what the child gets to hear.
    listen: () => nav.speaker.picture({ id, letter, word, src: '' }),
    needsRecording: false,
    onChanged: () => void state.save(recordingProblem, read),
  });
  const voice = el('p', { className: 'card__hint' });

  function show(picture: LetterPicture): void {
    const { isStandard, isHidden, recording } = picture;
    const focused = document.activeElement;
    status.replaceChildren(...(isStandard ? [icon('star'), el('span', {}, 'Standardbild')]
      : isHidden ? [icon('off'), el('span', {}, 'Ausgeblendet')]
        : [icon('eye'), el('span', {}, 'Im Spiel zu sehen')]));
    standard.hidden = isStandard || isHidden;
    hide.hidden = isOwn || isHidden;
    reveal.hidden = isOwn || !isHidden;
    // The button that had the focus may be gone.
    if (focused instanceof HTMLButtonElement && focused.hidden && content.contains(focused)) status.focus();
    voice.textContent = recording === null ? 'Das Wort spricht die Stimme des Geräts.' : 'Zu hören ist deine Aufnahme.';
    controls.show(recording);
  }

  async function remove(): Promise<void> {
    const isDeleted = await askToConfirm(root, {
      title: `„${word}“ löschen?`,
      text: 'Das Foto und die Aufnahme dazu gehen verloren. Das lässt sich nicht rückgängig machen.',
      confirm: 'Löschen',
      act: () => deleteOwnPicture(id, getContent('de')),
    });
    if (isDeleted) nav.go(letterScreen(letter));
  }

  show(first);
  content.append(
    el('header', { className: 'page-head' }, el('h2', {}, word)),
    card('picture-title', 'Bild', [],
      el('div', { className: 'picture-card' },
        thumb(image),
        el('div', { className: 'picture-card__side' },
          status,
          el('p', { className: 'card__hint' }, 'Das Standardbild erscheint in der Aufgabe, die anderen nach der Lösung.'),
          el('div', { className: 'button-row' }, standard, hide, reveal,
            ...(isOwn ? [textButton('pencil', 'Wort oder Foto ändern', () => nav.go(ownPictureScreen(letter, state.current)))] : [])))),
      problem),
    card('word-title', 'Aussprache', [], voice, controls.element, recordingProblem),
    ...(isOwn ? [textButton('trash', 'Bild löschen', () => void remove(), 'button button--danger')] : []),
  );
}
