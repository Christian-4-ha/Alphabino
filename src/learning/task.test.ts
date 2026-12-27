import { describe, expect, it } from 'vitest';
import type { Letter, Picture } from '../content';
import { getContent } from '../content';
import { seeded } from './seeded.testkit';
import { buildTask, type CaseMode } from './task';

const { letters, pictures, soundGroups } = getContent('de');

/** The default picture of each letter. */
const standards = Object.fromEntries(
  letters.map((letter) => [letter, pictures.find((p) => p.letter === letter)!]),
) as Record<Letter, Picture>;

const letterOf = new Map(letters.map((letter) => [standards[letter].id, letter]));

function tasks(letter: Letter, count = 500, mode: CaseMode = 'mixed') {
  const random = seeded(1);
  return Array.from({ length: count }, () => buildTask(letter, standards, soundGroups, mode, random));
}

/** The letters that appear as wrong options of `letter` over many tasks. */
function wrongLetters(letter: Letter): Letter[] {
  const seen = new Set<Letter>();
  for (const task of tasks(letter)) {
    for (const option of task.options) {
      if (option.id !== task.correctId) seen.add(letterOf.get(option.id)!);
    }
  }
  return [...seen].sort();
}

describe('buildTask', () => {
  describe('options', () => {
    it.each(letters)('offers four different standard pictures, one of them right, for %s', (letter) => {
      for (const task of tasks(letter, 50)) {
        expect(task.letter).toBe(letter);
        expect(task.correctId).toBe(standards[letter].id);
        expect(new Set(task.options.map((o) => o.id)).size).toBe(4);
        expect(task.options.filter((o) => o.id === task.correctId)).toEqual([standards[letter]]);
        for (const option of task.options) expect(option).toBe(standards[letterOf.get(option.id)!]);
      }
    });

    it('puts the right picture in every position about equally often', () => {
      const counts = [0, 0, 0, 0];
      for (const task of tasks('M', 4000)) {
        counts[task.options.findIndex((o) => o.id === task.correctId)]++;
      }
      for (const count of counts) {
        expect(count).toBeGreaterThan(900);
        expect(count).toBeLessThan(1100);
      }
    });

    it('produces every order of the four pictures', () => {
      // Three fixed wrong letters remain when all others share the task's sound group.
      const group: Letter[] = letters.filter((l) => !['A', 'B', 'C'].includes(l));
      const random = seeded(2);
      const orders = new Set(
        Array.from({ length: 1000 }, () =>
          buildTask('M', standards, [group], 'upper', random).options.map((o) => o.letter).join(''),
        ),
      );
      expect(orders.size).toBe(24);
    });

    it.each([0, 0.9999999])('works at the edge of the random range (%s)', (value) => {
      const task = buildTask('A', standards, soundGroups, 'mixed', () => value);
      expect(new Set(task.options.map((o) => o.id)).size).toBe(4);
      expect(task.options).toContain(standards.A);
    });
  });

  describe('sound groups', () => {
    it('never offers F or W next to V', () => {
      expect(wrongLetters('V')).toEqual(letters.filter((l) => !['F', 'V', 'W'].includes(l)));
    });

    it.each(letters)('takes wrong pictures from all letters that do not sound like %s', (letter) => {
      const group = soundGroups.find((g) => g.includes(letter)) ?? [letter];
      expect(wrongLetters(letter)).toEqual(letters.filter((l) => !group.includes(l)));
    });

    it('allows two wrong pictures of one group', () => {
      const together = tasks('A', 2000).some((task) => {
        const offered = task.options.map((o) => o.letter);
        return offered.includes('F') && offered.includes('V');
      });
      expect(together).toBe(true);
    });
  });

  describe('display', () => {
    const display = (mode: CaseMode, value = 0) =>
      buildTask('G', standards, soundGroups, mode, () => value).display;

    it('shows the capital, the small letter or both', () => {
      expect(display('upper')).toBe('G');
      expect(display('lower')).toBe('g');
      expect(display('both')).toBe('G g');
    });

    it('picks one of the three with equal probability when mixed', () => {
      const counts: Record<string, number> = {};
      for (const task of tasks('G', 3000, 'mixed')) counts[task.display] = (counts[task.display] ?? 0) + 1;
      expect(Object.keys(counts).sort()).toEqual(['G', 'G g', 'g']);
      for (const count of Object.values(counts)) {
        expect(count).toBeGreaterThan(900);
        expect(count).toBeLessThan(1100);
      }
    });
  });

  it('accepts pictures the parents added themselves', () => {
    const own: Picture = { id: 'own-17', letter: 'O', word: 'Oma', src: 'blob:oma' };
    const task = buildTask('O', { ...standards, O: own }, soundGroups, 'upper', seeded(3));
    expect(task.correctId).toBe('own-17');
    expect(task.options).toContain(own);
  });

  it('does not mutate its inputs', () => {
    const copies = structuredClone({ standards, soundGroups });
    const keys = Object.keys(standards);
    tasks('V', 20);
    expect({ standards, soundGroups }).toEqual(copies);
    expect(Object.keys(standards)).toEqual(keys);
  });
});
