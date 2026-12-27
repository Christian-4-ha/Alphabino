import type { Letter } from '../../content';

/** `word` as it is stored; empty if there is nothing but spaces. */
export function tidy(word: string): string {
  // Composed, because some keyboards enter ä as a and dots.
  return word.normalize('NFC').trim().replace(/\s+/g, ' ');
}

/** Umlauts are other letters here: Äpfel does not begin with A. */
export function beginsWith(word: string, letter: Letter): boolean {
  return tidy(word).toLocaleUpperCase('de').startsWith(letter);
}
