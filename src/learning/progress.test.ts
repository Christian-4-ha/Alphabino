import { describe, expect, it } from 'vitest';
import type { Letter } from '../content';
import { getContent } from '../content';
import { emptyProgress, introOrder, readyToPlay, recordAnswer, type Progress, type Stage } from './progress';

const { letters, introOrder: order } = getContent('de');
const firstTen = order.slice(0, 10);
const allTen = (stage: Stage) => Object.fromEntries(firstTen.map((l) => [l, stage]));

function withStages(p: Progress, stages: Partial<Record<Letter, Stage>>): Progress {
  const states = { ...p.states };
  for (const [letter, stage] of Object.entries(stages)) {
    states[letter as Letter] = { stage, lastSeen: 0 };
  }
  return { ...p, states };
}

const answer = (p: Progress, letter: Letter, firstTry = true, active = letters) =>
  recordAnswer(p, letter, firstTry, order, active);

describe('emptyProgress', () => {
  it('introduces the first ten letters', () => {
    expect(emptyProgress(order, letters)).toEqual({
      states: {},
      introduced: firstTen,
      taskCount: 0,
      missesInRow: 0,
      recent: [],
    });
  });

  it('skips inactive letters', () => {
    const active = letters.filter((l) => l !== 'A');
    expect(emptyProgress(order, active).introduced).toEqual(['M', 'L', 'O', 'S', 'I', 'E', 'T', 'N', 'R', 'U']);
  });

  it('introduces what there is when fewer than ten are active', () => {
    expect(emptyProgress(order, ['A', 'M']).introduced).toEqual(['M', 'A']);
  });

  it('rejects an empty active list', () => {
    expect(() => emptyProgress(order, [])).toThrow(/active/);
  });
});

describe('readyToPlay', () => {
  it('tops up a child that has met fewer than ten letters before, and keeps all else', () => {
    const six = { ...withStages(emptyProgress(order, letters), { M: 5, I: 1 }), introduced: order.slice(0, 6), taskCount: 40 };
    expect(readyToPlay(six, order, letters)).toEqual({ ...six, introduced: firstTen });
  });

  it('adds none beyond ten, and starts a child without progress', () => {
    const eleven = { ...emptyProgress(order, letters), introduced: order.slice(0, 11) };
    expect(readyToPlay(eleven, order, letters)).toEqual(eleven);
    expect(readyToPlay(undefined, order, ['A'])).toEqual(emptyProgress(order, ['A']));
  });
});

describe('introOrder', () => {
  it('puts a letter with its own picture first', () => {
    const result = introOrder(order, ['W']);
    expect(result[0]).toBe('W');
    expect(result.slice(1)).toEqual(order.filter((l) => l !== 'W'));
  });

  it('keeps the base order among several letters with own pictures', () => {
    expect(introOrder(['M', 'A', 'L', 'O'], ['O', 'A'])).toEqual(['A', 'O', 'M', 'L']);
  });
});

describe('recordAnswer', () => {
  const start = emptyProgress(order, letters);

  it('raises the stage by one, starting at 0', () => {
    expect(answer(start, 'M').states.M?.stage).toBe(1);
  });

  it('never raises the stage above 5', () => {
    expect(answer(withStages(start, { M: 5 }), 'M').states.M?.stage).toBe(5);
  });

  it('lowers the stage by one after a miss', () => {
    expect(answer(withStages(start, { M: 3 }), 'M', false).states.M?.stage).toBe(2);
  });

  it('never lowers the stage below 0', () => {
    expect(answer(start, 'M', false).states.M?.stage).toBe(0);
  });

  it('counts tasks and remembers when the letter was seen', () => {
    const p = answer(answer(start, 'M'), 'A');
    expect(p.taskCount).toBe(2);
    expect(p.states.M?.lastSeen).toBe(1);
    expect(p.states.A?.lastSeen).toBe(2);
  });

  it('counts misses in a row and resets them on success', () => {
    const missed = answer(answer(start, 'M', false), 'A', false);
    expect(missed.missesInRow).toBe(2);
    expect(answer(missed, 'L').missesInRow).toBe(0);
  });

  it('keeps the last three letters, newest last', () => {
    let p = start;
    for (const l of ['M', 'A', 'L', 'O'] as Letter[]) p = answer(p, l);
    expect(p.recent).toEqual(['A', 'L', 'O']);
  });

  it('does not mutate its input', () => {
    const p = withStages(start, { M: 3, A: 3, L: 3, O: 2 });
    const copy = structuredClone(p);
    answer(p, 'O');
    expect(p).toEqual(copy);
  });

  it('introduces exactly one letter once seven of ten reach stage 3', () => {
    const p = answer(withStages(start, { M: 3, A: 3, L: 3, O: 3, S: 3, I: 3, E: 2 }), 'E');
    expect(p.introduced).toEqual([...firstTen, 'U']);
  });

  it('introduces nothing with only six of ten at stage 3', () => {
    const p = answer(withStages(start, { M: 3, A: 3, L: 3, O: 3, S: 3, I: 2 }), 'I');
    expect(p.introduced).toEqual(firstTen);
  });

  it('introduces only one letter even if all letters are secure', () => {
    const p = answer(withStages(start, allTen(5)), 'M');
    expect(p.introduced).toEqual([...firstTen, 'U']);
  });

  it('afterwards looks at the ten most recently introduced letters', () => {
    const eleven: Progress = { ...start, introduced: [...firstTen, 'U'] };
    // M is no longer among the last ten.
    const old = answer(withStages(eleven, { M: 3, A: 3, L: 3, O: 3, S: 3, I: 3, E: 3 }), 'N');
    expect(old.introduced).toEqual(eleven.introduced);
    const recent = answer(withStages(eleven, { A: 3, L: 3, O: 3, S: 3, I: 3, E: 3, U: 3 }), 'N');
    expect(recent.introduced).toEqual([...eleven.introduced, 'D']);
  });

  it('never introduces inactive letters', () => {
    const active = letters.filter((l) => l !== 'U');
    const p = answer(withStages(start, allTen(3)), 'S', true, active);
    expect(p.introduced).toEqual([...firstTen, 'D']);
  });

  it('ignores inactive letters for the threshold', () => {
    const eleven: Progress = { ...start, introduced: [...firstTen, 'U'] };
    const active = letters.filter((l) => l !== 'U');
    // Seven of the ten active ones are ready, M among them; of the last ten of all only six.
    const p = answer(withStages(eleven, { M: 3, A: 3, L: 3, O: 3, S: 3, I: 3, E: 3 }), 'N', true, active);
    expect(p.introduced).toEqual([...eleven.introduced, 'D']);
  });

  it('tops up to ten active letters when introduced ones are deactivated', () => {
    const active = letters.filter((l) => l !== 'M' && l !== 'A');
    const p = answer(start, 'L', true, active);
    expect(p.introduced).toEqual([...firstTen, 'U', 'D']);
  });

  it('tops up only as far as active letters allow', () => {
    const p = answer({ ...start, introduced: ['M'] }, 'M', true, ['M', 'A', 'L']);
    expect(p.introduced).toEqual(['M', 'A', 'L']);
  });

  it('rejects an empty active list', () => {
    expect(() => answer(start, 'M', true, [])).toThrow(/active/);
  });
});
