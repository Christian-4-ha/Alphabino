import type { Letter, Picture } from '../content';

export type CaseMode = 'upper' | 'lower' | 'both' | 'mixed';

export interface LetterTask {
  letter: Letter;
  display: string;
  options: Picture[];
  correctId: string;
}

const WRONG_COUNT = 3;

/** Fisher-Yates on a copy. */
function shuffled<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function displayOf(letter: Letter, mode: CaseMode, random: () => number): string {
  const forms = { upper: letter, lower: letter.toLowerCase(), both: `${letter} ${letter.toLowerCase()}` };
  if (mode !== 'mixed') return forms[mode];
  const all = Object.values(forms);
  return all[Math.floor(random() * all.length)];
}

/**
 * Builds the task for `letter`: its standard picture among those of three other
 * letters, none of which can sound like it. `random` returns values in [0, 1).
 */
export function buildTask(
  letter: Letter,
  standards: Record<Letter, Picture>,
  soundGroups: Letter[][],
  mode: CaseMode,
  random: () => number,
): LetterTask {
  const alike = soundGroups.filter((group) => group.includes(letter)).flat();
  const others = (Object.keys(standards) as Letter[]).filter((l) => l !== letter && !alike.includes(l));
  const wrong = shuffled(others, random).slice(0, WRONG_COUNT);
  const correct = standards[letter];
  return {
    letter,
    display: displayOf(letter, mode, random),
    options: shuffled([correct, ...wrong.map((l) => standards[l])], random),
    correctId: correct.id,
  };
}
