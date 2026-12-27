import { getContent } from '../content';
import type { Content, Letter } from '../content';

/** The sounds that come with the app. */
export interface LetterSounds {
  /** Address of the complete sound. Rejects if it cannot be loaded; a later call tries again. */
  urlOf(letter: Letter): Promise<string>;
  /** So that every sound starts right with the tap. */
  loadAhead(): void;
}

/**
 * Safari asks for a sound in portions, which the files stored for offline use
 * cannot answer. So each one is fetched as a whole and played from memory;
 * together they are smaller than a photo.
 */
export function createLetterSounds(
  sounds: Content['sounds'] = getContent('de').sounds, load: (src: string) => Promise<Response> = (src) => fetch(src),
): LetterSounds {
  const urls = new Map<Letter, Promise<string>>();

  async function createUrl(letter: Letter): Promise<string> {
    const response = await load(sounds[letter].src);
    if (!response.ok) throw new Error(`Sound of ${letter}: ${response.status}`);
    return URL.createObjectURL(new Blob([await response.arrayBuffer()], { type: 'audio/mpeg' }));
  }

  function urlOf(letter: Letter): Promise<string> {
    const known = urls.get(letter);
    if (known) return known;
    const url = createUrl(letter);
    urls.set(letter, url);
    url.catch(() => urls.delete(letter));
    return url;
  }

  return {
    urlOf,
    loadAhead: () => { for (const letter of Object.keys(sounds) as Letter[]) urlOf(letter).catch(() => {}); },
  };
}

export const letterSounds = createLetterSounds();
