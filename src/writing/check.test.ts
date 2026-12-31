import { describe, expect, it } from 'vitest';
import { getContent } from '../content';
import { seeded } from '../learning/seeded.testkit';
import { checkLetter, checkPair, checkTraced } from './check';
import { blindly, distorted, plain, remembered, scribble } from './childish.testkit';
import type { Ink } from './childish.testkit';
import type { Point } from './path';
import { pointsOf } from './path';
import { FORMS, shapeOf } from './shapes';

const { letters } = getContent('de');
const ink = (form: string): Ink => shapeOf(form).strokes.map(({ points }) => [...points]);
const at = (strokes: Ink, dx: number, dy = 0, scale = 1): Ink => strokes.map((stroke) => stroke.map(({ x, y }) => ({ x: x * scale + dx, y: y * scale + dy })));
const line = (path: string): Point[] => pointsOf(path);

describe('checking a letter', () => {
  it('knows every shape again', () => {
    for (const form of FORMS) expect(checkLetter(ink(form), form), form).toBe('fits');
  });

  it('is not finished with nothing, a touch or a very small line', () => {
    expect(checkLetter([], 'A')).toBe('unfinished');
    expect(checkLetter([[{ x: 3, y: 3 }]], 'A')).toBe('unfinished');
    expect(checkLetter([[]], 'i')).toBe('unfinished');
    expect(checkLetter([line('M0 -10L0 0')], 'I')).toBe('unfinished');
  });

  it('waits for the rest of a letter that looks like another one so far', () => {
    const begun: [form: string, strokes: Ink][] = [
      ['B', ink('P')], ['R', ink('P')], ['E', ink('F')], ['E', ink('L')], ['F', ink('I').slice(0, 1)], ['Q', ink('O')], ['G', ink('C')],
      ['O', ink('C')], ['H', ink('I').slice(0, 1)], ['K', ink('I').slice(0, 1)], ['X', [line('M11 -70L56 -1')]], ['M', ink('N')], ['W', ink('V')],
      ['N', ink('V')], ['Y', ink('V')], ['A', ink('A').slice(0, 2)], ['T', ink('I').slice(0, 1)], ['d', ink('c')], ['a', ink('c')], ['o', ink('c')],
      ['g', ink('a').slice(0, 1).map((stroke) => stroke.slice(0, 45))], ['q', ink('c')], ['b', ink('l')], ['p', ink('i').slice(0, 1)], ['h', ink('l')],
      ['m', ink('n')], ['n', ink('i').slice(0, 1)], ['i', ink('i').slice(0, 1)], ['j', ink('j').slice(0, 1)], ['t', ink('l')], ['f', ink('f').slice(0, 1)],
      ['w', ink('v')], ['y', ink('v')], ['k', ink('l')], ['e', ink('c')],
    ];
    for (const [form, strokes] of begun) expect(checkLetter(strokes, form), `${form} begun`).not.toBe('fits');
    expect(checkLetter(ink('P'), 'R')).toBe('unfinished');
    expect(checkLetter(ink('E').slice(0, 3), 'E')).toBe('unfinished');
  });

  it('waits for the stem after a ring, however angular that is', () => {
    const ring = [line('M2 -49L45 -49L46 -2L1 0L0 -45')];
    for (const form of 'abdgpq') expect(checkLetter(ring, form), form).not.toBe('fits');
    expect(checkLetter([line('M12 -49L36 -49L46 -36L46 -12L34 0L10 0L0 -14L0 -36L10 -47')], 'o')).toBe('fits');
    expect(checkLetter([...ink('o'), line('M46 -54L47 0')], 'a')).toBe('fits');
  });

  it('does not take a line with a bit at its side for a plain one', () => {
    const line76 = line('M15 -76L15 0');
    expect(checkLetter([line76, line('M15 -50L33 -50')], 'l')).not.toBe('fits');
    expect(checkLetter([line76, line('M13 -76L17 -70')], 'l')).toBe('fits');
  });

  it('refuses another letter', () => {
    expect(checkLetter(ink('A'), 'B')).toBe('no');
    expect(checkLetter(ink('E'), 'F')).toBe('no');
    expect(checkLetter(ink('b'), 'd')).toBe('no');
    expect(checkLetter(ink('m'), 'n')).toBe('no');
    // Much like a T, and nothing else is more like it.
    expect(checkLetter([...ink('T'), line('M30 -12L70 -12')], 'T')).not.toBe('fits');
  });

  it('takes a capital for a small letter and the other way round for what it is', () => {
    expect(checkLetter(ink('A'), 'a')).toBe('otherCase');
    expect(checkLetter(ink('r'), 'R')).toBe('otherCase');
    for (const letter of 'COSVWXZKPUY') {
      expect(checkLetter(ink(letter), letter.toLowerCase()), letter).toBe('otherCase');
      expect(checkLetter(ink(letter.toLowerCase()), letter), letter.toLowerCase()).toBe('otherCase');
    }
  });

  it('is patient about the size', () => {
    expect(checkLetter(at(ink('c'), 0, 0, 1.25), 'c')).toBe('fits');
    expect(checkLetter(at(ink('C'), 0, 0, 0.8), 'C')).toBe('fits');
    expect(checkLetter(at(ink('A'), 20, 30, 0.5), 'A')).toBe('fits');
    expect(checkLetter(at(ink('m'), -30, -20, 1.8), 'm')).toBe('fits');
  });

  it('takes the forms that schools teach', () => {
    expect(checkLetter([line('M0 -70L0 0')], 'I')).toBe('fits');
    expect(checkLetter([line('M0 -76L0 0')], 'l')).toBe('fits');
    // In one go, starting and ending at the bottom.
    expect(checkLetter([line('M2 0L0 -68L20 -70L38 -60L36 -46L6 -36L44 -30L46 -10L30 0L6 0')], 'B')).toBe('fits');
    // A zigzag, with legs far apart.
    expect(checkLetter([line('M0 0L22 -70L38 -16L56 -70L78 0')], 'M')).toBe('fits');
    // The bar on top does not quite touch and yet is no dot.
    expect(checkLetter([line('M10 -76L37 -75'), line('M25 -68L25 0'), line('M8 0L40 0')], 'I')).toBe('fits');
    expect(checkLetter([...ink('Z'), line('M14 -35L45 -35')], 'Z')).toBe('fits');
  });

  it('wants the dot of the i, but not to be exactly in place, and minds no other', () => {
    const [stem] = ink('i') as [Point[]];
    expect(checkLetter([stem, line('M25 -62L28 -60')], 'i')).toBe('fits');
    // Painted as a little ring, and before the rest.
    expect(checkLetter([line('M12 -66C12 -74 22 -74 22 -66C22 -60 12 -60 12 -66'), stem], 'i')).toBe('fits');
    expect(checkLetter([stem, [{ x: 16, y: 10 }]], 'i')).not.toBe('fits');
    expect(checkLetter(ink('i'), 'l')).not.toBe('fits');
    expect(checkLetter([...ink('H'), [{ x: 90, y: 10 }]], 'H')).toBe('fits');
  });

  it('is not impressed by going over a letter twice, but by filling the field', () => {
    expect(checkLetter([...ink('S'), ...at(ink('S'), 2, -1)], 'S')).toBe('fits');
    const zigzag = Array.from({ length: 30 }, (_, i) => ({ x: i % 2 ? 70 : 0, y: -75 + 2.6 * i }));
    const spiral = Array.from({ length: 160 }, (_, i) => ({ x: 25 + (25 - i / 10) * Math.cos(i / 5), y: -35 + (34 - i / 8) * Math.sin(i / 5) }));
    const few = Array.from({ length: 90 }, (_, i) => ({ x: 25 + (25 - i / 6) * Math.cos(i / 5), y: -14 + (36 - i / 5) * Math.sin(i / 5) }));
    for (const form of FORMS) for (const scrawl of [zigzag, spiral, few]) expect(checkLetter([scrawl], form), form).not.toBe('fits');
    const rounds = Array.from({ length: 80 }, (_, i) => ({ x: 30 + (23 + i / 40) * Math.cos(i / 5), y: -35 + 34 * Math.sin(i / 5) }));
    expect(checkLetter([rounds], 'O')).toBe('fits');
    expect(checkLetter([rounds], 'g')).not.toBe('fits');
  });

  it('leaves the strokes alone and always says the same', () => {
    const strokes = ink('a');
    const before = structuredClone(strokes);
    expect(checkLetter(strokes, 'a')).toBe(checkLetter(strokes, 'a'));
    expect(strokes).toEqual(before);
  });
});

describe('unsteady hands', () => {
  it('are understood, and another letter is not taken for the right one', () => {
    const random = seeded(2026);
    let [right, wrong, other] = [0, 0, 0];
    const ways = [distorted, remembered, blindly];
    for (const [round, way] of ways.entries()) {
      for (const [i, form] of FORMS.entries()) {
        const strokes = way(plain(form, random), random, 'medium');
        if (checkLetter(strokes, form) === 'fits') right++;
        // A few others each time; scripts/measure-writing.mjs takes all of them.
        for (let step = 1; step <= 5; step++) {
          const expected = FORMS[(i + step * 7 + round * 11) % FORMS.length]!;
          if (expected.toLowerCase() === form.toLowerCase() || 'Il'.includes(expected) && 'Il'.includes(form)) continue;
          other++;
          if (checkLetter(strokes, expected) === 'fits') wrong++;
        }
      }
    }
    expect(right / (ways.length * FORMS.length)).toBeGreaterThan(0.95);
    expect(wrong / other).toBeLessThan(0.01);
  });

  it('do not write letters by scribbling', () => {
    const random = seeded(2026);
    let taken = 0;
    for (let i = 0; i < 100; i++) if (checkLetter(scribble(random), FORMS[i % FORMS.length]!) === 'fits') taken++;
    expect(taken).toBeLessThanOrEqual(2);
  });
});

describe('checking a capital and a small letter side by side', () => {
  const pair = (letter: string): Ink => [...ink(letter), ...at(ink(letter.toLowerCase()), 110)];

  it('finds both for every letter', () => {
    for (const letter of letters) expect(checkPair(pair(letter), letter), letter).toEqual({ verdict: 'fits', found: ['upper', 'lower'] });
  });

  it('does not mind which one is written first or stands on the left, nor strokes in turns', () => {
    expect(checkPair([...ink('a'), ...at(ink('A'), 70)], 'A').verdict).toBe('fits');
    expect(checkPair([...at(ink('a'), 100), ...ink('A')], 'A').verdict).toBe('fits');
    const [stem, ...rest] = ink('B');
    expect(checkPair([stem!, ...at(ink('b'), 100), ...rest], 'B').verdict).toBe('fits');
  });

  it('is not finished with one of them, and says which', () => {
    expect(checkPair([], 'A')).toEqual({ verdict: 'unfinished', found: [] });
    expect(checkPair(ink('A'), 'A')).toEqual({ verdict: 'unfinished', found: ['upper'] });
    expect(checkPair(at(ink('g'), 90), 'G')).toEqual({ verdict: 'unfinished', found: ['lower'] });
    expect(checkPair([...ink('D'), ...at(ink('c'), 110)], 'D')).toEqual({ verdict: 'unfinished', found: ['upper'] });
    for (const letter of letters) expect(checkPair(ink(letter), letter).verdict, letter).not.toBe('fits');
  });

  it('wants the capital to be the larger one', () => {
    expect(checkPair([...ink('o'), ...at(ink('o'), 90)], 'O').verdict).not.toBe('fits');
    expect(checkPair([...ink('p'), ...at(ink('p'), 90)], 'P').verdict).not.toBe('fits');
    expect(checkPair([...at(ink('O'), 0, 0, 0.75), ...at(ink('o'), 90, 0, 0.75)], 'O').verdict).toBe('fits');
  });

  it('refuses other letters', () => {
    expect(checkPair([...ink('A'), ...at(ink('b'), 110)], 'M').verdict).toBe('no');
  });
});

describe('checking a traced letter', () => {
  const dashed = (form: string): Ink => at(ink(form), 40);

  it('is satisfied with a wobbly line near the dashes, in any order and direction', () => {
    const random = seeded(7);
    for (const form of FORMS) {
      const wobbly = dashed(form).reverse().map((stroke) => stroke.map(({ x, y }) => ({ x: x + 2 * random() - 1 + 5 * Math.sin(y / 12), y: y + 2 * random() - 1 + 3 * Math.sin(x / 12) })).reverse());
      expect(checkTraced(wobbly, dashed(form)), form).toBe('fits');
    }
  });

  it('allows for everything being a little beside the dashes', () => {
    for (const form of 'EKSaq') expect(checkTraced(at(dashed(form), 10, 9), dashed(form)), form).toBe('fits');
    expect(checkTraced(at(dashed('E'), 35), dashed('E'))).not.toBe('fits');
  });

  it('wants every part', () => {
    for (const form of FORMS) {
      const strokes = dashed(form);
      expect(checkTraced([], strokes), form).toBe('unfinished');
      if (strokes.length > 1) for (const without of strokes) expect(checkTraced(strokes.filter((stroke) => stroke !== without), strokes), form).toBe('unfinished');
      const half = strokes.map((stroke) => stroke.slice(0, Math.ceil(stroke.length * 0.6)));
      if (form !== 'i') expect(checkTraced(half, strokes), form).toBe('unfinished');
    }
  });

  it('does not take scribbling over everything for tracing', () => {
    const zigzag = Array.from({ length: 60 }, (_, i) => ({ x: i % 2 ? 110 : 35, y: -75 + 1.3 * i }));
    for (const form of FORMS) expect(checkTraced([zigzag], dashed(form)), form).toBe('no');
    expect(checkTraced([...dashed('F'), ...at(ink('T'), 150)], dashed('F'))).toBe('no');
  });

  it('works for two letters at once', () => {
    const both = [...dashed('G'), ...at(ink('g'), 130)];
    expect(checkTraced(both, both)).toBe('fits');
    expect(checkTraced(dashed('G'), both)).toBe('unfinished');
    expect(checkTraced(distorted(both, seeded(3), 'light'), both)).toBe('fits');
  });
});
