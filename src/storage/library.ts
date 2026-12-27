import type { Content, Letter, Picture } from '../content';
import { getMediaUrl, listOwnPictures } from './media';
import type { OwnPicture } from './media';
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
  const all = [...content.pictures, ...await toPictures(own)];

  const entries = content.letters.map((letter): [Letter, Picture[]] => {
    const ofLetter = all.filter((p) => p.letter === letter);
    const visible = ofLetter.filter((p) => !settings.hidden.includes(p.id));
    // Built-in pictures come first in `all`, and every letter has one.
    if (visible.length === 0) return [letter, ofLetter.slice(0, 1)];

    const find = (id: string | undefined) => visible.find((p) => p.id === id);
    const standard = find(profile.standardOverrides[letter]) ?? find(settings.standards[letter]) ?? visible[0];
    return [letter, [standard, ...visible.filter((p) => p !== standard)]];
  });

  return {
    standards: Object.fromEntries(entries.map(([letter, [standard]]) => [letter, standard])) as Library['standards'],
    byLetter: Object.fromEntries(entries) as Library['byLetter'],
  };
}
