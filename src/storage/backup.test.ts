import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Progress } from '../learning/progress';
import { dayOf, resultsOf } from '../learning/statistics';
import type { Answer } from '../learning/ways';
import { backupFileName, countStored, exportBackup, importBackup, restoreBackup } from './backup';
import { readBackup } from './backup-format';
import { openDatabase } from './db';
import { bytes, clearDatabase, putProgress } from './db.testkit';
import { changeWithMedia, getMediaUrl, getRecording, saveRecording } from './media';
import { listOwnPictures, saveOwnPicture } from './pictures';
import { listProfiles, saveProfile } from './profiles';
import type { Profile } from './profiles';
import { answerSaver, loadWays } from './progress';
import { getSettings, saveSettings } from './settings';

const child = (id: string, change: Partial<Profile> = {}): Profile => ({
  id, name: id, avatar: 'fuchs', caseMode: 'both', active: ['A', 'M'], standardOverrides: {}, ...change,
});
const progress = (taskCount: number): Progress => ({
  states: { A: { stage: 2, lastSeen: 1 }, M: { stage: 5, lastSeen: 3 } }, introduced: ['M', 'A'], taskCount, missesInRow: 1, recent: ['A', 'M', 'A'],
});
const allBytes = Uint8Array.from({ length: 70_000 }, (_, i) => (i * 7) & 255).buffer;

/** One of everything the app stores. The names test the encoding, too. */
async function fill(): Promise<void> {
  await saveProfile(child('z', { name: 'Zoë „Zo“ 🦊', avatar: { mediaId: 'face' }, standardOverrides: { M: 'own:willi' } }),
    { id: 'face', bytes: bytes(1, 2, 3), mime: 'image/jpeg' });
  await saveProfile(child('a', { caseMode: 'upper' }));
  await putProgress('z', 'letters', progress(3));
  await putProgress('z', 'writing', progress(7));
  await saveOwnPicture({ id: 'own:willi', letter: 'W', word: 'Willi', image: { mediaId: 'photo' } },
    { photo: { id: 'photo', bytes: allBytes, mime: 'image/jpeg' }, asStandard: true });
  await saveOwnPicture({ id: 'own:auto', letter: 'A', word: 'Auto', image: { mediaId: 'car' } },
    { photo: { id: 'car', bytes: bytes(0, 255), mime: 'image/png' } });
  await saveRecording('letter:M', { id: 'mmm', bytes: bytes(9, 8), mime: 'audio/mp4;codecs=mp4a.40.2' });
  await saveRecording('picture:own:willi', { id: 'word', bytes: bytes(7), mime: 'audio/webm; codecs="opus"' });
  await saveSettings({ ...await getSettings(), letterAudio: 'name', hidden: ['de:affe'] });
}

/** Everything in the storage, with the content of the media as text. */
async function contentOfDatabase(): Promise<unknown> {
  const db = await openDatabase();
  const entries = await Promise.all([...db.objectStoreNames].map(async (name) => {
    const [keys, values] = await Promise.all([db.getAllKeys(name), db.getAll(name)]);
    const isNumbered = name === 'profiles' || name === 'ownPictures';
    return [name, values.map((value, i) => [
      isNumbered ? i : keys[i],
      typeof value === 'object' && 'bytes' in value ? { mime: value.mime, bytes: Buffer.from(value.bytes).toString('hex') } : value,
    ])];
  }));
  return Object.fromEntries(entries);
}

type Json = Record<string, any>;
const exported = async (options?: Parameters<typeof exportBackup>[0]): Promise<Blob> => {
  const result: any = await exportBackup(options);
  return result.file ?? result;
};
const parse = async (file: Blob): Promise<Json> => JSON.parse(await file.text());
const toFile = (content: unknown): Blob => new Blob([typeof content === 'string' ? content : JSON.stringify(content)]);
/** A good backup in which `change` spoils something. */
async function spoilt(change: (json: Json) => void): Promise<Blob> {
  const json = await parse(await exported());
  change(json);
  return toFile(json);
}

beforeEach(async () => {
  await clearDatabase();
  await fill();
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('export', () => {
  it('is a JSON file that says what it is', async () => {
    const createdAt = new Date('2026-12-27T13:05:00Z');
    const file = await exported({ createdAt });
    expect(file.type).toBe('application/json');
    expect(await parse(file)).toMatchObject({ app: 'alphabino', version: 1, createdAt: '2026-12-27T13:05:00.000Z' });
  });

  it('has the date of the place in its name', () => {
    expect(backupFileName(new Date(2026, 0, 5, 0, 10))).toBe('alphabino-sicherung-2026-01-05.json');
    expect(backupFileName(new Date(2026, 11, 27, 23, 50))).toBe('alphabino-sicherung-2026-12-27.json');
  });

  it('tells how far it is', async () => {
    const seen: number[][] = [];
    await exported({ onProgress: (done, total) => seen.push([done, total]) });
    expect(seen).toEqual([[1, 5], [2, 5], [3, 5], [4, 5], [5, 5]]);
  });

  it('ends when it is not wanted any more', async () => {
    const giveUp = new AbortController();
    const seen: number[] = [];
    const work = exported({ signal: giveUp.signal, onProgress: (done) => { seen.push(done); giveUp.abort(); } });
    await expect(work).rejects.toThrow();
    expect(seen).toEqual([1]);
  });

  it('is a picture of one moment, whatever is saved meanwhile', async () => {
    const before = await contentOfDatabase();
    let change: Promise<void> | undefined;
    const file = await exported({
      onProgress: () => { change ??= saveRecording('letter:M', { id: 'new', bytes: bytes(4), mime: 'audio/mp4' }); },
    });
    await change;
    expect(await contentOfDatabase()).not.toEqual(before);
    await importBackup(file);
    expect(await contentOfDatabase()).toEqual(before);
  });

  it('can always be read again, even if something in the storage is missing', async () => {
    await (await openDatabase()).put('progress', progress(1), ['gone', 'letters']);
    await changeWithMedia(async (tx) => {
      for (const id of ['face', 'photo', 'mmm']) await tx.objectStore('media').delete(id);
      return [];
    });
    await importBackup(await exported());
    expect((await listProfiles()).map((p) => p.avatar)).toEqual(['fuchs', 'fuchs']);
    expect((await listOwnPictures()).map((p) => p.word)).toEqual(['Auto']);
    expect(await getRecording('letter:M')).toBeNull();
    expect(await loadWays('gone', { modeId: 'letters' })).toEqual({});
    expect((await loadWays('z', { modeId: 'letters' })).both).toEqual(progress(3));
  });
});

describe('an export', () => {
  it('knows no mixed way of writing any more, even if it is still stored', async () => {
    await saveProfile(child('old', { caseMode: 'mixed' as Profile['caseMode'] }));
    const file = await exported();
    expect((await parse(file)).profiles.map((p: Profile) => p.caseMode)).toEqual(['both', 'upper', 'both']);
    await importBackup(file);
    expect((await listProfiles()).at(-1)).toEqual(child('old'));
  });

  // 15 UTF-16 units that look like one character, and may count as one in a form.
  const couple = '👩🏽‍❤️‍💋‍👨🏽';

  it('with the longest names and words of the forms can be restored', async () => {
    const [name, word] = [couple.repeat(24), couple.repeat(40)];
    expect(couple.length).toBeGreaterThanOrEqual(15);
    await saveProfile(child('a', { name }));
    await saveOwnPicture({ id: 'own:auto', letter: 'A', word, image: { mediaId: 'car' } });
    const before = await contentOfDatabase();
    const file = await exported();
    await clearDatabase();
    await importBackup(file);
    expect(await contentOfDatabase()).toEqual(before);
  });

  it.each<[string, () => Promise<unknown>]>([
    ['an endless name', () => saveProfile(child('a', { name: 'x'.repeat(100_000) }))],
    ['an unknown letter', () => saveProfile(child('a', { active: ['Ä' as 'A'] }))],
    ['a recording of another type', () => saveRecording('letter:M', { id: 'odd', bytes: bytes(1), mime: 'video/mp4' })],
  ])('that could not be restored is refused at once: %s', async (_name, spoil) => {
    await spoil();
    const before = await contentOfDatabase();
    await expect(exported()).rejects.toMatchObject({ reason: 'not-restorable' });
    expect(await contentOfDatabase()).toEqual(before);
  });

  it('counts the photos and recordings that are gone, and leaves out what belongs to them', async () => {
    expect(await exportBackup()).toMatchObject({ missing: 0 });
    await changeWithMedia(async (tx) => {
      for (const id of ['face', 'photo', 'mmm']) await tx.objectStore('media').delete(id);
      return [];
    });
    const seen: number[][] = [];
    const result: any = await exportBackup({ onProgress: (done, total) => seen.push([done, total]) });
    expect(result.missing).toBe(3);
    const json = await parse(result.file);
    // The recorded word of the lost picture cannot be reached any more.
    expect(json.recordings).toEqual([]);
    expect(json.media.map((m: Json) => m.id)).toEqual(['car']);
    expect(seen).toEqual([[1, 1]]);
  });
});

describe('for whom a picture is', () => {
  const pictures = async () => (await parse(await exported())).ownPictures as Json[];

  it('comes back as it was, together with the standards of the children', async () => {
    await saveOwnPicture({ id: 'own:one', letter: 'A', word: 'Anna', image: { mediaId: 'car' } }, { audience: ['z'], asStandard: true });
    await saveOwnPicture({ id: 'own:both', letter: 'A', word: 'Anton', image: { mediaId: 'car' } }, { audience: ['z', 'a'] });
    await saveOwnPicture({ id: 'own:all', letter: 'A', word: 'Alma', image: { mediaId: 'car' } }, { audience: 'all' });
    await saveOwnPicture({ id: 'own:nobody', letter: 'A', word: 'Arthur', image: { mediaId: 'car' } }, { audience: [] });
    const before = await contentOfDatabase();
    const file = await exported();
    await clearDatabase();
    await importBackup(file);
    expect(await contentOfDatabase()).toEqual(before);
    expect((await listOwnPictures()).slice(2)).toMatchObject([{ profileIds: ['z'] }, { profileIds: ['z', 'a'] }, { isForAll: true }, { profileIds: [] }]);
    expect((await listProfiles())[0].standardOverrides).toEqual({ M: 'own:willi', A: 'own:one' });
  });

  it('is missing in backups of 1.0 and 1.1, whose pictures stay undecided and for all children', async () => {
    const file = await exported();
    expect((await parse(file)).ownPictures.map((p: Json) => Object.keys(p).sort())).toEqual(Array(2).fill(['id', 'image', 'letter', 'word']));
    await importBackup(file);
    for (const picture of await listOwnPictures()) expect(Object.keys(picture).sort()).toEqual(['id', 'image', 'letter', 'word']);
  });

  it('is exported without children that no longer exist, and never becomes "all" by that', async () => {
    const db = await openDatabase();
    const [auto] = (await listOwnPictures()).slice(1);
    const key = (await db.getAllKeys('ownPictures'))[1];
    await db.put('ownPictures', { ...auto, profileIds: ['gone', 'a', 'a'] }, key);
    expect((await pictures())[1].profileIds).toEqual(['a']);
    await db.put('ownPictures', { ...auto, profileIds: ['gone'], isForAll: true }, key);
    expect((await pictures())[1]).toMatchObject({ profileIds: [] });
    await importBackup(await exported());
    expect((await listOwnPictures())[1]).toEqual({ ...auto, profileIds: [] });
  });
});

describe('ways of writing and statistics', () => {
  const letterMode = { modeId: 'letters' };
  const course = { order: ['M', 'A', 'L', 'O'] as Answer['letter'][], active: ['M', 'A', 'L', 'O'] as Answer['letter'][] };
  async function play(): Promise<void> {
    const save = answerSaver('z', letterMode, course);
    const right = (way: Answer['way'], day: string): Answer => ({ way, letter: 'M', isRight: true, day });
    for (const day of ['2026-12-30', '2026-12-30', '2026-12-30', '2026-12-31', '2026-12-31']) await save(right('upper', day));
    await save({ way: 'lower', letter: 'A', isRight: false, day: '2026-12-31' });
    await answerSaver('z', { modeId: 'write', variant: 'free' }, course)(right('both', '2026-12-31'));
    await saveProfile(child('a', { caseMode: 'lower', isMixed: true }));
  }

  it('come back completely', async () => {
    await play();
    const before = await contentOfDatabase();
    const file = await exported();
    expect((await parse(file)).progress.map((p: Json) => p.modeId)).toEqual(['letters', 'letters:lower', 'letters:upper', 'write:free:both', 'writing']);
    await clearDatabase();
    await importBackup(file);
    expect(await contentOfDatabase()).toEqual(before);
    expect(resultsOf((await loadWays('z', letterMode)).upper?.statistics, ['M'])).toEqual([{ letter: 'M', right: 5, wrong: 0, isKnown: true }]);
    expect((await listProfiles())[1]).toMatchObject({ caseMode: 'lower', isMixed: true });
  });

  it('are missing in backups of 1.0 and 1.1, whose progress is where every way of writing starts', async () => {
    const file = await exported();
    expect(Object.keys((await parse(file)).progress[0].progress).sort()).toEqual(['introduced', 'missesInRow', 'recent', 'states', 'taskCount']);
    // What is there now does not mix with it.
    await play();
    await importBackup(file);
    expect(await loadWays('z', letterMode)).toEqual({ upper: progress(3), lower: progress(3), both: progress(3) });
  });

  it('can be restored whatever the clock of the device said', async () => {
    const save = answerSaver('z', letterMode, course);
    for (const date of [new Date(0), new Date(8.64e15), new Date(2026, 1, 29)]) {
      await save({ way: 'both', letter: 'M', isRight: true, day: dayOf(date) });
    }
    const before = await contentOfDatabase();
    await importBackup(await exported());
    expect(await contentOfDatabase()).toEqual(before);
  });

  const upper = (j: Json) => j.progress.find((p: Json) => p.modeId === 'letters:upper').progress;
  it.each<[string, (json: Json) => void]>([
    ['a day that is none', (j) => { upper(j).statistics.days['2026-13-01'] = {}; }],
    ['a harmful day', (j) => { upper(j).statistics.days = JSON.parse('{"__proto__":{"M":[1,0]}}'); }],
    ['an unknown letter', (j) => { upper(j).statistics.days['2026-12-31'] = { constructor: [1, 0] }; }],
    ['a count too few', (j) => { upper(j).statistics.days['2026-12-31'].M = [1]; }],
    ['a count too many', (j) => { upper(j).statistics.days['2026-12-31'].M = [1, 0, 0]; }],
    ['a negative count', (j) => { upper(j).statistics.days['2026-12-31'].M = [1, -1]; }],
    ['no days', (j) => { delete upper(j).statistics.days; }],
    ['no streaks', (j) => { delete upper(j).statistics.streaks; }],
    ['an endless streak', (j) => { upper(j).statistics.streaks.M.right = 6; }],
    ['a streak of nothing', (j) => { upper(j).statistics.streaks.M.right = 0; }],
    ['a streak on the same day twice', (j) => { upper(j).statistics.streaks.M.days = ['2026-12-31', '2026-12-31']; }],
    ['a streak on no day', (j) => { upper(j).statistics.streaks.M.days = []; }],
    ['a streak on too many days', (j) => { upper(j).statistics.streaks.M.days = ['2026-12-29', '2026-12-30', '2026-12-31']; }],
    ['statistics that are null', (j) => { upper(j).statistics = null; }],
    ['a turn that is no number', (j) => { upper(j).latest.turn = '1'; }],
    ['an unknown way of writing', (j) => { upper(j).latest.ways = ['mixed']; }],
    ['too many ways of writing', (j) => { upper(j).latest.ways = ['both', 'both', 'both', 'both']; }],
    ['half a last choice', (j) => { j.profiles[1].isMixed = 'yes'; }],
  ])('are refused with %s', async (_name, change) => {
    await play();
    const file = await spoilt(change);
    const before = await contentOfDatabase();
    await expect(importBackup(file)).rejects.toMatchObject({ reason: 'damaged' });
    expect(await contentOfDatabase()).toEqual(before);
  });
});

describe('import', () => {
  it('brings back everything on a new device, bit by bit', async () => {
    const before = await contentOfDatabase();
    const file = await exported();
    await clearDatabase();
    await importBackup(file);
    expect(await contentOfDatabase()).toEqual(before);
    expect((await listProfiles()).map((p) => p.id)).toEqual(['z', 'a']);
    const media = await (await openDatabase()).get('media', 'photo');
    expect(media!.bytes).toBeInstanceOf(ArrayBuffer);
  });

  it('replaces everything that was there', async () => {
    const before = await contentOfDatabase();
    const file = await exported();
    await clearDatabase();
    await saveProfile(child('other'));
    await putProgress('other', 'letters', progress(1));
    await saveRecording('letter:B', { id: 'b', bytes: bytes(1), mime: 'audio/mp4' });
    await importBackup(file);
    expect(await contentOfDatabase()).toEqual(before);
  });

  it('reads the mixed way of writing of version 1.0 as both forms', async () => {
    await fill();
    const file = await spoilt((json) => { json.profiles[0].caseMode = 'mixed'; });
    await clearDatabase();
    await importBackup(file);
    expect((await listProfiles()).map((p) => p.caseMode)).toEqual(['both', 'upper']);
    expect((await (await openDatabase()).getAll('profiles'))[0].caseMode).toBe('both');
  });

  it('works with an empty backup', async () => {
    await clearDatabase();
    const file = await exported();
    await fill();
    await importBackup(file);
    expect(await listProfiles()).toEqual([]);
    expect(await (await openDatabase()).count('media')).toBe(0);
    expect((await getSettings()).letterAudio).toBe('sound');
  });

  it('forgets the addresses of the old media', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    const old = await getMediaUrl('face');
    const file = await spoilt((json) => { json.media.find((m: Json) => m.id === 'face').data = 'QUJD'; });
    await importBackup(file);
    expect(revoke).toHaveBeenCalledWith(old);
    const url = await getMediaUrl('face');
    expect(await (await fetch(url)).text()).toBe('ABC');
  });

  it('takes over known fields only', async () => {
    const before = await contentOfDatabase();
    await importBackup(await spoilt((json) => {
      json.extra = 1;
      for (const record of [
        json.profiles[0], json.profiles[0].avatar, json.progress[0].progress, json.settings, json.ownPictures[0], json.media[0], json.recordings[0],
      ]) {
        record.extra = 1;
        Object.defineProperty(record, '__proto__', { value: { isAdmin: true }, enumerable: true });
      }
    }));
    expect(await contentOfDatabase()).toEqual(before);
    const [profile] = await listProfiles();
    expect(Object.keys(profile).sort()).toEqual(['active', 'avatar', 'caseMode', 'id', 'name', 'standardOverrides']);
    expect(({} as Json).isAdmin).toBeUndefined();
  });

  it('manages 150 photos of 300 KB', async () => {
    await clearDatabase();
    const photo = Uint8Array.from({ length: 300_000 }, (_, i) => (i * 13) & 255);
    for (let i = 0; i < 150; i++) {
      photo[0] = i;
      await saveOwnPicture({ id: `own:${i}`, letter: 'A', word: 'Auto', image: { mediaId: `m${i}` } },
        { photo: { id: `m${i}`, bytes: photo.slice().buffer, mime: 'image/jpeg' } });
    }
    const startedAt = performance.now();
    const file = await exported();
    await clearDatabase();
    await importBackup(file);
    expect(performance.now() - startedAt).toBeLessThan(15_000);
    expect(file.size).toBeGreaterThan(150 * 400_000);
    const last = await (await openDatabase()).get('media', 'm149');
    expect(Buffer.from(last!.bytes).equals(photo)).toBe(true);
    expect(await (await openDatabase()).count('media')).toBe(150);
  }, 60_000);
});

describe('other tabs', () => {
  function watch(): string[] {
    const heard: string[] = [];
    vi.stubGlobal('BroadcastChannel', class {
      constructor(readonly name: string) {}
      postMessage(message: string) { heard.push(`${this.name}: ${message}`); }
      close() {}
    });
    return heard;
  }

  it('hear of a restore when it is done, but not of a failed one', async () => {
    const heard = watch();
    const file = await exported();
    const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new DOMException('broken', 'UnknownError'); });
    await expect(importBackup(file)).rejects.toThrow();
    spy.mockRestore();
    expect(heard).toEqual([]);
    await importBackup(file);
    expect(heard).toEqual(['alphabino: replaced']);
  });

  it('are not needed', async () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    await importBackup(await exported());
  });
});

describe('refused, with the old data untouched:', () => {
  async function expectRefused(file: Blob, reason: string): Promise<void> {
    const before = await contentOfDatabase();
    await expect(importBackup(file)).rejects.toMatchObject({ reason });
    expect(await contentOfDatabase()).toEqual(before);
  }

  it.each([
    ['nothing', ''], ['a text', 'Hallo'], ['a picture', '\x89PNG\r\n'], ['a list', '[]'], ['another JSON file', '{"name":"x"}'],
    ['broken JSON of another app', '{"name":'], ['another app', '{"app":"malen","version":1}'],
    ['the name in the wrong place', '{"__proto__":{"app":"alphabino","version":1}}'],
  ])('%s is no backup', (_name, text) => expectRefused(toFile(text), 'foreign'));

  it('a newer version, whatever else is in it', async () => {
    await expectRefused(toFile({ app: 'alphabino', version: 2, everything: 'else' }), 'newer');
  });

  it('a file that was cut off', async () => {
    const text = await (await exported()).text();
    await expectRefused(toFile(text.slice(0, -100)), 'damaged');
    await expectRefused(toFile(text.slice(0, 60)), 'damaged');
  });

  it('a file the device cannot read', async () => {
    const file = await exported();
    vi.spyOn(Blob.prototype, 'text').mockRejectedValue(new DOMException('gone', 'NotReadableError'));
    await expectRefused(file, 'unreadable');
  });

  it.each<[string, () => void]>([
    ['the text is read', () => { vi.spyOn(Blob.prototype, 'text').mockRejectedValue(new RangeError('Out of memory')); }],
    ['it is taken apart', () => { vi.spyOn(JSON, 'parse').mockImplementation(() => { throw new RangeError('Out of memory'); }); }],
    ['a photo is decoded', () => { vi.spyOn(globalThis, 'atob').mockImplementation(() => { throw new RangeError('Out of memory'); }); }],
  ])('a good file is not called damaged if memory runs out while %s', async (_name, runOut) => {
    const file = await exported();
    const before = await contentOfDatabase();
    runOut();
    await expect(importBackup(file)).rejects.toMatchObject({ reason: 'failed' });
    vi.restoreAllMocks();
    expect(await contentOfDatabase()).toEqual(before);
  });

  it('no space, where the requests only say that they were aborted', async () => {
    const file = await exported();
    const before = await contentOfDatabase();
    const put = IDBObjectStore.prototype.put;
    let count = 0;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      const request = put.apply(this, args);
      if (++count === 6) {
        const { transaction } = this;
        transaction.abort();
        Object.defineProperty(transaction, 'error', { value: new DOMException('full', 'QuotaExceededError') });
      }
      return request;
    });
    await expect(importBackup(file)).rejects.toMatchObject({ reason: 'no-space' });
    vi.restoreAllMocks();
    expect(await contentOfDatabase()).toEqual(before);
  });

  const long = 'x'.repeat(100_000);
  const polluted = JSON.parse('{"__proto__":"de:affe"}') as Json;
  it.each<[string, (json: Json) => void]>([
    ['no version', (j) => { delete j.version; }],
    ['a version that is no number', (j) => { j.version = '1'; }],
    ['version 0', (j) => { j.version = 0; }],
    ['no date', (j) => { delete j.createdAt; }],
    ['an impossible date', (j) => { j.createdAt = '2026-99-99'; }],
    ['no profiles', (j) => { delete j.profiles; }],
    ['profiles that are no list', (j) => { j.profiles = {}; }],
    ['a profile that is null', (j) => { j.profiles[0] = null; }],
    ['a profile twice', (j) => { j.profiles.push(j.profiles[0]); }],
    ['a name that is no text', (j) => { j.profiles[0].name = { toString: 1 }; }],
    ['an empty name', (j) => { j.profiles[0].name = '  '; }],
    ['a very long name', (j) => { j.profiles[0].name = long; }],
    ['a very long id', (j) => { j.profiles[1].id = long; }],
    ['an animal that is a path', (j) => { j.profiles[1].avatar = '../secret'; }],
    ['an avatar without media', (j) => { j.profiles[0].avatar = {}; }],
    ['an unknown way of writing', (j) => { j.profiles[0].caseMode = 'constructor'; }],
    ['no active letter', (j) => { j.profiles[0].active = []; }],
    ['an unknown letter', (j) => { j.profiles[0].active = ['Ä']; }],
    ['a letter twice', (j) => { j.profiles[0].active = ['A', 'A']; }],
    ['a harmful key among the pictures of a child', (j) => { j.profiles[0].standardOverrides = polluted; }],
    ['a harmful key among the letters learnt', (j) => { j.progress[0].progress.states = JSON.parse('{"__proto__":{"stage":1,"lastSeen":1}}'); }],
    ['a stage that does not exist', (j) => { j.progress[0].progress.states.A.stage = 6; }],
    ['half a stage', (j) => { j.progress[0].progress.states.A.stage = 1.5; }],
    ['a negative count', (j) => { j.progress[0].progress.taskCount = -1; }],
    ['a count that is text', (j) => { j.progress[0].progress.missesInRow = '1'; }],
    ['too many latest letters', (j) => { j.progress[0].progress.recent = ['A', 'M', 'A', 'M']; }],
    ['unknown introduced letters', (j) => { j.progress[0].progress.introduced = ['constructor']; }],
    ['progress of nobody', (j) => { j.progress[0].profileId = 'nobody'; }],
    ['progress twice', (j) => { j.progress.push(j.progress[0]); }],
    ['no settings', (j) => { delete j.settings; }],
    ['unknown sound settings', (j) => { j.settings.letterAudio = 'loud'; }],
    ['a harmful key among the standards', (j) => { j.settings.standards = polluted; }],
    ['hidden pictures that are no texts', (j) => { j.settings.hidden = [1]; }],
    ['an own picture with the id of a built-in one', (j) => { j.ownPictures[0].id = 'de:affe'; }],
    ['an own picture for an unknown child', (j) => { j.ownPictures[0].profileIds = ['nobody']; }],
    ['an own picture for one child twice', (j) => { j.ownPictures[0].profileIds = ['a', 'a']; }],
    ['an own picture for something that is no list', (j) => { j.ownPictures[0].profileIds = 'a'; }],
    ['an own picture for null', (j) => { j.ownPictures[0].profileIds = null; }],
    ['an own picture that is only half for all', (j) => { j.ownPictures[0].isForAll = 1; }],
    ['an own picture twice', (j) => { j.ownPictures.push(j.ownPictures[0]); }],
    ['a very long word', (j) => { j.ownPictures[0].word = long; }],
    ['an own picture for no letter', (j) => { j.ownPictures[0].letter = '__proto__'; }],
    ['a photo that is not in the file', (j) => { j.ownPictures[0].image.mediaId = 'nowhere'; }],
    ['a recording as a photo', (j) => { j.ownPictures[0].image.mediaId = 'mmm'; }],
    ['a recording as an avatar', (j) => { j.profiles[0].avatar.mediaId = 'mmm'; }],
    ['a photo as a recording', (j) => { j.recordings[0].mediaId = 'photo'; }],
    ['a recording that is not in the file', (j) => { j.recordings[0].mediaId = 'nowhere'; }],
    ['a recording for no letter', (j) => { j.recordings[0].key = 'letter:Ä'; }],
    ['a recording for something else', (j) => { j.recordings[0].key = '__proto__'; }],
    ['a recording twice', (j) => { j.recordings.push(j.recordings[0]); }],
    ['media twice', (j) => { j.media.push(j.media[0]); }],
    ['media without content', (j) => { delete j.media[0].data; }],
    ['media with broken content', (j) => { j.media[0].data = 'QU*D'; }],
    ['a web page as media', (j) => { j.media[0].mime = 'text/html'; }],
    ['a drawing that could contain scripts', (j) => { j.media[0].mime = 'image/svg+xml'; }],
    ['the same in capitals and with an addition', (j) => { j.media[0].mime = 'IMAGE/SVG+xml;charset=utf-8'; }],
    ['a type with line breaks', (j) => { j.media[0].mime = 'image/png\r\nx: y'; }],
  ])('%s', async (_name, change) => expectRefused(await spoilt(change), 'damaged'));

  it.each([
    ['no space', new DOMException('full', 'QuotaExceededError'), 'no-space'],
    ['another failure', new DOMException('broken', 'UnknownError'), 'failed'],
  ])('%s in the middle of writing', async (_name, error, reason) => {
    const file = await exported();
    const before = await contentOfDatabase();
    const put = IDBObjectStore.prototype.put;
    let count = 0;
    const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (++count === 6) throw error;
      return put.apply(this, args);
    });
    await expect(importBackup(file)).rejects.toMatchObject({ reason });
    spy.mockRestore();
    expect(count).toBe(6);
    expect(await contentOfDatabase()).toEqual(before);
  });

  it('no space at the very end', async () => {
    const file = await exported();
    const before = await contentOfDatabase();
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      const request = put.apply(this, args);
      // The browser gives up by itself, after the last answer.
      if (this.name === 'settings') {
        const { transaction } = this;
        request.addEventListener('success', () => { transaction.abort(); });
        Object.defineProperty(transaction, 'error', { value: new DOMException('full', 'QuotaExceededError') });
      }
      return request;
    });
    await expect(importBackup(file)).rejects.toMatchObject({ reason: 'no-space' });
    vi.restoreAllMocks();
    expect(await contentOfDatabase()).toEqual(before);
  });

  it('no database at all', async () => {
    const backup = await readBackup(await exported());
    vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(() => { throw new DOMException('closed', 'InvalidStateError'); });
    await expect(restoreBackup(backup)).rejects.toMatchObject({ reason: 'failed' });
  });
});

it('counts what restoring would replace', async () => {
  expect(await countStored()).toEqual({ profiles: 2, ownPictures: 2, recordings: 2 });
  await clearDatabase();
  await saveSettings({ ...await getSettings(), letterAudio: 'name' });
  expect(await countStored()).toEqual({ profiles: 0, ownPictures: 0, recordings: 0 });
});

describe('the last way to practise writing', () => {
  beforeEach(clearDatabase);

  it('is part of the backup, and missing for a child that has not chosen yet', async () => {
    const children = [child('mia', { writingVariant: 'trace' }), child('ben', { writingVariant: 'free' }), child('willi')];
    for (const profile of children) await saveProfile(profile);
    const file = await exported();
    await clearDatabase();
    await restoreBackup(await readBackup(file));
    expect(await listProfiles()).toEqual(children);
  });

  it('that nobody can have stored means a damaged file', async () => {
    await saveProfile(child('mia', { writingVariant: 'trace' }));
    const content = await parse(await exported());
    content.profiles[0].writingVariant = 'sleep';
    await expect(readBackup(toFile(content))).rejects.toMatchObject({ reason: 'damaged' });
  });
});
