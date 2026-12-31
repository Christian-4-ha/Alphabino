import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkLetter } from '../../writing/check';
import { alternativesOf, FORMS, shapeOf } from '../../writing/shapes';
import { modelOf } from './model';
import { createWatch, GUIDED_MS, MAY_GO_ON, NORMAL_MS, OPEN_MS, pauseFor } from './pause';

const strokesOf = (form: string) => shapeOf(form).strokes.map(({ points }) => points);

describe('pauseFor', () => {
  it('waits longer for every letter that is the beginning of another one, or of a way to write it with more strokes', () => {
    const begins = new Set<string>();
    for (const form of FORMS) {
      for (const strokes of [strokesOf(form), ...alternativesOf(form)]) {
        for (let count = 1; count < strokes.length; count++) {
          for (const asked of FORMS) if (checkLetter(strokes.slice(0, count), asked) === 'fits') begins.add(asked);
        }
      }
    }
    expect([...begins].filter((form) => !MAY_GO_ON.includes(form))).toEqual([]);
    // Written in one go by some and in parts by others.
    for (const form of 'IlVvPCFnOocru') expect(MAY_GO_ON, form).toContain(form);
    for (const form of begins) expect(pauseFor(strokesOf(form), [form], false), form).toBe(OPEN_MS);
  });

  it('waits longer as long as there are fewer strokes than usual, for more may come', () => {
    expect(pauseFor(strokesOf('E'), ['E'], false)).toBe(NORMAL_MS);
    expect(pauseFor([strokesOf('E').flat()], ['E'], false)).toBe(OPEN_MS);
    // A touch is no stroke.
    expect(pauseFor([strokesOf('E').flat(), [{ x: 1, y: 1 }], [{ x: 2, y: 1 }], [{ x: 3, y: 1 }]], ['E'], false)).toBe(OPEN_MS);
    expect(pauseFor(strokesOf('i'), ['i'], false)).toBe(NORMAL_MS);
  });

  it('looks at both letters if both are asked', () => {
    const both = (letter: string) => modelOf([letter, letter.toLowerCase()]).map(({ points }) => points);
    expect(pauseFor(both('A'), ['A', 'a'], false)).toBe(NORMAL_MS);
    expect(pauseFor(both('F'), ['F', 'f'], false)).toBe(OPEN_MS);
  });

  it('is short along the dashes, for there nothing is missing once all of them are covered', () => {
    expect(pauseFor(strokesOf('I'), ['I'], true)).toBe(GUIDED_MS);
  });
});

describe('createWatch', () => {
  let pauses: number;
  beforeEach(() => {
    pauses = 0;
    vi.useFakeTimers();
  });
  afterEach(() => { vi.useRealTimers(); });
  const make = () => createWatch(() => { pauses++; });

  it('reports a pause once, when it was long enough', () => {
    make().rest(1_000);
    vi.advanceTimersByTime(999);
    expect(pauses).toBe(0);
    vi.advanceTimersByTime(1);
    expect(pauses).toBe(1);
    vi.advanceTimersByTime(10_000);
    expect(pauses).toBe(1);
  });

  it('begins anew with every stroke, so that an unhurried child is not interrupted', () => {
    const watch = make();
    for (let stroke = 0; stroke < 5; stroke++) {
      watch.rest(1_000);
      vi.advanceTimersByTime(900);
      watch.hold();
      vi.advanceTimersByTime(3_000);
    }
    expect(pauses).toBe(0);
    watch.rest(1_000);
    watch.rest(1_800);
    vi.advanceTimersByTime(1_700);
    expect(pauses).toBe(0);
    vi.advanceTimersByTime(100);
    expect(pauses).toBe(1);
  });
});
