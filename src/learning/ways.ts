import type { Letter } from '../content';
import { CASE_MODES } from './case-mode';
import type { CaseMode } from './case-mode';
import { readyToPlay, recordAnswer } from './progress';
import type { Progress } from './progress';
import { counted } from './statistics';
import type { Day } from './statistics';

/** The progress of a child in each way of writing, as far as there is one. */
export type Ways = Partial<Record<CaseMode, Progress>>;

/** A finished task. */
export interface Answer {
  way: CaseMode;
  letter: Letter;
  /** On the first try. */
  isRight: boolean;
  day: Day;
}

/** Which letters there are to learn. */
export interface Course {
  /** The order in which they are introduced. */
  order: Letter[];
  active: Letter[];
}

/** The one played last. It knows the last letters and misses of the child. */
export function newestOf(ways: Ways): Progress | undefined {
  const turnOf = (p: Progress) => p.latest?.turn ?? 0;
  return CASE_MODES.flatMap((way) => ways[way] ?? []).reduce<Progress | undefined>(
    (newest, p) => (newest && turnOf(newest) >= turnOf(p) ? newest : p), undefined,
  );
}

export const readyWays = (ways: Ways, { order, active }: Course): Record<CaseMode, Progress> => ({
  upper: readyToPlay(ways.upper, order, active),
  lower: readyToPlay(ways.lower, order, active),
  both: readyToPlay(ways.both, order, active),
});

/** `ways` after `answer`, which changes the progress and the statistics of its way of writing, and nothing else. */
export function learnt(ways: Ways, { way, letter, isRight, day }: Answer, { order, active }: Course): Ways {
  const before = readyToPlay(ways[way], order, active);
  const { recent, missesInRow, latest } = newestOf(ways) ?? before;
  const after = recordAnswer({ ...before, recent, missesInRow }, letter, isRight, order, active);
  return {
    ...ways,
    [way]: {
      ...after,
      latest: { turn: (latest?.turn ?? 0) + 1, ways: [...latest?.ways ?? [], way].slice(-3) },
      statistics: counted(before.statistics, letter, isRight, day),
    },
  };
}
