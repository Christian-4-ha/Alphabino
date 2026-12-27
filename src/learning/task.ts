import type { Content, Letter, Picture } from '../content';
import { initialOf } from '../content/words';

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
 * letters. None of these could be right as well: a picture is unsuitable if the
 * letter it is filed under, its word or another usual name of it leads to
 * `letter` or to one that can sound like it. Then the next suitable picture of
 * its letter steps in. `pictures` are the visible ones, the standard first.
 * `random` returns values in [0, 1).
 */
export function buildTask(
  letter: Letter,
  pictures: Record<Letter, Picture[]>,
  content: Pick<Content, 'pictures' | 'soundGroups' | 'otherNames'>,
  mode: CaseMode,
  random: () => number,
): LetterTask {
  const alike = new Set<string | undefined>([letter, ...content.soundGroups.filter((group) => group.includes(letter)).flat()]);
  const isWrong = ({ id, letter: filed, word }: Picture): boolean =>
    ![filed, ...[word, ...content.otherNames[id] ?? []].map(initialOf)].some((initial) => alike.has(initial));
  /** One picture for each letter that has a suitable one. */
  const oneEach = (all: Picture[][]): Picture[] => all.flatMap((ofLetter) => ofLetter.find(isWrong) ?? []);

  let wrong = shuffled(oneEach(Object.values(pictures)), random).slice(0, WRONG_COUNT);
  if (wrong.length < WRONG_COUNT) {
    // Better a picture that parents have hidden than a task without four.
    const letters = (Object.keys(pictures) as Letter[]).filter((l) => !wrong.some((p) => p.letter === l));
    const builtIn = oneEach(letters.map((l) => content.pictures.filter((p) => p.letter === l)));
    wrong = [...wrong, ...shuffled(builtIn, random)].slice(0, WRONG_COUNT);
  }
  const [correct] = pictures[letter];
  return {
    letter,
    display: displayOf(letter, mode, random),
    options: shuffled([correct, ...wrong], random),
    correctId: correct.id,
  };
}
