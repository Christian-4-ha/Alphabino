import { describe, expect, it } from 'vitest';
import type { Letter } from '../content';
import { counted, dayOf, isKnown, resultsOf } from './statistics';
import type { Statistics } from './statistics';

/** The statistics after answers for A: "d" is a right one on day d, "-d" a wrong one. */
const after = (...answers: number[]): Statistics => answers.reduce<Statistics>(
  (s, n) => counted(s, 'A', n > 0, `2026-12-0${Math.abs(n)}`), { days: {}, streaks: {} },
);

describe('dayOf', () => {
  it('is the day where the device is, also around midnight', () => {
    // The unit tests run in Berlin, so that this is another day, month and year in UTC.
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(-60);
    expect(dayOf(new Date(2026, 0, 1, 0, 1))).toBe('2026-01-01');
    expect(dayOf(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });
});

describe('counted', () => {
  it('adds up right and wrong per letter and day', () => {
    let s = counted(undefined, 'A', true, '2026-12-30');
    s = counted(s, 'A', false, '2026-12-30');
    s = counted(s, 'A', true, '2026-12-30');
    s = counted(s, 'M', false, '2026-12-30');
    s = counted(s, 'A', true, '2026-12-31');
    expect(s.days).toEqual({ '2026-12-30': { A: [2, 1], M: [0, 1] }, '2026-12-31': { A: [1, 0] } });
  });

  it('goes on with a day that comes again, because the clock was changed', () => {
    expect(after(2, 1, 2).days).toEqual({ '2026-12-01': { A: [1, 0] }, '2026-12-02': { A: [2, 0] } });
  });

  it('does not mutate its input', () => {
    const before = after(1, 1, 2);
    const copy = structuredClone(before);
    counted(before, 'A', true, '2026-12-02');
    counted(before, 'A', false, '2026-12-02');
    expect(before).toEqual(copy);
  });

  it('remembers no more than it needs, however long a child goes on', () => {
    expect(after(...Array(9).fill(1), 2, 3, 4, 5, 6).streaks).toEqual({ A: { right: 5, days: ['2026-12-01', '2026-12-02'] } });
  });
});

describe('a known letter', () => {
  it.each<[string, number[], boolean]>([
    ['nothing yet', [], false],
    ['five right on one day', [1, 1, 1, 1, 1], false],
    ['four right on two days', [1, 1, 2, 2], false],
    ['five right on two days', [1, 1, 1, 1, 2], true],
    ['five on one day and the next on another', [1, 1, 1, 1, 1, 2], true],
    ['many more on the second day, which take nothing away', [1, 2, 2, 2, 2, 2, 2, 2], true],
    ['a mistake at the end', [1, 1, 1, 1, 2, -2], false],
    ['four right after a mistake', [1, 1, -1, 1, 1, 2, 2], false],
    ['five right on two days after a mistake', [-1, 1, 1, 1, 2, 2], true],
    ['five right on one day after a mistake', [1, 1, 1, -2, 2, 2, 2, 2, 2], false],
    ['a clock that was put back', [2, 2, 2, 1, 1], true],
  ])('%s', (_name, answers, expected) => {
    expect(isKnown(after(...answers), 'A')).toBe(expected);
  });

  it('is none without statistics, and says nothing about other letters', () => {
    expect(isKnown(undefined, 'A')).toBe(false);
    expect(isKnown(after(1, 1, 1, 1, 2), 'M')).toBe(false);
  });
});

describe('resultsOf', () => {
  it('sums up all days, for every letter in the order given', () => {
    const letters: Letter[] = ['M', 'A', 'B'];
    const s = counted(after(1, -1, 2, 2, 2, 2, 3), 'M', false, '2026-12-03');
    expect(resultsOf(s, letters)).toEqual([
      { letter: 'M', right: 0, wrong: 1, isKnown: false },
      { letter: 'A', right: 6, wrong: 1, isKnown: true },
      { letter: 'B', right: 0, wrong: 0, isKnown: false },
    ]);
    expect(resultsOf(undefined, ['A'])).toEqual([{ letter: 'A', right: 0, wrong: 0, isKnown: false }]);
  });
});
