import { describe, expect, it, vi } from 'vitest';
import { getContent } from '../content';
import { seeded } from '../learning/seeded.testkit';
import { checkLetter, checkPair, checkTraced, tracedLines } from './check';
import * as comparing from './compare';
import { blindly, distorted, plain, remembered, scribble } from './childish.testkit';
import type { Ink } from './childish.testkit';
import { HANDWRITTEN, written } from './handwritten.testkit';
import type { Point } from './path';
import { pointsOf } from './path';
import { alternativesOf, FORMS, shapeOf } from './shapes';

const { letters } = getContent('de');
const ink = (form: string): Ink => shapeOf(form).strokes.map(({ points }) => [...points]);
const at = (strokes: Ink, dx: number, dy = 0, scale = 1): Ink => strokes.map((stroke) => stroke.map(({ x, y }) => ({ x: x * scale + dx, y: y * scale + dy })));
const line = (path: string): Point[] => pointsOf(path);
const mirrored = (strokes: Ink): Ink => strokes.map((stroke) => stroke.map(({ x, y }) => ({ x: 60 - x, y })));
/** Where the hand has touched the screen, `size` wide. */
const smear = (x: number, y: number, size = 12): Point[] => [{ x, y }, { x: x + size / 2, y: y + size / 3 }, { x: x + size, y: y + size / 2 }];
const rightOf = (strokes: Ink): number => Math.max(...strokes.flat().map(({ x }) => x));
/** Everything a drawing is taken for. */
const readAs = (strokes: Ink): string => FORMS.filter((form) => checkLetter(strokes, form) === 'fits').join('');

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

  it('waits for the second half of the last line', () => {
    for (const form of 'NXhkx') {
      const [strokes] = HANDWRITTEN.filter((one) => one.form === form).map((one) => one.strokes);
      const last = strokes!.at(-1)!;
      const [from, to] = [last[0]!, last.at(-1)!];
      const half = form === 'h' ? last.slice(0, Math.ceil(last.length * 0.5)) : form === 'k' ? last.slice(0, 2) : [from, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }];
      expect(checkLetter([...strokes!.slice(0, -1), half], form), form).toBe('unfinished');
    }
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

  it('wants a plain line to be as high as a letter and more or less upright', () => {
    const leaning = (height: number, aside: number): Ink => [line(`M20 0L${20 + aside} ${-height}`)];
    for (const form of 'Il') {
      for (const strokes of [leaning(70, 0), leaning(76, 25), leaning(72, -15), leaning(45, 5)]) expect(checkLetter(strokes, form), form).toBe('fits');
      for (const strokes of [leaning(18, 0), leaning(32, 0), leaning(50, 45), leaning(60, -50), leaning(0, 70)]) expect(checkLetter(strokes, form), form).not.toBe('fits');
    }
    // With its bars an I may be wide.
    expect(checkLetter([line('M30 -70L30 0'), line('M4 -70L56 -70'), line('M4 0L56 0')], 'I')).toBe('fits');
  });

  it('tells L from l by the width of the foot, and is patient in between', () => {
    const foot = (width: number): Ink => [line(`M10 -72L10 0L${10 + width} 0`)];
    for (const width of [38, 45, 55]) {
      expect(checkLetter(foot(width), 'L'), `${width}`).toBe('fits');
      expect(checkLetter(foot(width), 'l'), `${width}`).toBe('otherCase');
    }
    expect([checkLetter(foot(30), 'L'), checkLetter(foot(30), 'l')]).toEqual(['fits', 'fits']);
    expect([checkLetter(foot(15), 'L'), checkLetter(foot(15), 'l')]).toEqual(['otherCase', 'fits']);
  });

  it('does not count a touch right beside a letter', () => {
    const unsteady = written('- 8,-4 13,9 18,22 23,35 28,47 31,60 36,73 40,73 45,62 48,49 51,37 55,26 58,13 61,4 | - 21,33 31,32 43,34 53,34 56,34');
    expect(checkLetter([...unsteady, line('M67 4L71 1')], 'A')).toBe('fits');
  });

  it('keeps short strokes that belong to a letter', () => {
    // Small and not quite touching, but near enough.
    expect(checkLetter([line('M10 -50L10 0'), line('M18 -50L30 -50'), line('M18 -27L30 -27'), line('M18 0L30 0')], 'E')).toBe('fits');
    expect(checkLetter([...ink('F'), smear(20, -4, 15)], 'F')).toBe('fits');
    // A dash as the dot, and one with a smear.
    const [stem] = ink('j') as [Point[]];
    expect(checkLetter([stem, line('M12 -72L26 -70'), smear(60, 0, 15)], 'j')).toBe('fits');
    expect(checkLetter([smear(60, 0, 15), stem], 'j')).not.toBe('fits');
  });

  it('does not know other characters', () => {
    expect(() => checkLetter(ink('A'), 'ß')).toThrow('No shape for ß');
    expect(() => checkLetter([], 'Ä')).toThrow('No shape for Ä');
    expect(() => checkPair(ink('A'), 'Ä')).toThrow('No shape for Ä');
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

  it('does not take circling round and round for a letter', () => {
    const random = seeded(71);
    const coil = (rounds: number): Point[] => {
      const [width, height, drift] = [14 + 14 * random(), 14 + 14 * random(), 3 * random()];
      return Array.from({ length: Math.ceil(12 * rounds) }, (_, i) => ({ x: 30 + (i * drift) / 12 + (width - i / 8) * Math.cos(i * 0.52), y: -25 + (height + i / 6) * Math.sin(i * 0.52) }));
    };
    const spiral = (rounds: number, squeeze: number): Point[] => Array.from({ length: 120 }, (_, i) => {
      const [radius, angle] = [33 * (0.25 + (0.75 * i) / 120), (i / 120) * rounds * 2 * Math.PI];
      return { x: 30 + squeeze * radius * Math.cos(angle), y: -30 + radius * Math.sin(angle) };
    });
    let taken = [2.5, 3, 3.5, 4].flatMap((rounds) => [readAs([spiral(rounds, 0.6)]), readAs([spiral(rounds, 0.8)])]).join('');
    for (let i = 0; i < 40; i++) taken += readAs([coil(2.2 + 2 * random())]).replace(/[Oo]/g, '');
    expect(taken).toBe('');
    // An O may be gone over, but not for ever.
    const ring = (rounds: number): Ink => [Array.from({ length: 12 * rounds + 1 }, (_, i) => ({ x: 30 + 25 * Math.cos(i * 0.5236), y: -35 + 34 * Math.sin(i * 0.5236) }))];
    expect(checkLetter(ring(2), 'O')).toBe('fits');
    expect(checkLetter(ring(4), 'O')).not.toBe('fits');
  });

  it('wants a ring to be closed before it stands for one', () => {
    // Nearly closed, as the beginning of an a, d, g or q.
    const ring = written('~ 42,40 34,48 24,49 12,36 12,14 24,1 36,6 44,20 44,33');
    for (const form of 'abdgpqQ') expect(checkLetter(ring, form), form).not.toBe('fits');
    const narrow = written('~ 34,46 21,50 10,36 10,14 19,1 29,10 35,46');
    for (const strokes of [narrow, narrow.map((stroke) => stroke.slice(8))]) expect(checkLetter(strokes, 'a')).toBe('unfinished');
    // Ending in the middle of its own stem.
    expect(checkLetter(written('~ 12,76 12,40 12,2 28,0 44,12 42,34 28,42 13,34'), 'b')).toBe('fits');
  });

  it('does not take a tangle of lines for a letter that nothing else is more like', () => {
    expect(checkLetter(written('- 73,14 71,2 31,35 40,68 16,52 32,6'), 'K')).not.toBe('fits');
    expect(checkLetter(written('- 50,38 52,19 13,34 10,11'), 'N')).not.toBe('fits');
    expect(checkLetter(written('- 8,49 73,62 10,17 22,19 46,16 11,11'), 'Z')).not.toBe('fits');
  });

  it('does not take something tiny for a letter, but a small one', () => {
    expect(checkLetter(at(ink('c'), 0, 0, 0.3), 'c')).toBe('unfinished');
    expect(checkLetter(at(ink('v'), 0, 0, 0.3), 'v')).toBe('unfinished');
    expect(checkLetter(at(ink('c'), 0, 0, 0.5), 'c')).toBe('fits');
  });

  it('takes a long stem with a small belly', () => {
    expect(checkLetter(written('- 14,48 14,-24 | ~ 14,46 24,49 33,40 30,24 14,20'), 'p')).toBe('fits');
    expect(checkLetter(written('- 12,77 12,0 | ~ 12,28 24,33 33,22 30,6 12,0'), 'b')).toBe('fits');
    expect(checkLetter(written('~ 34,46 22,50 13,38 18,22 28,22 34,34 | - 34,50 34,-24'), 'q')).toBe('fits');
    expect(checkLetter(written('~ 40,46 26,50 14,37 16,21 28,16 38,28 42,46 42,0 34,-20 22,-24 8,-18'), 'g')).toBe('fits');
  });

  it('gives the letter asked for a small benefit, but not a large one', () => {
    // A q and an n written unsteadily, which are a little more like a d and an h.
    const q = written('- 28,66 22,62 15,56 8,48 7,38 9,27 13,17 19,12 28,8 35,8 43,11 49,18 52,26 54,35 53,46 49,55 43,61 36,63 28,66 | - 53,79 56,66 61,53 62,40 60,23 61,7 64,-8 65,-10');
    const n = written('- 4,46 7,38 10,29 13,21 15,12 17,8 | - 9,31 13,34 18,38 21,40 26,38 28,33 31,28 34,23 37,17 38,11');
    expect([checkLetter(q, 'q'), checkLetter(n, 'n')]).toEqual(['fits', 'fits']);
    // An a and a g, not to be taken for a q and a y.
    const other = written('- 50,59 43,67 36,75 29,75 26,68 22,56 20,45 18,34 20,25 24,18 30,16 37,16 45,18 49,23 52,28 54,34 | - 49,72 50,56 49,41 49,27 48,12 48,2');
    const g = written('- 34,33 30,32 25,28 21,23 19,16 19,7 21,1 26,-5 30,-9 36,-11 40,-10 45,-6 47,-2 49,4 48,12 46,19 43,25 38,30 35,32 | - 46,33 47,22 48,4 48,-11 45,-19 43,-24 40,-27 33,-26 26,-23 20,-21');
    expect(checkLetter(other, 'q')).not.toBe('fits');
    expect(checkLetter(g, 'y')).not.toBe('fits');
  });

  it('is patient about the line a p or y stands on', () => {
    expect(checkLetter(at(ink('P'), 0, 14), 'P')).toBe('fits');
    expect(checkLetter(at(ink('p'), 0, -14), 'p')).toBe('fits');
    expect(checkLetter(at(ink('P'), 0, 28), 'P')).toBe('otherCase');
    expect(checkLetter(at(ink('p'), 0, -28), 'p')).toBe('otherCase');
  });

  it('takes an i with a foot, touched twice for the dot', () => {
    expect(checkLetter(written('- 14,72 | ~ 16,50 16,8 20,1 27,0 | - 15,70'), 'i')).toBe('fits');
  });

  it('takes as a dot only what may be one', () => {
    const [stem] = ink('i') as [Point[]];
    // Far aside, and a whole line.
    expect(checkLetter([stem, smear(70, -70, 6)], 'i')).not.toBe('fits');
    expect(checkLetter([stem, line('M-10 -62L40 -62')], 'i')).not.toBe('fits');
    expect(checkLetter([line('M20 -70L20 0'), smear(80, -85, 8)], 'I')).toBe('fits');
  });

  it('does not overlook a line that is too long for a smear', () => {
    expect(checkLetter([...ink('C'), line('M85 -20L85 10')], 'C')).not.toBe('fits');
    expect(checkLetter([...ink('c'), line('M85 -20L85 10')], 'c')).toBe('no');
  });

  it('leaves the strokes alone and always says the same', () => {
    const strokes = ink('a');
    const before = structuredClone(strokes);
    expect(checkLetter(strokes, 'a')).toBe(checkLetter(strokes, 'a'));
    expect(strokes).toEqual(before);
  });
});

describe('letters written by hand', () => {
  it('are recognised, and not taken for others', () => {
    const confused: Record<string, string> = {};
    for (const [i, { form, strokes }] of HANDWRITTEN.entries()) {
      const name = `${form}${(i % 2) + 1}`;
      expect(checkLetter(strokes, form), name).toBe('fits');
      const others = [...readAs(strokes)].filter((other) => other.toLowerCase() !== form.toLowerCase()).join('');
      if (others) confused[name] = others;
    }
    // These are plain lines.
    expect(confused).toEqual({ I1: 'l', l1: 'I', l2: 'I' });
  });

  it('are wrong in the mirror, where that makes a difference', () => {
    for (const { form, strokes } of HANDWRITTEN) {
      if ('BCDEFGJKLNPQRSZabcdefghjkpqrsyz'.includes(form)) expect(checkLetter(mirrored(strokes), form), form).not.toBe('fits');
      if ('AHMOTUVWXYovwx'.includes(form)) expect(checkLetter(mirrored(strokes), form), form).toBe('fits');
    }
    expect(checkLetter(written('~ 8,62 26,70 44,56 34,40 20,37 40,32 48,16 30,0 6,8'), 'g')).not.toBe('fits');
  });

  it('are wrong in the mirror in every way of writing them', () => {
    for (const form of 'BCDEFGJKLNPQRSZabcdefghjkpqrsyz') {
      const dot = 'j'.includes(form) ? [[{ x: 17, y: -68 }]] : [];
      for (const strokes of alternativesOf(form)) expect(checkLetter(mirrored([...strokes, ...dot]), form), form).not.toBe('fits');
    }
  });

  it('stay right with a smear of the hand beside or below them, before or after writing', () => {
    for (const { form, strokes } of HANDWRITTEN) {
      const right = rightOf(strokes);
      const beside = smear(right + 14, -9, 17);
      expect(checkLetter([...strokes, beside], form), `${form}, beside`).toBe('fits');
      expect(checkLetter([beside, ...strokes], form), `${form}, before`).toBe('fits');
      expect(checkLetter([...strokes, smear(right - 20, 40), smear(-40, -5, 8)], form), `${form}, below and left`).toBe('fits');
    }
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

  it('tells L from l as well', () => {
    expect(checkPair([...ink('L'), ...at(ink('L'), 90)], 'L').verdict).not.toBe('fits');
    expect(checkPair([[...line('M15 -76L15 0')], ...at([line('M15 -76L15 0')], 60)], 'L').verdict).not.toBe('fits');
  });

  it('overlooks smears of the hand before, between and after', () => {
    for (const letter of 'AILOjpx'.toUpperCase()) {
      const [capital, small] = [ink(letter), at(ink(letter.toLowerCase()), 120)];
      const all = [smear(95, 2), ...capital, smear(190, -4, 16), ...small, smear(40, 42, 9)];
      expect(checkPair(all, letter), letter).toEqual({ verdict: 'fits', found: ['upper', 'lower'] });
    }
  });

  it('does little work for a scrawl of many strokes', () => {
    const random = seeded(5);
    const anywhere = (): Point => ({ x: 150 * random(), y: -80 * random() });
    const scrawl = Array.from({ length: 80 }, () => [anywhere(), anywhere()]);
    const compared = vi.spyOn(comparing, 'compare');
    checkPair(scrawl, 'K');
    expect(compared.mock.calls.length).toBeLessThan(120);
    compared.mockRestore();
    // Many strokes alone are not wrong: both letters written in small pieces.
    const pieces = [...ink('H'), ...at(ink('h'), 100)].flatMap((stroke) => {
      const length = Math.ceil(stroke.length / 5);
      return Array.from({ length: 5 }, (_, i) => stroke.slice(Math.max(0, i * length - 1), (i + 1) * length)).filter((piece) => piece.length > 1);
    });
    expect(pieces.length).toBeGreaterThan(20);
    expect(checkPair(pieces, 'H').verdict).toBe('fits');
  });

  it('is patient about how much larger or higher the capital is', () => {
    expect(checkPair([...at(ink('O'), 0, 0, 0.8), ...at(ink('o'), 90)], 'O').verdict).toBe('fits');
    expect(checkPair([...at(ink('P'), 0, 5), ...at(ink('p'), 90, -5)], 'P').verdict).toBe('fits');
  });

  it('finds them close together or one over the other', () => {
    // Written in turns, close to each other, and smears farther away than they are apart.
    const [stem, ...rest] = ink('D');
    expect(checkPair([stem!, ...at(ink('d'), 55), ...rest, smear(150, 0), smear(-50, 0)], 'D').verdict).toBe('fits');
    // The first line of the n left of the last one of the N.
    expect(checkPair([...ink('N').slice(0, 1), line('M10 -70L52 0'), line('M52 0L52 -70'), ...at(ink('n'), 31)], 'N').verdict).toBe('fits');
    // Below the bar of the T there is room.
    expect(checkPair([...ink('T'), ...at(ink('t'), 24, 0, 0.8)], 'T').verdict).toBe('fits');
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

  it('needs something to follow', () => {
    expect(() => checkTraced(ink('A'), [])).toThrow('No dashed lines');
    expect(() => checkTraced([], [[]])).toThrow('No dashed lines');
  });

  it('lets a child go over it twice, but not on and on', () => {
    const again = (times: number): Ink => Array.from({ length: times }, () => dashed('S')).flat();
    expect(checkTraced(again(2), dashed('S'))).toBe('fits');
    expect(checkTraced(again(3), dashed('S'))).toBe('no');
  });

  it('does little work for scribbling without end', () => {
    // As much as an hour of it, on top of a letter that is there already.
    const endless = [...dashed('E'), Array.from({ length: 40_000 }, (_, i) => ({ x: 30 + 25 * Math.sin(i / 3), y: -35 + 35 * Math.sin(i / 41) }))];
    const begin = performance.now();
    expect(checkTraced(endless, dashed('E'))).toBe('no');
    // What was finished before stays so.
    expect(tracedLines(endless, dashed('E'))).toEqual([true, true, true, true]);
    expect(performance.now() - begin).toBeLessThan(400);
  });

  it('wants a line to its end, and near its place', () => {
    const l = [line('M20 -76L20 0')];
    const upTo = (y: number): Ink => [line(`M20 -76L20 ${y}`)];
    expect(checkTraced(upTo(-12), l)).toBe('fits');
    expect(checkTraced(upTo(-22), l)).toBe('unfinished');
    // With a piece missing in the middle.
    const split = (gap: number): Ink => [line(`M20 -76L20 ${-38 - gap / 2}`), line(`M20 ${-38 + gap / 2}L20 0`)];
    expect(checkTraced(split(32), l)).toBe('fits');
    expect(checkTraced(split(42), l)).toBe('unfinished');
    expect(checkTraced(at(l, 18), l)).toBe('fits');
    expect(checkTraced(at(l, 26), l)).not.toBe('fits');
  });

  it('works for two letters at once', () => {
    const both = [...dashed('G'), ...at(ink('g'), 130)];
    expect(checkTraced(both, both)).toBe('fits');
    expect(checkTraced(dashed('G'), both)).toBe('unfinished');
    expect(checkTraced(distorted(both, seeded(3), 'light'), both)).toBe('fits');
  });
});

describe('tracedLines', () => {
  const dashed = (form: string): Ink => at(ink(form), 20);

  it('knows the finished lines in any order, however the hand went', () => {
    const e = dashed('E');
    expect(tracedLines([], e)).toEqual([false, false, false, false]);
    expect(tracedLines([e[0]!], e)).toEqual([true, false, false, false]);
    expect(tracedLines([e[3]!.toReversed(), e[1]!], e)).toEqual([false, true, false, true]);
    // The stem and the bar on top in one go.
    expect(tracedLines([[...e[0]!.toReversed(), ...e[1]!]], e)).toEqual([true, true, false, false]);
    expect(tracedLines(e, e)).toEqual([true, true, true, true]);
  });

  it('counts a line that is not finished yet for nothing, and a dot when it is touched', () => {
    const i = dashed('i');
    expect(tracedLines([i[0]!.slice(0, i[0]!.length / 2)], i)).toEqual([false, false]);
    expect(tracedLines([i[1]!], i)).toEqual([false, true]);
    expect(tracedLines(i, i)).toEqual([true, true]);
  });
});
