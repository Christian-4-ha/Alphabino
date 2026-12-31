import { describe, expect, it } from 'vitest';
import type { Progress } from '../../learning/progress';
import type { LetterResult } from '../../learning/statistics';
import { barsOf, firstWay, playedLast, summaryOf, waitingLetters } from './letter-bars';

const result = (letter: LetterResult['letter'], right = 0, wrong = 0, isKnown = false): LetterResult => ({ letter, right, wrong, isKnown });
const progress = (over: Partial<Progress> = {}): Progress => ({
  states: {}, introduced: [], taskCount: 0, missesInRow: 0, recent: [], ...over,
});
const played = progress({ statistics: { days: { '2026-12-31': { M: [1, 0] } }, streaks: {} } });

describe('barsOf', () => {
  it('has the letters that are active or were answered, in their order', () => {
    const bars = barsOf([result('A', 2), result('B'), result('C'), result('D', 0, 1)], ['A', 'C']);
    expect(bars.map((b) => [b.letter, b.isOff])).toEqual([['A', false], ['C', false], ['D', true]]);
  });

  it('measures all of them by the one with the most answers', () => {
    const [a, b, c] = barsOf([result('A', 300, 100), result('B', 200), result('C')], ['A', 'B', 'C']);
    expect([a.rightShare, a.wrongShare, a.isCut]).toEqual([0.75, 0.25, false]);
    expect([b.rightShare, b.wrongShare, b.isCut]).toEqual([0.5, 0, false]);
    expect([c.rightShare, c.wrongShare]).toEqual([0, 0]);
  });

  it('cuts a bar that would leave nothing to see of the others, and keeps its proportions', () => {
    const [m, a, b, c] = barsOf([result('M', 300, 100), result('A', 20, 10), result('B', 30), result('C', 0, 45)], ['M', 'A', 'B', 'C']);
    expect([m.rightShare, m.wrongShare, m.isCut]).toEqual([0.75, 0.25, true]);
    expect([a.rightShare + a.wrongShare, b.rightShare, c.wrongShare].map((share) => Number(share.toFixed(2)))).toEqual([0.33, 0.33, 0.5]);
    expect([a, b, c].map((bar) => bar.isCut)).toEqual([false, false, false]);
  });

  it('shows a few answers as few', () => {
    const [a] = barsOf([result('A', 1, 1)], ['A']);
    expect([a.rightShare, a.wrongShare]).toEqual([0.1, 0.1]);
  });

  it('cuts nothing as long as there are few answers', () => {
    const bars = barsOf([result('M', 16, 4), result('A', 1), result('B', 1)], ['M', 'A', 'B']);
    expect(bars.map((bar) => [bar.rightShare + bar.wrongShare, bar.isCut])).toEqual([[1, false], [0.05, false], [0.05, false]]);
  });
});

describe('summaryOf', () => {
  const [first] = barsOf([result('G', 7, 3)], ['G']);

  it('says the exact numbers and whether there is a star', () => {
    expect(summaryOf(first, 'upper')).toEqual({ numbers: 'G: 7 richtig, 3 falsch', more: 'Noch kein Stern' });
    expect(summaryOf({ ...first, isKnown: true }, 'upper').more).toBe('Hat einen Stern');
  });

  it('writes the letter like the child has seen it', () => {
    expect(summaryOf(first, 'lower').numbers).toBe('g: 7 richtig, 3 falsch');
    expect(summaryOf(first, 'both').numbers).toBe('G g: 7 richtig, 3 falsch');
  });

  it('knows letters without an answer and those switched off', () => {
    expect(summaryOf(barsOf([result('G')], ['G'])[0], 'upper')).toEqual({ numbers: 'G: noch nicht gefragt', more: '' });
    expect(summaryOf({ ...first, isOff: true }, 'upper').more).toBe('Noch kein Stern, gerade ausgeschaltet');
  });
});

describe('the way of writing shown first', () => {
  it('is the last choice, if there is something to see', () => {
    expect(firstWay('lower', { upper: played, lower: played })).toBe('lower');
  });

  it('is another one with answers otherwise', () => {
    expect(firstWay('lower', { both: played, lower: progress() })).toBe('both');
  });

  it('is a form that was played after "mixed"', () => {
    expect(firstWay('mixed', { lower: played, both: played })).toBe('lower');
  });

  it('is the last choice as long as nothing was played', () => {
    expect(firstWay('both', {})).toBe('both');
    expect(firstWay('mixed', {})).toBe('upper');
  });
});

describe('the exercise shown first', () => {
  const on = (days: Record<string, number>): Progress => progress({
    statistics: { days: Object.fromEntries(Object.entries(days).map(([day, right]) => [day, { M: [right, 1] }])), streaks: {} },
  });

  it('is the one with the newest answers, in any way of writing', () => {
    expect(playedLast([{ upper: on({ '2026-12-30': 9 }) }, { upper: on({ '2026-12-01': 1 }), both: on({ '2026-12-31': 1 }) }, {}])).toBe(1);
    expect(playedLast([{ lower: on({ '2027-01-01': 1 }) }, { both: on({ '2026-12-31': 5 }) }])).toBe(0);
  });

  it('is the one with more answers if both were played on that day', () => {
    expect(playedLast([
      { upper: on({ '2026-12-30': 50, '2026-12-31': 2 }) },
      { upper: on({ '2026-12-31': 2 }), lower: on({ '2026-12-31': 2 }) },
    ])).toBe(1);
    expect(playedLast([{ upper: on({ '2026-12-31': 2 }) }, { upper: on({ '2026-12-31': 2 }) }])).toBe(0);
  });

  it('is the first one as long as nothing was counted', () => {
    expect(playedLast([{ upper: progress({ taskCount: 4 }) }, {}, {}])).toBe(0);
  });
});

it('waiting are active letters that were not introduced yet and never answered', () => {
  const statistics = { days: { '2026-12-31': { X: [1, 0] as [number, number] } }, streaks: {} };
  expect(waitingLetters(progress({ introduced: ['M', 'A'], statistics }), ['A', 'M', 'Q', 'X', 'Y'])).toEqual(['Q', 'Y']);
  expect(waitingLetters(undefined, ['A'])).toEqual([]);
});
