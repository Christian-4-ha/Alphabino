import type { Content, Letter, Picture } from '../content';
import { isFor } from './audience';
import { listOwnPictures, standardOf, visibleOf } from './pictures';
import type { Profile } from './profiles';
import { getSettings } from './settings';

export interface Library {
  /** The picture asked for each letter; covers all letters of the content. */
  standards: Record<Letter, Picture>;
  /** All visible pictures of each letter, the standard first. */
  byLetter: Record<Letter, Picture[]>;
}

/**
 * The pictures `profile` gets to see: built-in ones and the own ones for this
 * child, without the hidden ones. Photos are not read yet: hundreds of them would take a slow device too long.
 */
export async function loadLibrary(profile: Profile, content: Content): Promise<Library> {
  const [settings, own] = await Promise.all([getSettings(), listOwnPictures()]);
  // A hidden own picture is never needed: every letter has a built-in one as its last resort.
  const shown = own.filter((p) => isFor(p, profile.id) && !settings.hidden.includes(p.id));
  const all: Picture[] = [
    ...content.pictures, ...shown.map(({ id, letter, word, image }) => ({ id, letter, word, src: image })),
  ];

  const entries = content.letters.map((letter): [Letter, Picture[]] => {
    // Built-in pictures come first in `all`, and every letter has one.
    const visible = visibleOf(all.filter((p) => p.letter === letter), settings.hidden);
    const standard = standardOf(visible, profile.standardOverrides[letter], settings.standards[letter]);
    return [letter, [standard, ...visible.filter((p) => p !== standard)]];
  });

  return {
    standards: Object.fromEntries(entries.map(([letter, [standard]]) => [letter, standard])) as Library['standards'],
    byLetter: Object.fromEntries(entries) as Library['byLetter'],
  };
}
