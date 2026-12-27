import type { Letter } from '../content';

/** A form in which a letter is written. */
export type LetterForm = 'upper' | 'lower';
/** The forms a child gets to see. */
export type CaseMode = LetterForm | 'both';

export const formsOf = (letter: Letter, mode: CaseMode): string[] =>
  ({ upper: [letter], lower: [letter.toLowerCase()], both: [letter, letter.toLowerCase()] })[mode];

/** What becomes of `mode` when `form` is switched on or off; undefined if nothing would be left to see. */
export function toggled(mode: CaseMode, form: LetterForm): CaseMode | undefined {
  if (mode === form) return undefined;
  if (mode !== 'both') return 'both';
  return form === 'upper' ? 'lower' : 'upper';
}

/** `stored` if it is a way of writing. Version 1.0 also had one that changed between the three. */
export function caseModeOf(stored: unknown): CaseMode | undefined {
  if (stored === 'mixed') return 'both';
  return (['upper', 'lower', 'both'] as const).find((mode) => mode === stored);
}
