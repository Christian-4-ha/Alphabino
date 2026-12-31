import type { Letter } from '../../content';
import { beginsWith, tidy } from '../../content/words';
import { measurePictureShape } from '../../modes/letters/picture-shape';
import { withChild } from '../../storage/audience';
import type { Audience } from '../../storage/audience';
import { newOwnPictureId } from '../../storage/ids';
import type { MediaRef, NewMedia } from '../../storage/media';
import { saveOwnPicture } from '../../storage/pictures';
import type { LetterPicture } from '../../storage/pictures';
import type { Profile } from '../../storage/profiles';
import { el } from '../dom';
import type { Screen } from '../frame';
import { icon, iconButton } from '../icons';
import { createPhotoInput } from '../photo-input';
import { storedImage } from '../stored-image';
import { answerInTime, SAVE_PROBLEM } from '../trouble';
import { audiencePicker } from './audience-picker';
import { replacedText } from './audience-texts';
import { letterScreen } from './letter';
import { pictureScreen } from './picture';

const WORD_LENGTH = 40;

/** What the form for a new picture has to know. */
interface NewPicture {
  children: Profile[];
  /** Ids of the children with a standard of their own for the letter. */
  ownChoices: string[];
}

/** Photo and word of a new picture for `letter`, for whom it is and whether it is the standard. */
export const newPictureScreen = (letter: Letter, context: NewPicture): Screen => pictureForm(letter, undefined, context);
/** Photo and word of `picture`. */
export const editPictureScreen = (letter: Letter, picture: LetterPicture): Screen => pictureForm(letter, picture, { children: [], ownChoices: [] });

/** Uses the whole screen, because of the keyboard. */
const pictureForm = (letter: Letter, picture: LetterPicture | undefined, { children, ownChoices }: NewPicture): Screen => (root, nav) => {
  root.classList.add('own-picture');
  // Made once, so that saving again after a failure adds nothing twice.
  const id = picture?.id ?? newOwnPictureId();
  const before = picture ? pictureScreen(letter, id) : letterScreen(letter);
  let image: MediaRef | undefined = typeof picture?.image === 'object' ? picture.image : undefined;
  let photo: NewMedia | undefined;
  // With several children parents have to say it: a photo for one of them is easily shown to all.
  let audience: Audience | undefined = children.length === 0 ? 'all' : children.length === 1 ? [children[0].id] : undefined;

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

  const replaced = el('p', { className: 'own-form__replaced', role: 'status' });
  const picker = audiencePicker({
    children,
    labelId: 'own-audience',
    onToggle(who, isOn) {
      problem.textContent = '';
      audience = who === 'all' ? 'all' : withChild(audience ?? [], who, isOn);
      showAudience();
    },
  });
  function showAudience(): void {
    picker.show(audience);
    replaced.textContent = asStandard.checked && audience === 'all' ? replacedText(ownChoices, children) : '';
  }
  asStandard.onchange = showAudience;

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
      } else if (!picture && !audience) {
        problem.textContent = 'Für wen ist das Bild? Tippe auf ein Kind oder auf „Alle Kinder“.';
        picker.focus();
      } else {
        await answerInTime(saveOwnPicture({ id, letter, word: text, image }, picture ? { photo } : { photo, audience, asStandard: asStandard.checked }));
        nav.go(before);
      }
    } catch {
      problem.textContent = SAVE_PROBLEM;
    } finally {
      save.disabled = false;
    }
  }

  warn();
  showAudience();
  root.append(
    el('header', { className: 'bar bar--titled' },
      iconButton('back', 'Zurück', () => nav.go(before)),
      el('h1', {}, picture ? 'Wort oder Foto ändern' : `Eigenes Bild für ${letter}`)),
    el('div', { className: 'stage' }, el('form',
      { className: 'own-form', noValidate: true, onsubmit: (event) => { event.preventDefault(); void submit(); } },
      el('div', { className: 'own-form__photo' }, preview, photoInput.element),
      el('div', { className: 'own-form__fields' },
        el('div', { className: 'own-form__scroll' },
          el('label', { htmlFor: word.id, className: 'field-label' }, 'Wort'), word, warning,
          ...(children.length > 0 ? [el('p', { id: 'own-audience', className: 'field-label' }, 'Für wen?'), picker.element] : []),
          ...(picture ? [] : [standardChoice, replaced])),
        problem, save))),
  );
  return () => photoInput.release();
};
