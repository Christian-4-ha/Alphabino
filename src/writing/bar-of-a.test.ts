import { expect, it } from 'vitest';
import { checkLetter } from './check';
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
