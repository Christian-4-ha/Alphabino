export type Letter =
  | 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L' | 'M'
  | 'N' | 'O' | 'P' | 'Q' | 'R' | 'S' | 'T' | 'U' | 'V' | 'W' | 'X' | 'Y' | 'Z';

export interface Picture {
  id: string;
  letter: Letter;
  word: string;
  /** Path relative to the app's base URL, or a photo in the storage. */
  src: string | { mediaId: string };
}

export interface BuiltInPicture extends Picture {
  src: string;
}

/** How a letter sounds at the beginning of its words: written for parents who record it, and as a file. */
export interface LetterSound {
  sound: string;
  name: string;
  /** One of the words, where the sound may surprise. */
  example?: string;
  /** Path relative to the app's base URL. */
  src: string;
}

export interface Content {
  lang: 'de';
  letters: Letter[];
  /** The first picture of a letter is its default. */
  pictures: BuiltInPicture[];
  /** Letters that can sound alike and therefore must not compete by ear. */
  soundGroups: Letter[][];
  /**
   * What else children may call a picture, by its id. Where such a name begins
   * with the letter asked, the picture would be a second right answer.
   */
  otherNames: Record<string, string[]>;
  introOrder: Letter[];
  sounds: Record<Letter, LetterSound>;
}
