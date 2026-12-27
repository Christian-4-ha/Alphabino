export type Letter =
  | 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L' | 'M'
  | 'N' | 'O' | 'P' | 'Q' | 'R' | 'S' | 'T' | 'U' | 'V' | 'W' | 'X' | 'Y' | 'Z';

export interface Picture {
  id: string;
  letter: Letter;
  word: string;
  /** Path relative to the app's base URL. */
  src: string;
}

export interface Content {
  lang: 'de';
  letters: Letter[];
  /** The first picture of a letter is its default. */
  pictures: Picture[];
  /** Letters that can sound alike and therefore must not compete by ear. */
  soundGroups: Letter[][];
  introOrder: Letter[];
}
