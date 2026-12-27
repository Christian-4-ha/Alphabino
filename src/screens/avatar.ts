import type { Profile } from '../storage/profiles';
import { getMediaUrl } from '../storage/media';
import { el } from './dom';

/** Animal pictures for profiles; `file` is what a profile stores. */
export const animals: { file: string; name: string }[] = [
  { file: 'fuchs', name: 'Fuchs' },
  { file: 'loewe', name: 'Löwe' },
  { file: 'baer', name: 'Bär' },
  { file: 'frosch', name: 'Frosch' },
  { file: 'hund', name: 'Hund' },
  { file: 'katze', name: 'Katze' },
  { file: 'elefant', name: 'Elefant' },
  { file: 'pinguin', name: 'Pinguin' },
  { file: 'uhu', name: 'Uhu' },
  { file: 'igel', name: 'Igel' },
  { file: 'delfin', name: 'Delfin' },
  { file: 'hase', name: 'Hase' },
];

/** The picture of a child, without alternative text because the name stands next to it. */
export function avatarImage(avatar: Profile['avatar']): HTMLImageElement {
  const image = el('img', { className: 'avatar', alt: '', draggable: false });
  if (typeof avatar === 'string') {
    image.src = `pictures/${avatar}.svg`;
  } else {
    image.classList.add('avatar--photo');
    // Without its photo the child is still recognisable by name.
    getMediaUrl(avatar.mediaId).then((url) => { image.src = url; }, () => {});
  }
  return image;
}
