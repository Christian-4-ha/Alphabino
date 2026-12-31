import { describe, expect, it } from 'vitest';
import type { Letter } from '../content';
import { getContent } from '../content';
import type { CaseMode } from './case-mode';
import { pickTask } from './picker';
import { emptyProgress, recordAnswer, type Progress, type Stage } from './progress';
import { seeded } from './seeded.testkit';
import { learnt, readyWays } from './ways';
import type { Ways } from './ways';

const { letters, introOrder: order } = getContent('de');

/** The statistics in which these letters are known. */
const known = (...all: Letter[]): Pick<Progress, 'statistics'> => ({
  statistics: { days: {}, streaks: Object.fromEntries(all.map((l) => [l, { right: 5, days: ['2026-12-30', '2026-12-31'] }])) },
});

type Spec = Partial<Record<Letter, [stage: Stage, lastSeen?: number]>>;

function progress(spec: Spec, rest: Partial<Progress> = {}): Progress {
  const states: Progress['states'] = {};
  for (const [letter, [stage, lastSeen = 0]] of Object.entries(spec) as [Letter, [Stage, number?]][]) {
    states[letter] = { stage, lastSeen };
  }
  return { states, introduced: Object.keys(spec) as Letter[], taskCount: 0, missesInRow: 0, recent: [], ...rest };
}

/** The letter picked for a child that knows only one way of writing. */
const pickLetter = (p: Progress, active: Letter[], random: () => number): Letter => pickTask({ both: p }, ['both'], active, random).letter;

/** All letters the picker can return across the whole range of `random`. */
function possible(p: Progress, active = letters): Letter[] {
  const seen = new Set<Letter>();
  for (let i = 0; i < 1000; i++) seen.add(pickLetter(p, active, () => i / 1000));
  return [...seen].sort();
}

/** How much of the range of `random` leads to each letter. */
function shares(p: Progress, total = 1000): Partial<Record<Letter, number>> {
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

  describe('rule 1: three other letters in between', () => {
    it('excludes the last three letters', () => {
      const p = progress({ M: [0], A: [0], L: [0], O: [0], S: [0] }, { recent: ['M', 'A', 'L'] });
      expect(possible(p)).toEqual(['O', 'S']);
    });

    it.each<[string, Letter[], Letter[], Letter[]]>([
      ['five', ['M', 'A', 'L', 'O', 'S'], ['M', 'A', 'L'], ['O', 'S']],
      ['four', ['M', 'A', 'L', 'O'], ['M', 'A', 'L'], ['M', 'O']],
      ['three', ['M', 'A', 'L'], ['L', 'M', 'A'], ['L', 'M']],
      ['two', ['M', 'A'], ['M', 'A', 'M'], ['A']],
      ['one', ['M'], ['M', 'M', 'M'], ['M']],
    ])('leaves fewer between when only %s are active, so that the order is not fixed', (_name, active, recent, expected) => {
      expect(possible(progress({ M: [0], A: [0], L: [0], O: [0], S: [0] }, { recent }), active)).toEqual(expected);
    });

    it.each([3, 4, 5, 10])('brings %d letters in no fixed order, whether the child is right or wrong', (count) => {
      const active = order.slice(0, count);
      for (const chance of [0, 0.5, 1]) {
        const random = seeded(3);
        let p = emptyProgress(order, active);
        const asked = Array.from({ length: 300 }, () => {
          const letter = pickLetter(p, active, random);
          p = recordAnswer(p, letter, random() < chance, order, active);
          return letter;
        });
        // After each letter, several others follow at one time or another.
        for (const letter of active) {
          const followers = new Set(asked.filter((_, i) => i > 100 && asked[i - 1] === letter));
          expect(followers.size, `after ${letter}, right: ${chance}`).toBeGreaterThanOrEqual(2);
          expect(asked.slice(100)).toContain(letter);
        }
      }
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

    it('takes any of several equally safe letters, so that even now the order is not fixed', () => {
      const p = progress({ M: [3, 8], A: [3, 2], L: [2, 5] }, { missesInRow: 3, taskCount: 9 });
      expect(possible(p)).toEqual(['A', 'M']);
    });

    it('still does not repeat the last letter', () => {
      const p = progress({ M: [1], A: [5], L: [2] }, { missesInRow: 2, recent: ['A'] });
      expect(possible(p)).toEqual(['L']);
    });

    it('leaves three letters in between all the same', () => {
      const p = progress({ M: [1], A: [5], L: [2], O: [4], S: [0] }, { missesInRow: 2, recent: ['A', 'O', 'S'] });
      expect(possible(p)).toEqual(['L']);
    });

    it('prefers a known letter, even though it is rare otherwise', () => {
      const p = progress({ M: [5, 1], A: [5, 8], L: [2] }, { missesInRow: 2, taskCount: 9, ...known('A') });
      expect(possible(p)).toEqual(['A']);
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
      expect(possible(p)).toEqual(['A', 'I', 'L']);
    });

    it('does not apply when no letter is secure', () => {
      const p = progress({ M: [3], A: [0], L: [0], O: [0], S: [1] }, { recent: ['A', 'L', 'O'] });
      expect(possible(p)).toEqual(['M', 'S']);
    });

    it('ignores inactive secure letters', () => {
      // M is secure but inactive, so it does not count as a recent success.
      const p = progress({ M: [5], A: [4], L: [0], O: [0], S: [0] }, { recent: ['M', 'L', 'O'] });
      expect(possible(p, ['A', 'L', 'O', 'S'])).toEqual(['A']);
    });

    it('forces no known letter, whether there are other secure ones or not', () => {
      const both = progress({ M: [4], A: [5], L: [0] }, { recent: ['L'], ...known('A') });
      expect(possible(both)).toEqual(['M']);
      const alone = progress({ M: [0], A: [5], L: [0], O: [0] }, { recent: ['L'], ...known('A') });
      // M and O: 6 each, A: 1 / 4.
      expect(shares(alone, 49)).toEqual({ M: 24, O: 24, A: 1 });
    });
  });

  describe('rule 4: weighted', () => {
    // S is secure and was asked just now, which keeps rule 3 quiet.
    it('weighs by 6 - stage', () => {
      const p = progress({ M: [0], A: [3], L: [5], S: [5] }, { recent: ['S'] });
      expect(shares(p)).toEqual({ M: 600, A: 300, L: 100 });
    });

    it('adds one per 20 tasks unseen', () => {
      // M: 1 + 2 (40 tasks), A: 1 + 0 (19 tasks).
      const p = progress({ M: [5, 60], A: [5, 81], S: [5] }, { taskCount: 100, recent: ['S'] });
      expect(shares(p)).toEqual({ M: 750, A: 250 });
    });

    it('caps the addition at 5', () => {
      // M: 1 + 5, A: 6 + 0.
      const p = progress({ M: [5, 0], A: [0, 1000], S: [5] }, { taskCount: 1000, recent: ['S'] });
      expect(shares(p)).toEqual({ M: 500, A: 500 });
    });

    it('treats an introduced letter without state as stage 0', () => {
      const p = progress({ A: [5], S: [5] }, { introduced: ['M', 'A', 'S'], recent: ['S'] });
      expect(shares(p)).toEqual({ M: 857, A: 143 });
    });

    it('asks known letters only rarely, but refreshes them after a while', () => {
      // M: 6, A: 1 / 4.
      const p = progress({ M: [0, 100], A: [5, 100], S: [5] }, { taskCount: 100, recent: ['S'], ...known('A') });
      expect(shares(p, 25)).toEqual({ M: 24, A: 1 });
      // M: 6, A: 6 / 4.
      const later = progress({ M: [0, 200], A: [5, 100], S: [5] }, { taskCount: 200, recent: ['S'], ...known('A') });
      expect(shares(later, 5)).toEqual({ M: 4, A: 1 });
    });
  });

  describe('several ways of writing', () => {
    /** Every "letter way" the picker can return. */
    function tasks(ways: Ways, offered: CaseMode[], active = letters): string[] {
      const seen = new Set<string>();
      for (let i = 0; i < 1000; i++) {
        const { letter, way } = pickTask(ways, offered, active, () => i / 1000);
        seen.add(`${letter} ${way}`);
      }
      return [...seen].sort();
    }

    it('takes only what is offered, each by its own progress', () => {
      const ways = { upper: progress({ M: [0], A: [0] }), lower: progress({ L: [0] }), both: progress({ O: [0] }) };
      expect(tasks(ways, ['upper'])).toEqual(['A upper', 'M upper']);
      expect(tasks(ways, ['upper', 'lower'])).toEqual(['A upper', 'L lower', 'M upper']);
    });

    it('keeps three letters in between, whatever way of writing they were asked in', () => {
      const spec: Spec = { M: [0], A: [0], L: [0], O: [0], S: [0] };
      const newest = progress(spec, { recent: ['M', 'A', 'L'], latest: { turn: 9, ways: ['upper', 'both', 'lower'] } });
      const ways = { upper: progress(spec, { recent: ['O'], latest: { turn: 7, ways: ['upper'] } }), lower: newest };
      expect(tasks(ways, ['upper'])).toEqual(['O upper', 'S upper']);
      expect(tasks(ways, ['upper', 'lower'])).toEqual(['O lower', 'O upper', 'S lower', 'S upper']);
    });

    it('counts misses in a row across them, and takes the safest letter of all offered', () => {
      const ways = {
        upper: progress({ M: [1], A: [4] }),
        lower: progress({ M: [5], A: [0] }),
        both: progress({ A: [0] }, { missesInRow: 2, latest: { turn: 3, ways: ['both'] } }),
      };
      expect(tasks(ways, ['upper'])).toEqual(['A upper']);
      expect(tasks(ways, ['upper', 'lower'])).toEqual(['M lower']);
    });

    it('sees a success in the way of writing in which the letter was asked', () => {
      const upper = progress({ M: [5], A: [4], L: [0], O: [0] });
      const lower = (way: CaseMode) => progress({ M: [0], L: [0], O: [0] }, { recent: ['M'], latest: { turn: 5, ways: [way] } });
      // M was secure as a capital letter: no need for another success.
      expect(tasks({ upper, lower: lower('upper') }, ['upper', 'lower'])).toEqual(['A upper', 'L lower', 'L upper', 'O lower', 'O upper']);
      // As a small one it was not.
      expect(tasks({ upper, lower: lower('lower') }, ['upper', 'lower'])).toEqual(['A upper']);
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
      expect(p.recent, `repeat at task ${task}`).not.toContain(letter);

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
    expect(p.introduced.length).toBeGreaterThan(10);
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

describe('a child that plays', () => {
  const course = { order, active: letters };
  /** Plays `count` tasks, 40 a day; right with `chance`. */
  function play(offered: CaseMode[], count: number, chance: number, seed: number, ways: Ways = {}) {
    const random = seeded(seed);
    let now = readyWays(ways, course);
    const asked: { letter: Letter; way: CaseMode }[] = [];
    for (let i = 0; i < count; i++) {
      const task = pickTask(now, offered, letters, random);
      asked.push(task);
      const day = `2026-01-${String(1 + Math.floor(i / 40)).padStart(2, '0')}`;
      now = readyWays(learnt(now, { ...task, isRight: random() < chance, day }, course), course);
    }
    return { asked, ways: now };
  }
  const seeds = [1, 2, 3, 4, 5];

  it.each([1, 0.9, 0.7])('sees many letters and none again within three tasks (right: %d)', (chance) => {
    for (const offered of [['both'], ['upper', 'lower']] as CaseMode[][]) {
      const distinct = seeds.flatMap((seed) => {
        const all = play(offered, 60, chance, seed).asked.map((t) => t.letter);
        all.forEach((letter, i) => expect(all.slice(Math.max(0, i - 3), i)).not.toContain(letter));
        return [0, 20, 40].map((from) => new Set(all.slice(from, from + 20)).size);
      });
      expect(Math.min(...distinct)).toBeGreaterThanOrEqual(8);
      expect(distinct.reduce((a, b) => a + b) / distinct.length).toBeGreaterThan(9);
    }
  });

  describe('with letters that have a star', () => {
    /** How often a letter with a star comes up, compared with the other ones. Nobody learns or forgets anything meanwhile. */
    function starShare(stars: number, secure: number, count: number): number {
      const random = seeded(count + 10 * stars + secure);
      const letterOf = order.slice(0, count);
      const spec: Spec = Object.fromEntries(letterOf.map((l, i) => [l, [i < stars ? 5 : i < stars + secure ? 4 : i % 4]]));
      let p = progress(spec, known(...letterOf.slice(0, stars)));
      const asked = new Map<Letter, number>();
      for (let i = 0; i < 4000; i++) {
        const letter = pickLetter(p, letterOf, random);
        asked.set(letter, (asked.get(letter) ?? 0) + 1);
        const next = recordAnswer(p, letter, true, letterOf, letterOf);
        p = { ...next, states: { ...p.states, [letter]: { stage: p.states[letter]!.stage, lastSeen: next.taskCount } } };
      }
      const per = (some: Letter[]) => some.reduce((sum, l) => sum + (asked.get(l) ?? 0), 0) / some.length;
      expect(per(letterOf.slice(0, stars))).toBeGreaterThan(0);
      return per(letterOf.slice(0, stars)) / per(letterOf.slice(stars));
    }

    it.each([1, 2, 3])('gets each of %d at most half as often as another one', (stars) => {
      for (const secure of [0, 1, 2, 4]) {
        for (const count of [10, 11, 15]) expect(starShare(stars, secure, count), `${secure} secure, ${count} letters`).toBeLessThanOrEqual(0.5);
      }
    });
  });

  it.each(seeds)('gets both forms in turn when they are mixed (seed %i)', (seed) => {
    const { asked } = play(['upper', 'lower'], 200, 0.85, seed);
    const upper = asked.filter((t) => t.way === 'upper').length;
    expect(upper).toBeGreaterThan(60);
    expect(upper).toBeLessThan(140);
  });

  it('that knows all letters still gets varied tasks', () => {
    const all: Ways = { both: { ...progress(Object.fromEntries(letters.map((l) => [l, [5]]))), ...known(...letters) } };
    for (const seed of seeds) {
      const { asked } = play(['both'], 100, 1, seed, all);
      expect(new Set(asked.slice(0, 20).map((t) => t.letter)).size).toBeGreaterThanOrEqual(12);
      expect(new Set(asked.map((t) => t.letter)).size).toBeGreaterThanOrEqual(25);
    }
  });

  it('that knows all but two still gets varied tasks', () => {
    const spec: Spec = Object.fromEntries(letters.map((l) => [l, ['X', 'Y'].includes(l) ? [1] : [5]]));
    const knownOnes = letters.filter((l) => !['X', 'Y'].includes(l));
    for (const seed of seeds) {
      const { asked } = play(['both'], 60, 0.9, seed, { both: { ...progress(spec), ...known(...knownOnes) } });
      expect(new Set(asked.slice(0, 20).map((t) => t.letter)).size).toBeGreaterThanOrEqual(10);
      expect(new Set(asked.map((t) => t.letter)).size).toBeGreaterThanOrEqual(18);
    }
  });

  it('that knows half of them gets the others far more often', () => {
    const half = order.slice(0, 13);
    const spec: Spec = Object.fromEntries(letters.map((l) => [l, half.includes(l) ? [5] : [2]]));
    for (const seed of seeds) {
      const { asked } = play(['both'], 60, 0.8, seed, { both: { ...progress(spec), introduced: letters, ...known(...half) } });
      expect(asked.filter((t) => half.includes(t.letter)).length).toBeLessThan(22);
    }
  });
});
