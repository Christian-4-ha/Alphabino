import { expect, it } from 'vitest';
import { getContent } from '../../content';
import { withLetter } from './letter-lists';

const { letters } = getContent('de');

it('switches letters on and off in the order of the alphabet', () => {
  expect(withLetter(['M', 'Z'], 'A', true, letters)).toEqual(['A', 'M', 'Z']);
  expect(withLetter(['A', 'M'], 'M', true, letters)).toEqual(['A', 'M']);
  expect(withLetter(['A', 'M'], 'A', false, letters)).toEqual(['M']);
});

it('keeps the last active letter', () => {
  expect(withLetter(['M'], 'M', false, letters)).toEqual(['M']);
});
