import type { Picture } from '../../content';
import { el } from '../../screens/dom';
import { isOwnPictureId } from '../../storage/ids';
import { getMediaUrl } from '../../storage/media';
import { patiently } from './patience';

/** Playing without a picture is better than not playing. */
const LOAD_LIMIT_MS = 2_000;

/** The images of the mode. Each is loaded when it is first asked for. */
export interface Images {
  /** Always the same element for a picture: moving it instead of making a new one avoids flicker. */
  of(picture: Picture): HTMLImageElement;
  /** Resolves when the images are loaded, or after `limitMs` without them. Never rejects. */
  ready(pictures: Picture[], limitMs?: number): Promise<void>;
  /** True if the picture is a photo that turned out to be unreadable. */
  isBroken(picture: Picture): boolean;
}

export function createImages(getUrl: (mediaId: string) => Promise<string> = getMediaUrl): Images {
  const known = new Map<string, { image: HTMLImageElement; loaded: Promise<void> }>();
  const broken = new Set<string>();

  function entry(picture: Picture) {
    const existing = known.get(picture.id);
    if (existing) return existing;
    // The name is not an alternative text, which browsers draw in the box of an image that fails.
    const image = el('img', { alt: '', ariaLabel: picture.word, draggable: false, decoding: 'sync' });
    const isPhoto = isOwnPictureId(picture.id);
    if (isPhoto) image.className = 'photo';
    // Not decode(), which would unpack every photo at once.
    const loaded = new Promise<void>((resolve) => {
      image.onload = () => resolve();
      const fail = () => {
        if (isPhoto) broken.add(picture.id);
        resolve();
      };
      image.onerror = fail;
      if (typeof picture.src === 'string') image.src = picture.src;
      else getUrl(picture.src.mediaId).then((url) => { image.src = url; }, fail);
    });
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

/** Loads what may be needed later. Photos come one after the other, so that those needed now do not have to queue. */
export async function loadAhead(pictures: Picture[], images: Images, hasLeft: () => boolean): Promise<void> {
  void images.ready(pictures.filter((p) => !isOwnPictureId(p.id)));
  for (const photo of pictures.filter((p) => isOwnPictureId(p.id))) {
    if (hasLeft()) return;
    await images.ready([photo]);
  }
}
