import type { Letter } from './types';

/** `word` as it is stored; empty if there is nothing but spaces. */
export function tidy(word: string): string {
  // Composed, because some keyboards enter ä as a and dots.
  return word.normalize('NFC').trim().replace(/\s+/g, ' ');
}

/** Umlauts are other letters here: Äpfel does not begin with A. */
export function beginsWith(word: string, letter: Letter): boolean {
  return tidy(word).toLocaleUpperCase('de').startsWith(letter);
}

/**
 * The letter a word seems to begin with, or undefined without any. More
 * generous than `beginsWith`: a child may well take the Ä of Äpfel for an A.
 */
export function initialOf(word: string): string | undefined {
  return word.normalize('NFD').match(/\p{L}/u)?.[0].toLocaleUpperCase('de')[0];
}
