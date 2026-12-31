import { describe, expect, it } from 'vitest';
import { getContent } from '../content';
import type { Letter } from '../content';
import { emptyProgress, readyToPlay } from './progress';
import type { Progress } from './progress';
import { learnt, newestOf, readyWays } from './ways';
import type { Answer, Ways } from './ways';

const { letters, introOrder: order } = getContent('de');
const course = { order, active: letters };
const answer = (way: Answer['way'], letter: Letter, isRight = true, day = '2026-12-30'): Answer => ({ way, letter, isRight, day });
const after = (ways: Ways, ...answers: Answer[]): Ways => answers.reduce((w, a) => learnt(w, a, course), ways);

/** As versions before 1.2 have stored it, for all ways of writing together. */
const old: Progress = {
  states: { M: { stage: 4, lastSeen: 7 }, A: { stage: 2, lastSeen: 9 } },
  introduced: ['M', 'A', 'L', 'O', 'S', 'I'], taskCount: 9, missesInRow: 1, recent: ['L', 'M', 'A'],
};
const allOld: Ways = { upper: old, lower: old, both: old };

describe('learnt', () => {
  it('changes only the way of writing of the answer', () => {
    const ways = after(allOld, answer('upper', 'M'));
    expect(ways.upper).toMatchObject({ taskCount: 10, states: { M: { stage: 5, lastSeen: 10 }, A: { stage: 2, lastSeen: 9 } } });
    expect(ways.lower).toBe(old);
    expect(ways.both).toBe(old);
  });

  it('starts a way of writing that has nothing yet', () => {
    const { lower } = after({}, answer('lower', 'M', false));
    expect(lower).toMatchObject({ ...emptyProgress(order, letters), states: { M: { stage: 0, lastSeen: 1 } }, taskCount: 1, missesInRow: 1, recent: ['M'] });
    expect(lower!.statistics).toEqual({ days: { '2026-12-30': { M: [0, 1] } }, streaks: {} });
  });

  it('goes on with the last letters and misses of the child, whatever the way of writing', () => {
    const ways = after(allOld, answer('upper', 'O', false), answer('lower', 'S'), answer('both', 'I', false));
    expect(ways.upper).toMatchObject({ recent: ['M', 'A', 'O'], missesInRow: 2 });
    expect(ways.lower).toMatchObject({ recent: ['A', 'O', 'S'], missesInRow: 0 });
    expect(ways.both).toMatchObject({ recent: ['O', 'S', 'I'], missesInRow: 1 });
    expect(ways.both!.latest).toEqual({ turn: 3, ways: ['upper', 'lower', 'both'] });
  });

  it('counts in the statistics of the way of writing', () => {
    const ways = after(allOld, answer('upper', 'M'), answer('upper', 'M', false, '2026-12-31'), answer('lower', 'M'));
    expect(ways.upper!.statistics).toEqual({ days: { '2026-12-30': { M: [1, 0] }, '2026-12-31': { M: [0, 1] } }, streaks: {} });
    expect(ways.lower!.statistics!.days).toEqual({ '2026-12-30': { M: [1, 0] } });
    expect(ways.both!.statistics).toBeUndefined();
  });

  it('does not mutate its input', () => {
    const ways = after(allOld, answer('upper', 'M'));
    const copy = structuredClone(ways);
    after(ways, answer('upper', 'M', false), answer('lower', 'A'));
    expect(ways).toEqual(copy);
  });

  it('comes to the same from what is stored as from what is ready to play', () => {
    const answers = [answer('upper', 'M'), answer('lower', 'T', false), answer('upper', 'E'), answer('both', 'A')];
    const [stored, played] = [after(allOld, ...answers), after(readyWays(allOld, course), ...answers)];
    expect(played).toEqual(stored);
    expect(after(readyWays({}, course), ...answers)).toEqual(readyWays(after({}, ...answers), course));
  });
});

describe('newestOf', () => {
  it('is the way of writing played last', () => {
    const ways = after(allOld, answer('upper', 'O'), answer('both', 'S'), answer('upper', 'I'));
    expect(newestOf(ways)).toBe(ways.upper);
    expect(newestOf(allOld)).toBe(old);
    expect(newestOf({})).toBeUndefined();
  });
});

it('all ways of writing are ready to play', () => {
  const ways = readyWays({ upper: old }, course);
  expect(ways).toEqual({ upper: readyToPlay(old, order, letters), lower: emptyProgress(order, letters), both: emptyProgress(order, letters) });
  expect(ways.upper.introduced).toHaveLength(10);
});
