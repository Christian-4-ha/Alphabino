import { expect, it } from 'vitest';
import { seeded } from '../learning/seeded.testkit';
import { checkLetter } from './check';
import { blindly, distorted, remembered } from './childish.testkit';
import type { Ink, Level } from './childish.testkit';
import { pointsOf } from './path';

const legs = ['M4 0L30 -70', 'M30 -70L56 0'];
const barAt = (height: number, over = 0): string => {
  const half = 26 * (1 - height / 70) + over;
  return `M${30 - half} ${-height}L${30 + half} ${-height}`;
};

it('takes the bar of the A wherever children put it, but wants one', () => {
  for (const height of [14, 18, 22, 26, 30, 34, 38, 42]) {
    expect(checkLetter([...legs, barAt(height)].map(pointsOf), 'A'), `bar at ${height} of 70`).toBe('fits');
  }
  expect(checkLetter([...legs, barAt(35, 6)].map(pointsOf), 'A')).toBe('fits');
  expect(checkLetter(legs.map(pointsOf), 'A')).toBe('unfinished');
});

/** How many of 200 drawings of `ink`, by three kinds of unsteady hands, are taken for an A. */
function accepted(ink: Ink, level: Level): number[] {
  return [distorted, remembered, blindly].map((make) => {
    const random = seeded(11);
    return Array.from({ length: 200 }, () => checkLetter(make(ink, random, level), 'A')).filter((verdict) => verdict === 'fits').length;
  });
}

it('waits for the bar, however much the legs wobble', () => {
  const bare = legs.map(pointsOf);
  // Hardly begun, at the left leg.
  const begun = [...bare, pointsOf('M15 -30L21 -30')];
  expect([accepted(bare, 'light'), accepted(bare, 'medium')]).toEqual([[0, 0, 0], [0, 0, 0]]);
  for (const count of [...accepted(begun, 'light'), ...accepted(begun, 'medium')]) expect(count).toBeLessThanOrEqual(2);
  for (const ink of [bare, begun]) {
    // Half of these can hardly be read.
    for (const count of accepted(ink, 'strong')) expect(count).toBeLessThanOrEqual(4);
  }
}, 60_000);

it('takes an A with its bar at any height from unsteady hands as well', () => {
  for (const height of [14, 22, 30, 38, 42]) {
    const ink = [...legs, barAt(height)].map(pointsOf);
    for (const count of accepted(ink, 'light')) expect(count, `bar at ${height}`).toBeGreaterThanOrEqual(190);
  }
}, 60_000);
