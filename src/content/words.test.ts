import { expect, it } from 'vitest';
import { beginsWith, initialOf, tidy } from './words';

it.each([
  ['Willi', 'W', true], ['willi', 'W', true], ['  Willi', 'W', true], ['Opa Willi', 'W', false],
  ['Äpfel', 'A', false], ['A\u0308pfel', 'A', false], ['Apfel', 'A', true], ['Über', 'U', false], ['', 'W', false],
] as const)('%j begins with %s: %s', (word, letter, expected) => {
  expect(beginsWith(word, letter)).toBe(expected);
});

it('takes away the spaces around a word and double ones within', () => {
  expect(tidy('  Opa   Willi ')).toBe('Opa Willi');
  expect(tidy('   ')).toBe('');
});

it.each([
  ['Opa Willi', 'O'], ['otto', 'O'], [' \u201eOtto\u201c', 'O'], ['Äpfel', 'A'], ['A\u0308pfel', 'A'], ['über', 'U'],
  ['2 Hunde', 'H'], ['ß', 'S'], ['123', undefined], ['', undefined],
])('%j seems to begin with %s', (word, expected) => {
  expect(initialOf(word)).toBe(expected);
});
