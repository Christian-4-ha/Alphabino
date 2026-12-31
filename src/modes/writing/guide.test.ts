import { describe, expect, it } from 'vitest';
import { arrowsAlong, guideOf } from './guide';
import { modelOf } from './model';

const classes = (source: string) => [...source.matchAll(/class="(dashes[^"]*)"/g)].map(([, name]) => name);
const start = (source: string) => /<g transform="translate\((\S+) (\S+)\)"><circle/.exec(source)?.slice(1).map(Number);

describe('guideOf', () => {
  const model = modelOf(['F']);

  it('shows one start point, that of the first stroke still to come, although several begin in the same place', () => {
    const { dashes, marks: source } = guideOf(model, [false, false, false]);
    expect(classes(dashes)).toEqual(['dashes', 'dashes', 'dashes is-next']);
    expect(start(source)).toEqual([model[0]!.points[0]!.x, -70].map((n) => Math.round(n * 10) / 10));
    expect(source.match(/<circle/g)).toHaveLength(1);
  });

  it('goes on to the next one that is missing, in whatever order the others came', () => {
    const { dashes, marks: source } = guideOf(model, [true, false, true]);
    expect(classes(dashes)).toEqual(['dashes is-done', 'dashes is-done', 'dashes is-next']);
    expect(source).toContain('rotate(0)');
    expect(source).not.toContain('rotate(90)');
  });

  it('points to nothing any more at the end', () => {
    const { dashes, marks } = guideOf(model, [true, true, true]);
    expect(classes(dashes)).toEqual(Array(3).fill('dashes is-done'));
    expect(marks).toBe('');
  });
});

describe('arrowsAlong', () => {
  it('follow the direction of writing, clear of the start point', () => {
    const [stem] = modelOf(['F']);
    const arrows = arrowsAlong(stem!.points);
    expect(arrows).toHaveLength(2);
    for (const { angle, x, y } of arrows) {
      expect(angle).toBeCloseTo(90);
      expect(x).toBeCloseTo(stem!.points[0]!.x);
      expect(y).toBeGreaterThan(-70 + 12);
    }
    const round = arrowsAlong(modelOf(['o'])[0]!.points);
    expect(new Set(round.map(({ angle }) => Math.round(angle))).size).toBe(round.length);
  });

  it('never cover each other where the hand goes back on its own line', () => {
    for (const form of 'adgqubpMGe') {
      for (const { points } of modelOf([form])) {
        const all = [points[0]!, ...arrowsAlong(points)];
        all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y), form).toBeGreaterThan(11)));
      }
    }
    expect(arrowsAlong(modelOf(['a'])[0]!.points).length).toBeGreaterThan(2);
  });

  it('are not needed for a dot', () => {
    expect(arrowsAlong(modelOf(['i'])[1]!.points)).toEqual([]);
  });
});
