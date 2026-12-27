import { expect, it } from 'vitest';
import { getContent } from '../../content';
import type { Progress } from '../../learning/progress';
import { groupLetters, withLetter } from './letter-lists';

const { letters } = getContent('de');
const progress: Progress = {
  states: {
    A: { stage: 4, lastSeen: 9 }, M: { stage: 5, lastSeen: 8 }, L: { stage: 3, lastSeen: 7 }, O: { stage: 0, lastSeen: 6 },
  },
  introduced: ['M', 'A', 'L', 'O', 'S'], taskCount: 9, missesInRow: 0, recent: ['A'],
};

it('puts every letter into one group, in the order of the alphabet', () => {
  const groups = groupLetters(letters, progress);
  expect(groups.secure).toEqual([{ letter: 'A', stage: 4 }, { letter: 'M', stage: 5 }]);
  expect(groups.practising).toEqual([{ letter: 'L', stage: 3 }, { letter: 'O', stage: 0 }, { letter: 'S', stage: 0 }]);
  expect(groups.waiting.map((l) => l.letter).join('')).toBe('BCDEFGHIJKNPQRTUVWXYZ');
});

it('has only waiting letters before the first task', () => {
  const groups = groupLetters(letters, undefined);
  expect([groups.secure.length, groups.practising.length, groups.waiting.length]).toEqual([0, 0, 26]);
});

it('switches letters on and off in the order of the alphabet', () => {
  expect(withLetter(['M', 'Z'], 'A', true, letters)).toEqual(['A', 'M', 'Z']);
  expect(withLetter(['A', 'M'], 'M', true, letters)).toEqual(['A', 'M']);
  expect(withLetter(['A', 'M'], 'A', false, letters)).toEqual(['M']);
});

it('keeps the last active letter', () => {
  expect(withLetter(['M'], 'M', false, letters)).toEqual(['M']);
});
