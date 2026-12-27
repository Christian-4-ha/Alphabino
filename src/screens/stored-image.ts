import { getMediaUrl } from '../storage/media';
import type { MediaRef } from '../storage/media';
import { el } from './dom';

/** A built-in picture, or a photo from the storage. No alternative text, because the word or name stands next to it. */
export function storedImage(source: string | MediaRef, className: string): HTMLImageElement {
  const image = el('img', { className, alt: '', draggable: false });
  if (typeof source === 'string') {
    image.src = source;
  } else {
    image.classList.add(`${className}--photo`);
    // The text beside it still tells what it is.
    getMediaUrl(source.mediaId).then((url) => { image.src = url; }, () => {});
  }
  return image;
}
