import { describe, expect, it } from 'vitest';
import type { Letter, Picture } from '../content';
import { getContent } from '../content';
import { seeded } from './seeded.testkit';
import { buildTask, type CaseMode } from './task';

const content = getContent('de');
const { letters, soundGroups } = content;

type Pictures = Record<Letter, Picture[]>;
const each = (picturesOf: (letter: Letter) => Picture[]) =>
  Object.fromEntries(letters.map((letter) => [letter, picturesOf(letter)])) as Pictures;

const builtIn = each((letter) => content.pictures.filter((p) => p.letter === letter));

const groupOf = (letter: Letter): string[] => soundGroups.find((g) => g.includes(letter)) ?? [letter];

let count = 0;
const own = (letter: Letter, word: string): Picture => ({ id: `own:${count++}`, letter, word, src: 'blob:own' });

function tasks(letter: Letter, count = 500, mode: CaseMode = 'mixed') {
  const random = seeded(1);
  return Array.from({ length: count }, () => buildTask(letter, builtIn, content, mode, random));
}

/** The letters that appear as wrong options of `letter` over many tasks. */
function wrongLetters(letter: Letter): Letter[] {
  const seen = new Set<Letter>();
  for (const task of tasks(letter)) {
    for (const option of task.options) {
      if (option.id !== task.correctId) seen.add(option.letter);
    }
  }
  return [...seen].sort();
}

describe('buildTask', () => {
  describe('options', () => {
    it.each(letters)('offers pictures of four letters, one of them right, for %s', (letter) => {
      for (const task of tasks(letter, 50)) {
        expect(task.letter).toBe(letter);
        expect(task.correctId).toBe(builtIn[letter][0].id);
        expect(new Set(task.options.map((o) => o.letter)).size).toBe(4);
        expect(task.options.filter((o) => o.id === task.correctId)).toEqual([builtIn[letter][0]]);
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
          buildTask('M', builtIn, { ...content, soundGroups: [group] }, 'upper', random).options.map((o) => o.letter).join(''),
        ),
      );
      expect(orders.size).toBe(24);
    });

    it.each([0, 0.9999999])('works at the edge of the random range (%s)', (value) => {
      const task = buildTask('A', builtIn, content, 'mixed', () => value);
      expect(new Set(task.options.map((o) => o.id)).size).toBe(4);
      expect(task.options).toContain(builtIn.A[0]);
    });
  });

  describe('sound groups', () => {
    it('never offers F or W next to V', () => {
      expect(wrongLetters('V')).toEqual(letters.filter((l) => !['F', 'V', 'W'].includes(l)));
    });

    it.each(letters)('takes wrong pictures from all letters that do not sound like %s', (letter) => {
      // For these nothing suitable is left of some letters, because of other names.
      const without = ['B', 'C', 'K', 'Q'].includes(letter) ? ['Y'] : [];
      if (['G', 'M'].includes(letter)) without.push('X');
      expect(wrongLetters(letter)).toEqual(letters.filter((l) => ![...groupOf(letter), ...without].includes(l)));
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
      buildTask('G', builtIn, content, mode, () => value).display;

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
    const oma = own('O', 'Oma');
    const task = buildTask('O', { ...builtIn, O: [oma, ...builtIn.O] }, content, 'upper', seeded(3));
    expect(task.correctId).toBe(oma.id);
    expect(task.options).toContain(oma);
  });

  describe('a second right answer', () => {
    /** Wrong options over many tasks. */
    function wrongOnes(letter: Letter, pictures: Pictures, times = 100): Picture[] {
      const random = seeded(4);
      return Array.from({ length: times }, () => {
        const task = buildTask(letter, pictures, content, 'mixed', random);
        expect(new Set(task.options.map((o) => o.id)).size).toBe(4);
        expect(new Set(task.options.map((o) => o.letter)).size).toBe(4);
        expect(task.options.filter((o) => o.letter === letter).map((o) => o.id)).toEqual([task.correctId]);
        return task.options.filter((o) => o.id !== task.correctId);
      }).flat();
    }
    const wordsOf = (pictures: Picture[]) => [...new Set(pictures.map((p) => p.word))];

    it('is not Opa Willi, filed under W, when O is asked', () => {
      const pictures = { ...builtIn, W: [own('W', 'Opa Willi'), ...builtIn.W] };
      expect(wordsOf(wrongOnes('O', pictures))).not.toContain('Opa Willi');
      expect(wordsOf(wrongOnes('O', pictures))).toContain('Wal');
      expect(wordsOf(wrongOnes('M', pictures))).toContain('Opa Willi');
      expect(buildTask('W', pictures, content, 'upper', seeded(1)).correctId).toBe(pictures.W[0].id);
    });

    // [asked, filed under, word]
    it.each([
      ['O', 'W', 'opa willi'], ['A', 'T', 'Äpfel'], ['A', 'T', 'a\u0308pfel'], ['U', 'B', 'übung'], ['O', 'E', '„Otto“'],
      // By the sound group of the letter asked.
      ['F', 'S', 'Vogel Susi'], ['K', 'T', 'Clown Tim'], ['Y', 'R', 'Jacke rot'],
    ] as [Letter, Letter, string][])('is not among the options for %s: filed under %s, %s', (asked, filed, word) => {
      expect(wordsOf(wrongOnes(asked, { ...builtIn, [filed]: [own(filed, word), ...builtIn[filed]] }))).not.toContain(word);
    });

    it.each([
      ['K', 'yak'], ['B', 'yak'], ['K', 'yoga'], ['B', 'yoga'], ['M', 'karotte'], ['K', 'hase'], ['M', 'orange'], ['A', 'orange'],
      ['R', 'seehund'], ['K', 'tasse'], ['B', 'tasse'], ['K', 'vase'], ['E', 'nuss'], ['F', 'ente'], ['A', 'gorilla'], ['W', 'uhr'],
    ] as [Letter, string][])('is not a picture with another name when %s is asked: %s, even as a standard', (asked, file) => {
      const picture = content.pictures.find((p) => p.id === `de:${file}`)!;
      const pictures = { ...builtIn, [picture.letter]: [picture, ...builtIn[picture.letter].filter((p) => p !== picture)] };
      expect(wrongOnes(asked, pictures)).not.toContain(picture);
    });

    // [word, what it seems to begin with]
    const awkward: [string, string][] = [
      ['Opa Willi', 'O'], ['oma', 'O'], ['Äpfel', 'A'], ['a\u0308rmel', 'A'], ['über uns', 'U'], ['ÖL', 'O'], ['„Karl“', 'K'],
      ['vati', 'V'], ['Yvonne', 'Y'], ['2 Hunde', 'H'], ['Émile', 'E'], ['X', 'X'], ['mia und Ben', 'M'], ['123', ''], ['😀', ''],
    ];
    const seemsLike = new Map(awkward);

    it.each(letters)('never appears next to %s, whatever parents have called their standards', (letter) => {
      for (let shift = 0; shift < awkward.length; shift++) {
        const pictures = each((l) => [own(l, awkward[(letters.indexOf(l) + shift) % awkward.length][0]), ...builtIn[l]]);
        for (const { id, word } of wrongOnes(letter, pictures, 20)) {
          const initials = id.startsWith('own:') ? [seemsLike.get(word)] : [word, ...content.otherNames[id] ?? []].map((w) => w[0]);
          for (const initial of initials) expect(groupOf(letter), word).not.toContain(initial);
        }
      }
    });

    it('takes hidden pictures rather than fewer than four', () => {
      // Everything built in is hidden, and every own word begins with O.
      const pictures = each((letter) => [own(letter, 'Opa')]);
      for (const { id } of wrongOnes('O', pictures)) expect(id).toMatch(/^de:/);
      for (const { id } of wrongOnes('M', pictures)) expect(id).toMatch(/^own:/);
    });

    it('leaves hidden pictures hidden while there are enough others', () => {
      const pictures = { ...builtIn, W: [own('W', 'Opa Willi')] };
      expect(wrongOnes('O', pictures, 500).filter((p) => p.letter === 'W')).toEqual([]);
    });
  });

  it('does not mutate its inputs', () => {
    const copies = structuredClone({ builtIn, content });
    const keys = Object.keys(builtIn);
    tasks('V', 20);
    expect({ builtIn, content }).toEqual(copies);
    expect(Object.keys(builtIn)).toEqual(keys);
  });
});
