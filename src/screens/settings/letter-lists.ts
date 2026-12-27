import type { Letter } from '../../content';
import { SECURE_STAGE } from '../../learning/picker';
import { stateOf } from '../../learning/progress';
import type { Progress, Stage } from '../../learning/progress';

export interface LetterStage {
  letter: Letter;
  stage: Stage;
}

/** What parents want to know about the letters of a child. */
export interface LetterGroups {
  secure: LetterStage[];
  practising: LetterStage[];
  /** The child has not met them yet. */
  waiting: LetterStage[];
}

export function groupLetters(letters: Letter[], progress: Progress | undefined): LetterGroups {
  const groups: LetterGroups = { secure: [], practising: [], waiting: [] };
  for (const letter of letters) {
    const stage = progress ? stateOf(progress, letter).stage : 0;
    const isIntroduced = stage > 0 || (progress?.introduced.includes(letter) ?? false);
    const group = stage >= SECURE_STAGE ? 'secure' : isIntroduced ? 'practising' : 'waiting';
    groups[group].push({ letter, stage });
  }
  return groups;
}

/** `active` with `letter` switched on or off, in the order of `letters`. The last one stays on. */
export function withLetter(active: Letter[], letter: Letter, isOn: boolean, letters: Letter[]): Letter[] {
  const wanted = letters.filter((l) => (l === letter ? isOn : active.includes(l)));
  return wanted.length > 0 ? wanted : active;
}
