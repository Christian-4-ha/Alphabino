import type { Content, Letter, Picture } from '../content';
import { getMediaUrl } from './media';
import { listOwnPictures, standardOf, visibleOf } from './pictures';
import type { OwnPicture } from './pictures';
import type { Profile } from './profiles';
import { getSettings } from './settings';

export interface Library {
  /** The picture asked for each letter; covers all letters of the content. */
  standards: Record<Letter, Picture>;
  /** All visible pictures of each letter, the standard first. */
  byLetter: Record<Letter, Picture[]>;
}

/** A picture whose image cannot be read is left out, so that the child can still play. */
async function toPictures(own: OwnPicture[]): Promise<Picture[]> {
  const pictures = await Promise.all(own.map(async ({ id, letter, word, image }) => {
    const src = await getMediaUrl(image.mediaId).catch(() => null);
    return src === null ? [] : [{ id, letter, word, src }];
  }));
  return pictures.flat();
}

/** The pictures `profile` gets to see: built-in and own ones, without the hidden ones. */
export async function loadLibrary(profile: Profile, content: Content): Promise<Library> {
  const [settings, own] = await Promise.all([getSettings(), listOwnPictures()]);
  // A hidden own picture is never needed: every letter has a built-in one as its last resort.
  const shown = own.filter((p) => !settings.hidden.includes(p.id));
  const all = [...content.pictures, ...await toPictures(shown)];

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
