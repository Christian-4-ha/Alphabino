import type { Content, Picture } from '../../content';
import { el } from '../../screens/dom';
import { isOwnPictureId } from '../../storage/ids';
import type { Library } from '../../storage/library';
import { patiently } from './patience';

/** Playing without a picture is better than not playing. */
const LOAD_LIMIT_MS = 2_000;

/** The images of the mode, loaded ahead so that boxes do not appear empty. */
export interface Images {
  /** Always the same element for a picture: moving it instead of making a new one avoids flicker. */
  of(picture: Picture): HTMLImageElement;
  /** Resolves when the images are loaded, or after `limitMs` without them. Never rejects. */
  ready(pictures: Picture[], limitMs?: number): Promise<void>;
  /** True if the image turned out to be unreadable. */
  isBroken(picture: Picture): boolean;
}

export function createImages(): Images {
  const known = new Map<string, { image: HTMLImageElement; loaded: Promise<void> }>();
  const broken = new Set<string>();

  function entry(picture: Picture) {
    const existing = known.get(picture.id);
    if (existing) return existing;
    // The name is not an alternative text, which browsers draw in the box of an image that fails.
    const image = el('img', { alt: '', ariaLabel: picture.word, draggable: false, decoding: 'sync' });
    if (isOwnPictureId(picture.id)) image.className = 'photo';
    // Not decode(), which would unpack every photo at once.
    const loaded = new Promise<void>((resolve) => {
      image.onload = () => resolve();
      image.onerror = () => {
        broken.add(picture.id);
        resolve();
      };
    });
    image.src = picture.src;
    const made = { image, loaded };
    known.set(picture.id, made);
    return made;
  }

  return {
    of: (picture) => entry(picture).image,
    isBroken: (picture) => broken.has(picture.id),
    ready: (pictures, limitMs = LOAD_LIMIT_MS) =>
      patiently(Promise.all(pictures.map((p) => entry(p).loaded)), limitMs),
  };
}

/** `library` without the own pictures that cannot be shown; loads all own pictures for that. */
export async function withoutBroken(library: Library, content: Content, images: Images): Promise<Library> {
  await images.ready(Object.values(library.byLetter).flat().filter((p) => isOwnPictureId(p.id)));
  const byLetter = { ...library.byLetter };
  const standards = { ...library.standards };
  for (const letter of content.letters) {
    const good = byLetter[letter].filter((p) => !images.isBroken(p));
    byLetter[letter] = good.length > 0 ? good : content.pictures.filter((p) => p.letter === letter).slice(0, 1);
    standards[letter] = byLetter[letter][0];
  }
  return { standards, byLetter };
}
