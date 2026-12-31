import type { Letter } from '../../content';
import { CASE_MODES, formsOf, offeredBy } from '../../learning/case-mode';
import type { CaseMode, WritingChoice } from '../../learning/case-mode';
import type { Progress } from '../../learning/progress';
import type { LetterResult } from '../../learning/statistics';
import type { Ways } from '../../learning/ways';

/** What the statistics show of one letter. */
export interface LetterBar extends LetterResult {
  /** The parts of its bar; the longest bar is 1. */
  rightShare: number;
  wrongShare: number;
  /** The bar is shorter than it should be. */
  isCut: boolean;
  /** Was asked before, but is switched off now. */
  isOff: boolean;
}

export const isAnswered = ({ right, wrong }: LetterResult): boolean => right + wrong > 0;

/** A bar may be so many times as long as the middle one, or stand for so many answers, before it is cut. */
const LONGEST_FACTOR = 3;
const NEVER_CUT = 20;
/** Below that no bar reaches the end, so that two answers do not look like a lot. */
const MANY = 10;

/** The number of answers the longest bar stands for. One letter with hundreds of them must not flatten all the others. */
function scaleOf(totals: number[]): number {
  if (totals.length === 0) return MANY;
  const sorted = [...totals].sort((a, b) => a - b);
  // The lower one of two in the middle.
  const middle = sorted[Math.floor((sorted.length - 1) / 2)];
  return Math.min(Math.max(MANY, ...totals), Math.max(NEVER_CUT, LONGEST_FACTOR * middle));
}

/** One bar for every letter that is `active` or was answered before, all on the same scale. */
export function barsOf(results: LetterResult[], active: Letter[]): LetterBar[] {
  const scale = scaleOf(results.filter(isAnswered).map(({ right, wrong }) => right + wrong));
  return results
    .map((r) => {
      const total = r.right + r.wrong;
      const whole = Math.max(scale, total);
      return { ...r, rightShare: r.right / whole, wrongShare: r.wrong / whole, isCut: total > scale, isOff: !active.includes(r.letter) };
    })
    .filter((bar) => !bar.isOff || isAnswered(bar));
}

/** The letter as the child has seen it. */
export const writtenIn = (letter: Letter, way: CaseMode): string => formsOf(letter, way).join(' ');

/** A bar in words. */
export function summaryOf(bar: LetterBar, way: CaseMode): { numbers: string; more: string } {
  const letter = writtenIn(bar.letter, way);
  if (!isAnswered(bar)) return { numbers: `${letter}: noch nicht gefragt`, more: '' };
  return {
    numbers: `${letter}: ${bar.right} richtig, ${bar.wrong} falsch`,
    more: `${bar.isKnown ? 'Hat einen Stern' : 'Noch kein Stern'}${bar.isOff ? ', gerade ausgeschaltet' : ''}`,
  };
}

export const hasAnswers = (progress: Progress | undefined): boolean => Object.keys(progress?.statistics?.days ?? {}).length > 0;

/** The way of writing parents see first: that of the last `choice`, unless only another one has something to show. */
export function firstWay(choice: WritingChoice, ways: Ways): CaseMode {
  const [preferred, ...others] = [...offeredBy(choice), ...CASE_MODES];
  return [preferred, ...others].find((way) => hasAnswers(ways[way])) ?? preferred;
}

/**
 * Which of several exercises parents see first, by its position: the one that
 * was played last, as far as the days tell, and most on that day. A clock that
 * was wrong can only make it another one.
 */
export function playedLast(exercises: Ways[]): number {
  const daysOf = (ways: Ways) => CASE_MODES.flatMap((way) => Object.entries(ways[way]?.statistics?.days ?? {}));
  const newest = exercises.flatMap(daysOf).reduce((latest, [day]) => (day > latest ? day : latest), '');
  const counts = exercises.map((ways) => daysOf(ways).filter(([day]) => day === newest)
    .flatMap(([, letters]) => Object.values(letters)).reduce((sum, [right, wrong]) => sum + right + wrong, 0));
  return Math.max(0, counts.indexOf(Math.max(...counts)));
}

/** The `active` letters the child has not met yet in this way of writing. */
export function waitingLetters(progress: Progress | undefined, active: Letter[]): Letter[] {
  if (!progress) return [];
  const answered = new Set(Object.values(progress.statistics?.days ?? {}).flatMap((day) => Object.keys(day)));
  return active.filter((letter) => !progress.introduced.includes(letter) && !answered.has(letter));
}
