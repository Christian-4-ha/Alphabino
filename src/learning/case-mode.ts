import type { Letter } from '../content';

/** A form in which a letter is written. */
export type LetterForm = 'upper' | 'lower';
/** The forms a child gets to see together. Each of these ways of writing has a learning progress of its own. */
export type CaseMode = LetterForm | 'both';
/** What there is to choose before playing. "mixed" shows one form per task, now a capital letter, now a small one. */
export type WritingChoice = CaseMode | 'mixed';

export const CASE_MODES: readonly CaseMode[] = ['upper', 'lower', 'both'];

/** How a child stores its last choice. */
export interface WithChoice {
  /** The last way of writing other than "mixed". */
  caseMode: CaseMode;
  /**
   * The last choice was "mixed". Not a value of `caseMode`: there, "mixed" is
   * what version 1.0 has stored for something else, which is "both" today.
   */
  isMixed?: true;
}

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
  return CASE_MODES.find((mode) => mode === stored);
}

export const choiceOf = ({ caseMode, isMixed }: WithChoice): WritingChoice => (isMixed ? 'mixed' : caseMode);

/** `child` with `choice` as its last one. */
export function withChoice<T extends WithChoice>(child: T, choice: WritingChoice): T {
  const { isMixed: _isMixed, ...rest } = child;
  return { ...rest, ...(choice === 'mixed' ? { isMixed: true } : { caseMode: choice }) } as T;
}

/** The ways of writing tasks come in after `choice`. */
export const offeredBy = (choice: WritingChoice): CaseMode[] => (choice === 'mixed' ? ['upper', 'lower'] : [choice]);
