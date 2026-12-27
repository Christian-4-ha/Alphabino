import { describe, expect, it } from 'vitest';
import type { Letter } from '../content';
import { getContent } from '../content';
import { emptyProgress, introOrder, recordAnswer, type Progress, type Stage } from './progress';

const { letters, introOrder: order } = getContent('de');
const firstSix: Letter[] = ['M', 'A', 'L', 'O', 'S', 'I'];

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
  it('introduces the first six letters', () => {
    expect(emptyProgress(order, letters)).toEqual({
      states: {},
      introduced: firstSix,
      taskCount: 0,
      missesInRow: 0,
      recent: [],
    });
  });

  it('skips inactive letters', () => {
    const active = letters.filter((l) => l !== 'A');
    expect(emptyProgress(order, active).introduced).toEqual(['M', 'L', 'O', 'S', 'I', 'E']);
  });

  it('introduces what there is when fewer than six are active', () => {
    expect(emptyProgress(order, ['A', 'M']).introduced).toEqual(['M', 'A']);
  });

  it('rejects an empty active list', () => {
    expect(() => emptyProgress(order, [])).toThrow(/active/);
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

  it('introduces exactly one letter once four of six reach stage 3', () => {
    const p = answer(withStages(start, { M: 3, A: 3, L: 3, O: 2 }), 'O');
    expect(p.introduced).toEqual([...firstSix, 'E']);
  });

  it('introduces nothing with only three of six at stage 3', () => {
    const p = answer(withStages(start, { M: 3, A: 3, L: 3 }), 'O');
    expect(p.introduced).toEqual(firstSix);
  });

  it('introduces only one letter even if all letters are secure', () => {
    const p = answer(withStages(start, { M: 5, A: 5, L: 5, O: 5, S: 5, I: 5 }), 'M');
    expect(p.introduced).toEqual([...firstSix, 'E']);
  });

  it('afterwards looks at the six most recently introduced letters', () => {
    const seven: Progress = { ...start, introduced: [...firstSix, 'E'] };
    // M is no longer among the last six (A L O S I E).
    const old = answer(withStages(seven, { M: 3, A: 3, L: 3, O: 3 }), 'S');
    expect(old.introduced).toEqual(seven.introduced);
    const recent = answer(withStages(seven, { A: 3, L: 3, O: 3, E: 3 }), 'S');
    expect(recent.introduced).toEqual([...seven.introduced, 'T']);
  });

  it('never introduces inactive letters', () => {
    const active = letters.filter((l) => l !== 'E');
    const p = answer(withStages(start, { M: 3, A: 3, L: 3, O: 3 }), 'S', true, active);
    expect(p.introduced).toEqual([...firstSix, 'T']);
  });

  it('ignores inactive letters for the threshold', () => {
    const seven: Progress = { ...start, introduced: [...firstSix, 'E'] };
    const active = letters.filter((l) => l !== 'E');
    // The last six active introduced letters are M A L O S I, four of them ready.
    // Among the last six of all introduced ones (A L O S I E) only three are.
    const p = answer(withStages(seven, { M: 3, A: 3, L: 3, O: 3 }), 'S', true, active);
    expect(p.introduced).toEqual([...seven.introduced, 'T']);
  });

  it('tops up to six active letters when introduced ones are deactivated', () => {
    const active = letters.filter((l) => l !== 'M' && l !== 'A');
    const p = answer(start, 'L', true, active);
    expect(p.introduced).toEqual([...firstSix, 'E', 'T']);
  });

  it('tops up only as far as active letters allow', () => {
    const p = answer({ ...start, introduced: ['M'] }, 'M', true, ['M', 'A', 'L']);
    expect(p.introduced).toEqual(['M', 'A', 'L']);
  });

  it('rejects an empty active list', () => {
    expect(() => answer(start, 'M', true, [])).toThrow(/active/);
  });
});
