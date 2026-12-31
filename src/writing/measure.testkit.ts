import { getContent } from '../content';
import { seeded } from '../learning/seeded.testkit';
import { checkLetter, checkPair, checkTraced } from './check';
import { beginnings, blindly, distorted, plain, remembered, scribble } from './childish.testkit';
import type { Ink, Level } from './childish.testkit';
import { FORMS, shapeOf } from './shapes';

/** How often something happened, and with which letters; parts of a measurement can be added up. */
export type Counts = Record<string, { of: number; hits: number; which: Record<string, number> }>;

function count(counts: Counts, name: string, isHit: boolean, which: string): void {
  const entry = (counts[name] ??= { of: 0, hits: 0, which: {} });
  entry.of++;
  if (!isHit) return;
  entry.hits++;
  entry.which[which] = (entry.which[which] ?? 0) + 1;
}

export const add = (parts: Counts[]): Counts => {
  const sum: Counts = {};
  for (const part of parts) {
    for (const [name, { of, hits, which }] of Object.entries(part)) {
      const entry = (sum[name] ??= { of: 0, hits: 0, which: {} });
      entry.of += of;
      entry.hits += hits;
      for (const [key, times] of Object.entries(which)) entry.which[key] = (entry.which[key] ?? 0) + times;
    }
  }
  return sum;
};

/** The same letter in the other case, and what looks the same: never to be told apart for certain. */
const isSameLetter = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase() || ('Il'.includes(a) && 'Il'.includes(b));

/** With these, a part of the shape that is shown is a complete letter already: no bars, no foot. */
const COMPLETE_EARLY = 'IJZlz';

const WAYS: Record<string, (ink: Ink, random: () => number, level: Level) => Ink> = { distorted, remembered, blindly };

/**
 * Checks every letter against every other one in writing made with `seed`, and
 * what is not a letter, or not yet. One round takes some seconds.
 */
export function measure(seed: number, rounds: number): Counts {
  const counts: Counts = {};
  for (const [way, make] of Object.entries(WAYS)) {
    for (const level of ['light', 'medium', 'strong'] as const) {
      const random = seeded(seed * 100 + Object.keys(WAYS).indexOf(way) * 10 + level.length);
      const name = `${way}, ${level}`;
      for (let round = 0; round < rounds; round++) {
        for (const form of FORMS) {
          const ink = make(plain(form, random), random, level);
          for (const expected of FORMS) {
            const verdict = checkLetter(ink, expected);
            if (expected === form) {
              count(counts, `${name}: not recognised`, verdict !== 'fits', form);
              count(counts, `${name}: called wrong ("no")`, verdict === 'no', form);
            } else if (isSameLetter(expected, form)) {
              count(counts, `${name}: other case accepted`, verdict === 'fits', `${expected} for ${form}`);
            } else {
              count(counts, `${name}: other letter accepted`, verdict === 'fits', `${expected} for ${form}`);
            }
          }
        }
      }
    }
  }
  const random = seeded(seed * 100 + 1);
  for (let round = 0; round < rounds; round++) {
    for (const form of FORMS) {
      const ink = plain(form, random);
      for (const part of COMPLETE_EARLY.includes(form) ? [] : beginnings(ink)) {
        const isHalf = part.at(-1)!.length < ink[part.length - 1]!.length;
        const verdict = checkLetter(distorted(part, random, 'medium'), form);
        count(counts, `accepted ${isHalf ? 'with half of a stroke' : 'without the last strokes'}`, verdict === 'fits', form);
      }
      count(counts, 'scribble accepted', checkLetter(scribble(random), form) === 'fits', form);
      const dashed = shapeOf(form).strokes.map(({ points }) => [...points]);
      for (const level of ['light', 'medium'] as const) {
        count(counts, `traced, ${level}: not accepted`, checkTraced(distorted(dashed, random, level), dashed) !== 'fits', form);
      }
      for (const part of beginnings(dashed)) count(counts, 'traced: accepted too early', checkTraced(distorted(part, random, 'light'), dashed) === 'fits', form);
      count(counts, 'traced: scribble accepted', checkTraced(scribble(random), dashed) === 'fits', form);
    }
    for (const letter of getContent('de').letters) {
      const small = plain(letter.toLowerCase(), random).map((stroke) => stroke.map(({ x, y }) => ({ x: x + 110, y })));
      const capital = plain(letter, random);
      for (const [way, make] of Object.entries(WAYS)) {
        const both = [...make(capital, random, 'medium'), ...make(small, random, 'medium')];
        count(counts, `both, ${way}: not recognised`, checkPair(both, letter).verdict !== 'fits', letter);
        const others = getContent('de').letters.filter((other) => other !== letter);
        const other = others[Math.floor(random() * others.length)]!;
        count(counts, `both, ${way}: other letter accepted`, checkPair(both, other).verdict === 'fits', `${other} for ${letter}`);
      }
      for (const part of COMPLETE_EARLY.includes(letter.toLowerCase()) ? [] : beginnings([...capital, ...small])) {
        const isHalf = part.at(-1)!.length < [...capital, ...small][part.length - 1]!.length;
        if (!isHalf) count(counts, 'both: accepted without the last strokes', checkPair(distorted(part, random, 'light'), letter).verdict === 'fits', letter);
      }
    }
  }
  return counts;
}

/** Milliseconds for one check, by how long the slowest letters take. */
export function timing(rounds: number): { letter: number; slowestLetter: number; pair: number; traced: number } {
  const random = seeded(4);
  const time = (work: () => void): number => {
    const start = performance.now();
    work();
    return performance.now() - start;
  };
  const inks = FORMS.map((form) => ({ form, ink: distorted(plain(form, random), random, 'medium') }));
  let [letter, slowestLetter, pair, traced] = [0, 0, 0, 0];
  for (let round = 0; round <= rounds; round++) {
    const times = inks.map(({ form, ink }) => time(() => checkLetter(ink, form)));
    const pairs = inks.slice(0, 26).map(({ form, ink }, i) => time(() => checkPair([...ink, ...inks[26 + i]!.ink.map((stroke) => stroke.map(({ x, y }) => ({ x: x + 110, y })))], form)));
    const traces = inks.map(({ form, ink }) => time(() => checkTraced(ink, shapeOf(form).strokes.map(({ points }) => points))));
    // The first round only warms up.
    if (round === 0) continue;
    letter += times.reduce((a, b) => a + b, 0) / times.length / rounds;
    slowestLetter += Math.max(...times) / rounds;
    pair += Math.max(...pairs) / rounds;
    traced += Math.max(...traces) / rounds;
  }
  return { letter, slowestLetter, pair, traced };
}
