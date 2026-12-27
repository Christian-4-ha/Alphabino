import type { Letter } from '../../content';
import { measurePictureShape } from '../../modes/letters/picture-shape';
import { newOwnPictureId } from '../../storage/ids';
import type { MediaRef, NewMedia } from '../../storage/media';
import { saveOwnPicture } from '../../storage/pictures';
import type { LetterPicture } from '../../storage/pictures';
import { el } from '../dom';
import type { Screen } from '../frame';
import { icon, iconButton } from '../icons';
import { createPhotoInput } from '../photo-input';
import { storedImage } from '../stored-image';
import { answerInTime, SAVE_PROBLEM } from '../trouble';
import { letterScreen } from './letter';
import { pictureScreen } from './picture';
import { beginsWith, tidy } from '../../content/words';

const WORD_LENGTH = 40;

/** Photo and word of `picture`, or of a new one for `letter`; uses the whole screen, because of the keyboard. */
export const ownPictureScreen = (letter: Letter, picture?: LetterPicture): Screen => (root, nav) => {
  // Made once, so that saving again after a failure adds nothing twice.
  const id = picture?.id ?? newOwnPictureId();
  const before = picture ? pictureScreen(letter, id) : letterScreen(letter);
  let image: MediaRef | undefined = typeof picture?.image === 'object' ? picture.image : undefined;
  let photo: NewMedia | undefined;

  const problem = el('p', { className: 'problem', role: 'alert' });
  const preview = el('div', { className: 'own-form__preview block' });
  preview.style.aspectRatio = String(measurePictureShape(root));
  function showPreview(shown: HTMLImageElement): void {
    shown.alt = 'Vorschau';
    // The same styles as in the game.
    shown.className = 'photo';
    preview.replaceChildren(shown);
  }
  if (image) showPreview(storedImage(image, 'photo'));
  else preview.append(icon('camera'));

  const photoInput = createPhotoInput({
    hasPhoto: image !== undefined,
    note: problem,
    onPhoto({ media, url }) {
      photo = media;
      image = { mediaId: media.id };
      showPreview(el('img', { src: url, draggable: false }));
    },
  });

  const word = el('input', {
    id: 'own-word', className: 'text-field', type: 'text', value: picture?.word ?? '', maxLength: WORD_LENGTH,
    autocomplete: 'off', autocapitalize: 'words', spellcheck: false, enterKeyHint: 'done', placeholder: `Etwas mit ${letter}`,
  });
  const warning = el('p', { className: 'own-form__warning', role: 'status' });
  const save = el('button', { type: 'submit', className: 'action' }, icon('check'), 'Speichern');

  function warn(): void {
    const text = tidy(word.value);
    const lines: string[] = [];
    if (text !== '' && !beginsWith(text, letter)) lines.push(`„${text}“ beginnt nicht mit ${letter}. Speichern geht trotzdem.`);
    if (picture && picture.recording !== null && text !== picture.word) lines.push('Nimm das neue Wort danach auch neu auf.');
    warning.textContent = lines.join(' ');
  }
  word.oninput = () => {
    problem.textContent = '';
    warn();
  };
  word.onkeydown = (event) => {
    // The key says "done": it closes the keyboard.
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    save.focus();
  };

  const asStandard = el('input', { type: 'checkbox', checked: true, ariaLabel: 'Als Standardbild nehmen' });
  const standardChoice = el('label', { className: 'check' },
    asStandard, el('span', { className: 'check__box' }, icon('check')), el('span', {}, 'Als Standardbild nehmen'));

  async function submit(): Promise<void> {
    problem.textContent = '';
    save.disabled = true;
    try {
      await photoInput.idle();
      // The photo could not be read: parents decide what to do instead.
      if (problem.textContent !== '') return;
      const text = tidy(word.value);
      if (!image) {
        problem.textContent = 'Bitte wähle zuerst ein Foto aus.';
      } else if (text === '') {
        problem.textContent = 'Bitte ein Wort eingeben.';
        word.focus();
      } else {
        await answerInTime(saveOwnPicture({ id, letter, word: text, image }, { photo, asStandard: !picture && asStandard.checked }));
        nav.go(before);
      }
    } catch {
      problem.textContent = SAVE_PROBLEM;
    } finally {
      save.disabled = false;
    }
  }

  warn();
  root.append(
    el('header', { className: 'bar bar--titled' },
      iconButton('back', 'Zurück', () => nav.go(before)),
      el('h1', {}, picture ? 'Wort oder Foto ändern' : `Eigenes Bild für ${letter}`)),
    el('div', { className: 'stage' }, el('form',
      { className: 'own-form', noValidate: true, onsubmit: (event) => { event.preventDefault(); void submit(); } },
      el('div', { className: 'own-form__photo' }, preview, photoInput.element),
      el('div', { className: 'own-form__fields' },
        el('label', { htmlFor: word.id, className: 'field-label' }, 'Wort'), word,
        el('div', { className: 'own-form__notes' }, warning, problem),
        ...(picture ? [] : [standardChoice]), save))),
  );
  return () => photoInput.release();
};
