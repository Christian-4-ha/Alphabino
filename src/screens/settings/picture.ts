import { getContent } from '../../content';
import type { Letter } from '../../content';
import { withChild } from '../../storage/audience';
import { changeAudience, deleteOwnPicture, setHidden, setStandard } from '../../storage/pictures';
import type { LetterPicture } from '../../storage/pictures';
import { listProfiles } from '../../storage/profiles';
import type { Profile } from '../../storage/profiles';
import { askToConfirm } from '../dialog';
import { el } from '../dom';
import type { Screen } from '../frame';
import { icon } from '../icons';
import { answerInTime, troubleMessage } from '../trouble';
import { audiencePicker } from './audience-picker';
import { audienceIds, isStandardForAll, replacedText, standardText } from './audience-texts';
import { letterScreen, readLetter } from './letter';
import { editPictureScreen } from './own-picture-form';
import { settingsPage } from './page';
import type { Page } from './page';
import { backButton, card, hint, note, textButton, thumb } from './parts';
import { recordingControls } from './recording-controls';
import { keepStored } from './stored-state';

interface Stored {
  picture: LetterPicture;
  /** Ids of the children with a standard of their own for the letter. */
  ownChoices: string[];
}

/** Undefined if the picture does not exist any more. */
async function readPicture(letter: Letter, id: string): Promise<Stored | undefined> {
  const { pictures, ownChoices } = await readLetter(letter);
  const picture = pictures.find((p) => p.id === id);
  return picture && { picture, ownChoices };
}

/** Everything to be set for one picture. */
export const pictureScreen = (letter: Letter, id: string): Screen => settingsPage('letters', (page) => {
  const { content, nav } = page;
  content.append(backButton(`Buchstabe ${letter}`, () => nav.go(letterScreen(letter))));
  answerInTime(Promise.all([readPicture(letter, id), listProfiles()])).then(([stored, children]) => {
    if (stored) showPicture(page, stored, children);
    else nav.go(letterScreen(letter));
  }, () => content.append(troubleMessage()));
});

function showPicture(page: Page, first: Stored, children: Profile[]): void {
  const { content, root, nav } = page;
  const { id, letter, word, image, isOwn } = first.picture;

  async function read(): Promise<Stored> {
    const stored = await readPicture(letter, id);
    if (!stored) throw new Error(`Unknown picture: ${id}`);
    return stored;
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
    if (saved && saved.picture.isHidden !== isHidden) {
      problem.textContent = children.length > 1
        ? `Mindestens ein Bild für ${letter} bleibt für jedes Kind sichtbar.`
        : `Mindestens ein Bild bleibt sichtbar, sonst hat ${letter} keins mehr.`;
    }
  }

  const replaced = el('p', { className: 'card__hint' });

  const audienceProblem = note();
  const picker = audiencePicker({
    children,
    labelId: 'audience-title',
    onToggle(who, isOn) {
      const change = who === 'all' ? changeAudience(id, () => 'all', getContent('de'))
        : changeAudience(id, (audience) => withChild(audience, who, isOn), getContent('de'));
      void state.save(audienceProblem, () => after(change)).then((saved) => {
        if (!saved || isOn) return;
        if (who === 'all') audienceProblem.textContent = 'Tippe auf ein Kind, wenn das Bild nur für dieses sein soll.';
        else if (saved.picture.audience.includes(who)) audienceProblem.textContent = 'Für mindestens ein Kind bleibt das Bild. Sonst kannst du es löschen.';
      });
    },
  });

  const recordingProblem = note();
  const controls = recordingControls(page, {
    key: `picture:${id}`,
    title: `„${word}“`,
    instruction: `Sprich das Wort „${word}“ deutlich und in Ruhe.`,
    texts: { record: 'Wort aufnehmen', remove: 'Aufnahme löschen' },
    // Exactly what the child gets to hear.
    listen: () => nav.speaker.picture({ id, letter, word, src: '' }),
    onChanged: () => void state.save(recordingProblem, read),
  });
  const voice = el('p', { className: 'card__hint' });

  function show({ picture, ownChoices }: Stored): void {
    const { audience, standardFor, isHidden, recording } = picture;
    const role = standardText(picture, children, true);
    const isForNobody = children.length > 0 && audienceIds(audience, children).length === 0;
    const focused = document.activeElement;
    status.replaceChildren(...(role ? [icon('star'), el('span', {}, role)]
      : isHidden ? [icon('off'), el('span', {}, 'Ausgeblendet')]
        : isForNobody ? [icon('off'), el('span', {}, 'Für kein Kind')]
          : [icon('eye'), el('span', {}, 'Im Spiel zu sehen')]));
    standard.hidden = isStandardForAll(picture, children) || isHidden || isForNobody;
    replaced.textContent = standard.hidden || audience !== 'all' ? ''
      : replacedText(ownChoices.filter((childId) => !standardFor.includes(childId)), children);
    replaced.hidden = replaced.textContent === '';
    picker.show(audience);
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
            ...(isOwn ? [textButton('pencil', 'Wort oder Foto ändern', () => nav.go(editPictureScreen(letter, state.current.picture)))] : [])),
          replaced)),
      problem),
    ...(isOwn && children.length > 0 ? [card('audience-title', 'Für wen?', [],
      picker.element,
      hint('„Alle Kinder“ gilt auch für Kinder, die später dazukommen.'),
      audienceProblem)] : []),
    card('word-title', 'Aussprache', [], voice, controls.element, recordingProblem),
    ...(isOwn ? [textButton('trash', 'Bild löschen', () => void remove(), 'button button--danger')] : []),
  );
}
