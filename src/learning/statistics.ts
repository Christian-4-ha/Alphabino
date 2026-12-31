import type { Letter } from '../content';

/** A calendar day where the device is, like "2026-12-31". */
export type Day = string;

/** The right answers for a letter since the last mistake. */
export interface Streak {
  /** Not counted further than it matters. */
  right: number;
  /** The different days they were given on, also not more than matter. */
  days: Day[];
}

/** What a child has answered in one way of writing. Only finished tasks count, by the first try. */
export interface Statistics {
  days: Record<Day, Partial<Record<Letter, [right: number, wrong: number]>>>;
  streaks: Partial<Record<Letter, Streak>>;
}

/** What there is to see about a letter. */
export interface LetterResult {
  letter: Letter;
  right: number;
  wrong: number;
  isKnown: boolean;
}

/** So many right answers in a row, on so many different days, make a letter known. */
export const KNOWN_STREAK = 5;
export const KNOWN_DAYS = 2;

export function dayOf(date: Date): Day {
  return [String(date.getFullYear()).padStart(4, '0'), ...[date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0'))].join('-');
}

export function counted(statistics: Statistics | undefined, letter: Letter, isRight: boolean, day: Day): Statistics {
  const { days, streaks } = statistics ?? { days: {}, streaks: {} };
  const [right, wrong] = days[day]?.[letter] ?? [0, 0];
  const { [letter]: streak = { right: 0, days: [] }, ...others } = streaks;
  return {
    days: { ...days, [day]: { ...days[day], [letter]: isRight ? [right + 1, wrong] : [right, wrong + 1] } },
    streaks: isRight ? {
      ...others,
      [letter]: { right: Math.min(KNOWN_STREAK, streak.right + 1), days: [...new Set([...streak.days, day])].slice(0, KNOWN_DAYS) },
    } : others,
  };
}

/** Days are only compared, not put in order, so a clock that was put back does no harm. */
export function isKnown(statistics: Statistics | undefined, letter: Letter): boolean {
  const streak = statistics?.streaks[letter];
  return streak !== undefined && streak.right >= KNOWN_STREAK && streak.days.length >= KNOWN_DAYS;
}

export function resultsOf(statistics: Statistics | undefined, letters: Letter[]): LetterResult[] {
  const days = Object.values(statistics?.days ?? {});
  const sum = (letter: Letter, at: 0 | 1) => days.reduce((total, day) => total + (day[letter]?.[at] ?? 0), 0);
  return letters.map((letter) => ({ letter, right: sum(letter, 0), wrong: sum(letter, 1), isKnown: isKnown(statistics, letter) }));
}
