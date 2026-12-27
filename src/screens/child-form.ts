import { getContent } from '../content';
import { newId } from '../storage/ids';
import type { NewMedia } from '../storage/media';
import type { Profile } from '../storage/profiles';
import { animals, avatarImage } from './avatar';
import { el } from './dom';
import { icon } from './icons';
import { createPhotoInput } from './photo-input';
import { SAVE_PROBLEM } from './trouble';

const NAME_LENGTH = 24;

function newChild(): Profile {
  return {
    id: newId(),
    name: '',
    avatar: animals[0].file,
    caseMode: 'mixed',
    active: [...getContent('de').letters],
    standardOverrides: {},
  };
}

/**
 * Name and picture of a child. Without `child` it makes a new one. `onSave`
 * gets the complete profile and, if its avatar is a new one, the `photo` to be
 * stored with it; if it rejects, the form says so and stays usable. `instead`
 * stands next to the button that saves. Call `leave` when the form is not
 * shown any more.
 */
export function createChildForm(
  { child = newChild(), instead = [], onSave }:
  { child?: Profile; instead?: Node[]; onSave(child: Profile, photo?: NewMedia): Promise<void> },
): { element: HTMLFormElement; leave(): void } {
  let avatar = child.avatar;
  let photo: NewMedia | undefined;

  const name = el('input', {
    id: 'child-name', className: 'text-field', type: 'text', value: child.name, maxLength: NAME_LENGTH,
    autocomplete: 'off', autocapitalize: 'words', spellcheck: false, enterKeyHint: 'done',
  });
  const problem = el('p', { id: 'child-problem', className: 'problem', role: 'alert' });
  name.setAttribute('aria-describedby', problem.id);
  const save = el('button', { type: 'submit', className: 'action' }, icon('check'), 'Speichern');
  const preview = el('div', { className: 'child-form__preview block' }, avatarImage(avatar));

  const radios: HTMLInputElement[] = [];
  const choices = animals.map(({ file, name: animal }) => {
    const radio = el('input', { type: 'radio', name: 'avatar', value: file, checked: file === avatar, ariaLabel: animal });
    radio.onchange = () => {
      avatar = file;
      photo = undefined;
      photoInput.release();
      problem.textContent = '';
      preview.replaceChildren(avatarImage(avatar));
    };
    radios.push(radio);
    return el('label', { className: 'choice' }, radio, avatarImage(file), el('span', { className: 'choice__mark' }, icon('check')));
  });

  const photoInput = createPhotoInput({
    hasPhoto: typeof avatar !== 'string',
    note: problem,
    onPhoto({ media, url }) {
      photo = media;
      avatar = { mediaId: media.id };
      preview.replaceChildren(el('img', { className: 'avatar avatar--photo', alt: '', src: url, draggable: false }));
      radios.forEach((radio) => { radio.checked = false; });
    },
  });

  name.oninput = () => { problem.textContent = ''; };
  name.onkeydown = (event) => {
    // The key says "done": it closes the keyboard, so that the pictures come into view.
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    save.focus();
  };

  async function submit(): Promise<void> {
    const trimmed = name.value.trim();
    if (trimmed === '') {
      problem.textContent = 'Bitte einen Namen eingeben.';
      name.focus();
      return;
    }
    problem.textContent = '';
    save.disabled = true;
    try {
      await photoInput.idle();
      // The photo could not be read: parents decide what to do instead.
      if (problem.textContent !== '') return;
      await onSave({ ...child, name: trimmed, avatar }, photo);
    } catch {
      problem.textContent = SAVE_PROBLEM;
    } finally {
      save.disabled = false;
    }
  }

  const element = el(
    'form',
    { className: 'child-form', noValidate: true, onsubmit: (event) => { event.preventDefault(); void submit(); } },
    el('div', { className: 'child-form__name' },
      el('div', { className: 'child-form__picture' }, preview, photoInput.element),
      el('label', { htmlFor: name.id, className: 'field-label' }, 'Name des Kindes'), name, problem,
      el('div', { className: 'child-form__actions' }, save, ...instead)),
    el('fieldset', { className: 'choices' },
      el('legend', { className: 'field-label' }, 'Bild des Kindes'), ...choices),
  );
  return { element, leave: () => photoInput.release() };
}
