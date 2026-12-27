import type { Profile } from '../storage/profiles';
import { storedImage } from './stored-image';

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
  return storedImage(typeof avatar === 'string' ? `pictures/${avatar}.svg` : avatar, 'avatar');
}
