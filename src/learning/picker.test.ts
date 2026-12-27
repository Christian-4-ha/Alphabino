import { describe, expect, it } from 'vitest';
import type { Letter } from '../content';
import { getContent } from '../content';
import { pickLetter } from './picker';
import { emptyProgress, recordAnswer, type Progress, type Stage } from './progress';

const { letters, introOrder: order } = getContent('de');

/** mulberry32: small seeded generator, so the tests never flake. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Spec = Partial<Record<Letter, [stage: Stage, lastSeen?: number]>>;

function progress(spec: Spec, rest: Partial<Progress> = {}): Progress {
  const states: Progress['states'] = {};
  for (const [letter, [stage, lastSeen = 0]] of Object.entries(spec) as [Letter, [Stage, number?]][]) {
    states[letter] = { stage, lastSeen };
  }
  return { states, introduced: Object.keys(spec) as Letter[], taskCount: 0, missesInRow: 0, recent: [], ...rest };
}

/** All letters the picker can return across the whole range of `random`. */
function possible(p: Progress, active = letters): Letter[] {
  const seen = new Set<Letter>();
  for (let i = 0; i < 1000; i++) seen.add(pickLetter(p, active, () => i / 1000));
  return [...seen].sort();
}

/** How much of the range of `random` leads to each letter. */
function shares(p: Progress): Partial<Record<Letter, number>> {
  const total = 1000;
  const result: Partial<Record<Letter, number>> = {};
  for (let i = 0; i < total; i++) {
    const letter = pickLetter(p, letters, () => (i + 0.5) / total);
    result[letter] = (result[letter] ?? 0) + 1;
  }
  return result;
}

describe('pickLetter', () => {
  describe('which letters count', () => {
    it('picks only letters that are introduced and active', () => {
      const p = progress({ M: [0], A: [0], L: [0] });
      expect(possible(p, ['M', 'L', 'Z'])).toEqual(['L', 'M']);
    });

    it('falls back to the active letters when no introduced one is active', () => {
      const p = progress({ M: [5], A: [5] });
      expect(possible(p, ['X', 'Y'])).toEqual(['X', 'Y']);
    });

    it('applies the same rules in the fallback', () => {
      const p = progress({ M: [0] }, { recent: ['X'] });
      expect(possible(p, ['X', 'Y'])).toEqual(['Y']);
    });

    it('rejects an empty active list', () => {
      expect(() => pickLetter(progress({ M: [0] }), [], () => 0)).toThrow(/active/);
    });
  });

  describe('rule 1: no immediate repeat', () => {
    it('excludes the last letter', () => {
      const p = progress({ M: [0], A: [0], L: [0] }, { recent: ['M', 'A'] });
      expect(possible(p)).toEqual(['L', 'M']);
    });

    it('repeats it when it is the only letter', () => {
      const p = progress({ M: [0] }, { recent: ['M'] });
      expect(possible(p)).toEqual(['M']);
    });
  });

  describe('rule 2: two misses in a row', () => {
    it('picks the letter with the highest stage', () => {
      const p = progress({ M: [1], A: [3], L: [2] }, { missesInRow: 2 });
      expect(possible(p)).toEqual(['A']);
    });

    it('does not apply after a single miss', () => {
      const p = progress({ M: [1], A: [3], L: [2] }, { missesInRow: 1 });
      expect(possible(p)).toEqual(['A', 'L', 'M']);
    });

    it('breaks ties with the letter unseen for longest', () => {
      const p = progress({ M: [3, 8], A: [3, 2], L: [3, 5] }, { missesInRow: 3, taskCount: 9 });
      expect(possible(p)).toEqual(['A']);
    });

    it('still does not repeat the last letter', () => {
      const p = progress({ M: [1], A: [5], L: [2] }, { missesInRow: 2, recent: ['A'] });
      expect(possible(p)).toEqual(['L']);
    });
  });

  describe('rule 3: regular success', () => {
    const base: Spec = { M: [4], A: [5], L: [0], O: [1], S: [2], I: [3] };

    it('picks a secure letter when the last three had none', () => {
      const p = progress(base, { recent: ['L', 'O', 'S'] });
      expect(possible(p)).toEqual(['A', 'M']);
    });

    it('does not apply when one of the last three was secure', () => {
      const p = progress(base, { recent: ['M', 'O', 'S'] });
      expect(possible(p)).toEqual(['A', 'I', 'L', 'M', 'O']);
    });

    it('does not apply when no letter is secure', () => {
      const p = progress({ M: [3], A: [0], L: [0], O: [0] }, { recent: ['A', 'L', 'O'] });
      expect(possible(p)).toEqual(['A', 'L', 'M']);
    });

    it('ignores inactive secure letters', () => {
      // M is secure but inactive, so it does not count as a recent success.
      const p = progress({ M: [5], A: [4], L: [0], O: [0] }, { recent: ['M', 'L', 'O'] });
      expect(possible(p, ['A', 'L', 'O'])).toEqual(['A']);
    });
  });

  describe('rule 4: weighted', () => {
    // A secure letter in `recent` keeps rule 3 quiet; Z is outside the pool, so
    // rule 1 excludes nothing.
    it('weighs by 6 - stage', () => {
      const p = progress({ M: [0], A: [3], L: [5] }, { recent: ['L', 'Z'] });
      expect(shares(p)).toEqual({ M: 600, A: 300, L: 100 });
    });

    it('adds one per 20 tasks unseen', () => {
      // M: 1 + 2 (40 tasks), A: 1 + 0 (19 tasks).
      const p = progress({ M: [5, 60], A: [5, 81] }, { taskCount: 100, recent: ['M', 'Z'] });
      expect(shares(p)).toEqual({ M: 750, A: 250 });
    });

    it('caps the addition at 5', () => {
      // M: 1 + 5, A: 6 + 0.
      const p = progress({ M: [5, 0], A: [0, 1000] }, { taskCount: 1000, recent: ['M', 'Z'] });
      expect(shares(p)).toEqual({ M: 500, A: 500 });
    });

    it('treats an introduced letter without state as stage 0', () => {
      const p = progress({ A: [5] }, { introduced: ['M', 'A'], recent: ['A', 'Z'] });
      expect(shares(p)).toEqual({ M: 857, A: 143 });
    });
  });

  it('does not mutate its inputs', () => {
    const p = progress({ M: [4], A: [1], L: [0] }, { recent: ['A'], missesInRow: 2 });
    const copy = structuredClone(p);
    const active: Letter[] = ['L', 'A', 'M'];
    pickLetter(p, active, () => 0.5);
    expect(p).toEqual(copy);
    expect(active).toEqual(['L', 'A', 'M']);
  });
});

describe('simulation over 1000 tasks', () => {
  const isSecure = (p: Progress, l: Letter) => (p.states[l]?.stage ?? 0) >= 4;

  it.each([1, 2, 3, 4, 5])('keeps its promises while a child learns (seed %i)', (seed) => {
    const random = seeded(seed);
    // Some letters are easy for this child, some are hard.
    const chance = (l: Letter) => (letters.indexOf(l) % 3 === 0 ? 0.2 : 0.85);
    let p = emptyProgress(order, letters);
    let checkedWindows = 0;
    let frustrations = 0;

    for (let task = 0; task < 1000; task++) {
      const letter = pickLetter(p, letters, random);
      expect(letter, `repeat at task ${task}`).not.toBe(p.recent.at(-1));

      // Stages as they are now, after all previous answers.
      if (p.missesInRow >= 2) {
        frustrations++;
      } else if (p.recent.length === 3 && p.introduced.some((l) => isSecure(p, l))) {
        checkedWindows++;
        const window = [...p.recent, letter];
        expect(window.some((l) => isSecure(p, l)), `window at task ${task}: ${window}`).toBe(true);
      }

      p = recordAnswer(p, letter, random() < chance(letter), order, letters);
    }

    expect(p.taskCount).toBe(1000);
    expect(checkedWindows).toBeGreaterThan(500);
    expect(frustrations).toBeGreaterThan(0);
    expect(p.introduced.length).toBeGreaterThan(6);
  });

  it.each([1, 2, 3, 4, 5])('shows new letters far more often than secure ones (seed %i)', (seed) => {
    const random = seeded(seed);
    const unsure = order.slice(0, 6);
    const secure = order.slice(6, 12);
    // Stages are held fixed: only the time a letter was last seen moves on.
    const spec: Spec = {};
    for (const l of unsure) spec[l] = [0];
    for (const l of secure) spec[l] = [5];
    let p = progress(spec);
    let unsurePicks = 0;
    let securePicks = 0;

    for (let task = 0; task < 1000; task++) {
      const letter = pickLetter(p, letters, random);
      if (unsure.includes(letter)) unsurePicks++;
      else securePicks++;
      const next = recordAnswer(p, letter, true, order, unsure.concat(secure));
      p = {
        ...p,
        taskCount: next.taskCount,
        recent: next.recent,
        states: { ...p.states, [letter]: { stage: p.states[letter]!.stage, lastSeen: next.taskCount } },
      };
    }

    expect(unsurePicks).toBeGreaterThan(securePicks * 1.3);
  });
});
