import type { CaseMode } from '../../learning/task';

/** The ways of writing letters, with an example. */
export const caseModes: { mode: CaseMode; name: string; example: string }[] = [
  { mode: 'upper', name: 'Groß', example: 'G' },
  { mode: 'lower', name: 'Klein', example: 'g' },
  { mode: 'both', name: 'Beides', example: 'G g' },
  { mode: 'mixed', name: 'Gemischt', example: 'G / g' },
];
