import { expect, it } from 'vitest';
import { seeded } from '../../learning/seeded.testkit';
import { nextExercise } from './exercise';

it('multiplies two factors from 6 to 9, all of them in turn', () => {
  const random = seeded(3);
  const seen = new Set<number>();
  for (let i = 0; i < 300; i++) for (const factor of nextExercise(undefined, random)) seen.add(factor);
  expect([...seen].sort()).toEqual([6, 7, 8, 9]);
});

it('never has the same result twice in a row, so that 7 × 8 does not follow 8 × 7', () => {
  const random = seeded(5);
  let previous = nextExercise(undefined, random);
  for (let i = 0; i < 500; i++) {
    const next = nextExercise(previous, random);
    expect(next[0] * next[1]).not.toBe(previous[0] * previous[1]);
    previous = next;
  }
});
