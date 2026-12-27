import { newMedia } from '../storage/media';
import type { NewMedia } from '../storage/media';
import { resizeImage } from '../storage/resize';
import { el } from './dom';
import { icon } from './icons';

export interface Photo {
  /** To be stored together with what it is for. */
  media: NewMedia;
  /** To show it until then. */
  url: string;
}

export interface PhotoInput {
  /** Looks like a button; the device offers camera and library. */
  element: HTMLElement;
  /** Resolves when no photo is being prepared. */
  idle(): Promise<void>;
  /** Forgets the photo, also one that is being prepared. Call it when it is not wanted or the screen is left. */
  release(): void;
}

const UNREADABLE = 'Dieses Foto lässt sich nicht öffnen. Bitte nimm ein anderes.';

/** Lets parents choose a photo and makes it small. What goes wrong is said in `note`. */
export function createPhotoInput(
  { hasPhoto, note, onPhoto }: { hasPhoto: boolean; note: HTMLElement; onPhoto(photo: Photo): void },
): PhotoInput {
  let url: string | undefined;
  let latest: Promise<void> = Promise.resolve();
  let turn = 0;

  const text = el('span');
  const input = el('input', { type: 'file', accept: 'image/*' });
  function rename(label: string, isBusy = false): void {
    text.textContent = isBusy ? 'Foto wird vorbereitet …' : label;
    input.setAttribute('aria-label', label);
  }
  rename(hasPhoto ? 'Anderes Foto' : 'Foto auswählen');

  async function prepare(file: File): Promise<void> {
    const mine = ++turn;
    const label = input.getAttribute('aria-label')!;
    note.textContent = '';
    rename(label, true);
    try {
      const small = await resizeImage(file);
      // Another one was chosen in the meantime, or the screen was left.
      if (turn !== mine) return;
      release();
      url = URL.createObjectURL(new Blob([small.bytes], { type: small.mime }));
      rename('Anderes Foto');
      onPhoto({ media: newMedia(small), url });
    } catch {
      if (turn !== mine) return;
      note.textContent = UNREADABLE;
      rename(label);
    }
  }

  function release(): void {
    if (url) URL.revokeObjectURL(url);
    url = undefined;
  }

  input.onchange = () => {
    const file = input.files?.[0];
    if (!file) return;
    latest = prepare(file);
    // Choosing the same file again is a change, too.
    input.value = '';
  };

  return {
    element: el('label', { className: 'button file-button' }, icon('camera'), text, input),
    idle: () => latest,
    release() {
      turn++;
      release();
      rename('Foto auswählen');
    },
  };
}
