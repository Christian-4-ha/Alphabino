import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getContent } from '../content';
import type { Letter } from '../content';
import type { Progress } from '../learning/progress';
import { resultsOf } from '../learning/statistics';
import { learnt } from '../learning/ways';
import type { Answer } from '../learning/ways';
import { openDatabase } from './db';
import { clearDatabase, putProgress } from './db.testkit';
import { deleteProfile, saveProfile } from './profiles';
import { answerSaver, changeWays, deleteProgress, loadWays } from './progress';

const { letters, introOrder: order } = getContent('de');
const course = { order, active: letters };
const letterMode = { modeId: 'letters' };
/** As versions before 1.2 have stored it. */
const old: Progress = {
  states: { A: { stage: 2, lastSeen: 1 } }, introduced: ['A', 'M'], taskCount: 4, missesInRow: 1, recent: ['A', 'M', 'A'],
};
const answer = (way: Answer['way'], letter: Letter, isRight = true, day = '2026-12-31'): Answer => ({ way, letter, isRight, day });
const save = (id: string, ...answers: Answer[]) =>
  changeWays(id, letterMode, (ways) => answers.reduce((w, a) => learnt(w, a, course), ways));
const keys = async () => (await (await openDatabase()).getAllKeys('progress')).map((key) => key.join(' '));

beforeEach(async () => {
  await clearDatabase();
  for (const id of ['mia', 'ben']) {
    await saveProfile({ id, name: id, avatar: 'fuchs', caseMode: 'both', active: letters, standardOverrides: {} });
  }
});
afterEach(() => { vi.restoreAllMocks(); });

describe('progress from before version 1.2', () => {
  beforeEach(() => putProgress('mia', 'letters', old));

  it('is where all ways of writing start, and reading it stores nothing', async () => {
    expect(await loadWays('mia', letterMode)).toEqual({ upper: old, lower: old, both: old });
    expect(await loadWays('ben', letterMode)).toEqual({});
    expect(await keys()).toEqual(['mia letters']);
  });

  it('stays as it is when a way of writing goes on from it, for the others and for a tab with an old version', async () => {
    await save('mia', answer('upper', 'M'));
    expect(await keys()).toEqual(['mia letters', 'mia letters:upper']);
    const ways = await loadWays('mia', letterMode);
    expect(ways).toMatchObject({ upper: { taskCount: 5, states: { M: { stage: 1 }, A: { stage: 2 } } }, lower: old, both: old });
    expect(await (await openDatabase()).get('progress', ['mia', 'letters'])).toEqual(old);
    // The old version goes on, too. What has a progress of its own by now does not change.
    await putProgress('mia', 'letters', { ...old, taskCount: 5 });
    expect((await loadWays('mia', letterMode)).upper).toEqual(ways.upper);
  });

  it('is not the start of a variant or of another mode', async () => {
    expect(await loadWays('mia', { modeId: 'letters', variant: 'free' })).toEqual({});
    expect(await loadWays('mia', { modeId: 'write' })).toEqual({});
  });
});

describe('changing the ways of writing', () => {
  it('keeps modes and variants apart', async () => {
    const free = { modeId: 'write', variant: 'free' };
    await changeWays('mia', free, (ways) => learnt(ways, answer('upper', 'M'), course));
    expect(await keys()).toEqual(['mia write:free:upper']);
    expect((await loadWays('mia', free)).upper?.taskCount).toBe(1);
    for (const other of [letterMode, { modeId: 'write' }, { modeId: 'write', variant: 'trace' }]) expect(await loadWays('mia', other)).toEqual({});
  });

  it('builds on the newest state, so that two tabs lose nothing', async () => {
    await Promise.all([save('mia', answer('both', 'M')), save('mia', answer('both', 'M')), save('mia', answer('upper', 'M'))]);
    const { both, upper } = await loadWays('mia', letterMode);
    expect(both).toMatchObject({ taskCount: 2, states: { M: { stage: 2 } }, statistics: { days: { '2026-12-31': { M: [2, 0] } } } });
    expect(upper!.latest!.turn).toBe(3);
  });

  it('does nothing for a child that was deleted meanwhile', async () => {
    await save('mia', answer('both', 'M'));
    // Both are on their way at the same time, in this order.
    await Promise.all([deleteProfile('mia'), save('mia', answer('both', 'M'))]);
    expect(await keys()).toEqual([]);
  });

  it('changes nothing if it fails half-way', async () => {
    await save('mia', answer('both', 'M'));
    const before = await loadWays('mia', letterMode);
    const put = IDBObjectStore.prototype.put;
    let count = 0;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (++count === 2) throw new DOMException('full', 'QuotaExceededError');
      return put.apply(this, args);
    });
    await expect(save('mia', answer('both', 'M'), answer('upper', 'M'))).rejects.toThrow('full');
    expect(count).toBe(2);
    expect(await loadWays('mia', letterMode)).toEqual(before);
  });
});

describe('answers of a game', () => {
  const taskCount = async () => (await loadWays('mia', letterMode)).both?.taskCount;

  it('are stored in order, each exactly once', async () => {
    const add = answerSaver('mia', letterMode, course);
    await Promise.all([add(answer('both', 'M', false)), add(answer('both', 'A')), add(answer('both', 'L'))]);
    const { both } = await loadWays('mia', letterMode);
    expect(both).toMatchObject({ taskCount: 3, recent: ['M', 'A', 'L'] });
    expect(both!.statistics!.days).toEqual({ '2026-12-31': { M: [0, 1], A: [1, 0], L: [1, 0] } });
  });

  it('that could not be stored come with the next one, exactly once', async () => {
    const add = answerSaver('mia', letterMode, course);
    await add(answer('both', 'M'));
    const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    const failed = [add(answer('both', 'A', true, '2026-12-30')), add(answer('both', 'L'))];
    for (const result of await Promise.allSettled(failed)) expect(result.status).toBe('rejected');
    spy.mockRestore();
    expect(await taskCount()).toBe(1);
    await add(answer('both', 'O'));
    await add(answer('both', 'S'));
    expect(await taskCount()).toBe(5);
    expect((await loadWays('mia', letterMode)).both!.statistics!.days).toEqual({
      '2026-12-30': { A: [1, 0] }, '2026-12-31': { M: [1, 0], L: [1, 0], O: [1, 0], S: [1, 0] },
    });
  });
});

describe('answers given while the one before is still being saved', () => {
  it.each([undefined, 1, 2, 3, 4])('are stored in order, each exactly once (failing write: %s)', async (failing) => {
    const add = answerSaver('mia', letterMode, course);
    const waiting: Letter[] = ['A', 'L', 'O'];
    const results: Promise<unknown>[] = [];
    const give = (letter: Letter) => results.push(add(answer('both', letter)).catch(() => {}));
    const put = IDBObjectStore.prototype.put;
    let count = 0;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      // At this moment it is decided what this write contains.
      const letter = waiting.shift();
      if (letter) give(letter);
      if (++count === failing) throw new DOMException('full', 'QuotaExceededError');
      return put.apply(this, args);
    });
    give('M');
    // Each one can bring another one.
    for (let i = 0; i < results.length; i++) await results[i];
    expect(waiting).toEqual([]);
    await add(answer('both', 'S'));
    const { both } = await loadWays('mia', letterMode);
    expect(both).toMatchObject({ taskCount: 5, recent: ['L', 'O', 'S'] });
    expect(both!.statistics!.days).toEqual({ '2026-12-31': { M: [1, 0], A: [1, 0], L: [1, 0], O: [1, 0], S: [1, 0] } });
  });

  it('are not taken for saved if they came after the saving began, but before it read what is stored', async () => {
    const add = answerSaver('mia', letterMode, course);
    const late: Promise<void>[] = [];
    const { get } = IDBObjectStore.prototype;
    vi.spyOn(IDBObjectStore.prototype, 'get').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (late.length === 0) late.push(add(answer('both', 'A', false)));
      return get.apply(this, args);
    });
    await add(answer('both', 'M'));
    expect(late).toHaveLength(1);
    await late[0];
    const { both } = await loadWays('mia', letterMode);
    expect(both).toMatchObject({ taskCount: 2, recent: ['M', 'A'] });
    expect(both!.statistics!.days).toEqual({ '2026-12-31': { M: [1, 0], A: [0, 1] } });
  });
});

describe('resetting', () => {
  it('removes all exercises in every way of writing, also the progress from before, and nothing of other children', async () => {
    for (const id of ['mia', 'ben']) await putProgress(id, 'letters', old);
    await save('mia', answer('upper', 'M'), answer('both', 'M'));
    await save('ben', answer('upper', 'M'));
    for (const variant of ['free', 'trace']) await changeWays('mia', { modeId: 'write', variant }, (ways) => learnt(ways, answer('lower', 'M'), course));
    // They sort right before and after the keys of Mia.
    for (const id of ['mi', 'mia2']) await putProgress(id, 'letters', old);
    await deleteProgress('mia');
    expect(await loadWays('mia', letterMode)).toEqual({});
    expect(await keys()).toEqual(['ben letters', 'ben letters:upper', 'mi letters', 'mia2 letters']);
  });

  it('removes all or nothing', async () => {
    await putProgress('mia', 'letters', old);
    await save('mia', answer('upper', 'M'));
    const remove = IDBObjectStore.prototype.delete;
    vi.spyOn(IDBObjectStore.prototype, 'delete').mockImplementation(function (this: IDBObjectStore, ...args) {
      remove.apply(this, args);
      // The storage fails after the deletion, before all is written.
      this.transaction.abort();
      return remove.apply(this, args);
    });
    await expect(deleteProgress('mia')).rejects.toThrow();
    expect(await keys()).toEqual(['mia letters', 'mia letters:upper']);
  });
});

describe('the statistics', () => {
  it('are there for every way of writing and letter, beginning at zero', async () => {
    await putProgress('mia', 'letters', old);
    const days = ['2026-12-30', '2026-12-30', '2026-12-30', '2026-12-31', '2026-12-31'];
    await save('mia', answer('upper', 'M', false, '2026-12-29'), ...days.map((day) => answer('upper', 'M', true, day)), answer('lower', 'A', false));
    const none = { right: 0, wrong: 0, isKnown: false };
    const { upper, lower, both } = await loadWays('mia', letterMode);
    const seen = (progress?: Progress) => resultsOf(progress?.statistics, ['A', 'M']);
    expect({ upper: seen(upper), lower: seen(lower), both: seen(both) }).toEqual({
      upper: [{ letter: 'A', ...none }, { letter: 'M', right: 5, wrong: 1, isKnown: true }],
      lower: [{ letter: 'A', ...none, wrong: 1 }, { letter: 'M', ...none }],
      both: [{ letter: 'A', ...none }, { letter: 'M', ...none }],
    });
  });

  it('go with the child', async () => {
    await save('mia', answer('upper', 'M'), answer('lower', 'M'));
    for (const variant of ['free', 'trace']) await changeWays('mia', { modeId: 'write', variant }, (ways) => learnt(ways, answer('both', 'M'), course));
    await deleteProfile('mia');
    expect(await keys()).toEqual([]);
  });
});
