import 'fake-indexeddb/auto';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dumpDatabase, putDatabase } from '../../saved-states/database';
import type { DatabaseDump } from '../../saved-states/database';
import { mediaOf, recordsOf, savedStates } from '../../saved-states';
import type { Expected } from '../../saved-states';
import { getContent } from '../content';
import type { Letter } from '../content';
import { CASE_MODES, choiceOf, withChoice } from '../learning/case-mode';
import type { Progress } from '../learning/progress';
import { resultsOf } from '../learning/statistics';
import type { Ways } from '../learning/ways';
import { audienceOf, isUndecided } from './audience';
import { countStored, exportBackup, importBackup } from './backup';
import { openDatabase } from './db';
import { loadLibrary } from './library';
import { getMediaUrl, getRecording } from './media';
import type { RecordingKey } from './media';
import { assignUndecided, listOwnPictures, loadLetterSettings, saveOwnPicture } from './pictures';
import { changeProfile, listProfiles } from './profiles';
import type { Profile } from './profiles';
import { answerSaver, loadWays } from './progress';
import type { Exercise } from './progress';
import { getSettings } from './settings';

const content = getContent('de');
const letterMode = { modeId: 'letters' };
/** Everything that has a progress of its own, by the start of its keys. */
const exercises: Record<string, Exercise> = {
  letters: letterMode,
  'write:free': { modeId: 'write', variant: 'free' },
  'write:trace': { modeId: 'write', variant: 'trace' },
};

/** By child, exercise and way of writing. */
type AllProgress = Record<string, Record<string, Ways>>;

/**
 * Every progress record of a frozen file, complete, where the app has to find
 * it: with the counts of each day, the streaks, and what it remembers to choose
 * the next letter. Reads the file and not the storage, so that a conversion of
 * the database that loses any of it is noticed.
 */
function progressIn(records: { profileId: string; modeId: string; progress: Progress }[], childIds: string[]): AllProgress {
  const at = (id: string, key: string) => records.find((r) => r.profileId === id && r.modeId === key)?.progress;
  const all = Object.fromEntries(childIds.map((id) => [id, Object.fromEntries(Object.keys(exercises).map((start) => [start, Object.fromEntries(
    // Until version 1.2 there was one record for all ways of writing.
    CASE_MODES.map((way) => [way, at(id, `${start}:${way}`) ?? at(id, start)]).filter(([, progress]) => progress),
  )]))]));
  // Nothing in the file is left out here.
  const known = Object.keys(exercises).flatMap((start) => [start, ...CASE_MODES.map((way) => `${start}:${way}`)]);
  expect(known).toEqual(expect.arrayContaining(records.map((r) => r.modeId)));
  expect(childIds).toEqual(expect.arrayContaining(records.map((r) => r.profileId)));
  return all;
}
const progressInDatabase = (dump: DatabaseDump): AllProgress => progressIn(
  recordsOf(dump, 'progress').map(({ key, value }) => ({ profileId: (key as string[])[0], modeId: (key as string[])[1], progress: value as Progress })),
  recordsOf(dump, 'profiles').map(({ value }) => (value as Profile).id),
);
function progressInBackup(file: Uint8Array): AllProgress {
  const { progress, profiles } = JSON.parse(Buffer.from(file).toString());
  return progressIn(progress, profiles.map((p: Profile) => p.id));
}
/** The same as the app loads it. */
async function progressFound(): Promise<AllProgress> {
  const children = await listProfiles();
  return Object.fromEntries(await Promise.all(children.map(async ({ id }) => [id, Object.fromEntries(
    await Promise.all(Object.entries(exercises).map(async ([start, exercise]) => [start, await loadWays(id, exercise)])),
  )])));
}

/** A progress in short, for whoever reads `expected.json`. */
const waysText = (ways: Ways): Expected['children'][number]['progress'] => Object.fromEntries(Object.entries(ways).map(([way, progress]) => {
  const results = resultsOf(progress.statistics, content.letters);
  return [way, {
    tasks: progress.taskCount,
    stages: Object.entries(progress.states).sort().map(([letter, { stage }]) => `${letter}${stage}`).join(' '),
    answers: results.filter((r) => r.right + r.wrong > 0).map((r) => `${r.letter} ${r.right}:${r.wrong}`).join(', '),
    known: results.filter((r) => r.isKnown).map((r) => r.letter).join(''),
  }];
}));

async function mediaText(id: string): Promise<string> {
  const { mime, bytes } = (await (await openDatabase()).get('media', id))!;
  // The app can use it, too.
  expect((await (await fetch(await getMediaUrl(id))).arrayBuffer()).byteLength).toBe(bytes.byteLength);
  return `${mime}, ${bytes.byteLength} bytes`;
}

/** Everything the app finds in its storage, in the form of `expected.json`. */
async function found(): Promise<Expected> {
  const [profiles, own, settings] = [await listProfiles(), await listOwnPictures(), await getSettings()];
  const nameOf = (id: string) => profiles.find((p) => p.id === id)!.name;
  const wordOf = (id: string) => [...content.pictures, ...own].find((p) => p.id === id)!.word;
  const wordsOf = (ids: Partial<Record<Letter, string>>) => Object.fromEntries(Object.entries(ids).sort().map(([letter, id]) => [letter, wordOf(id)]));
  const recordingOf = async (key: RecordingKey) => {
    const id = await getRecording(key);
    return id === null ? null : mediaText(id);
  };
  const recordings = async (entries: [string, RecordingKey][]) => Object.fromEntries(
    (await Promise.all(entries.map(async ([name, key]) => [name, await recordingOf(key)] as [string, string | null]))).filter(([, text]) => text !== null),
  ) as Record<string, string>;

  return {
    children: await Promise.all(profiles.map(async (profile): Promise<Expected['children'][number]> => {
      const { standards, byLetter } = await loadLibrary(profile, content);
      const seen = new Set(Object.values(byLetter).flat().map((p) => p.id));
      const [free, trace] = await Promise.all(['write:free', 'write:trace'].map(async (start) => waysText(await loadWays(profile.id, exercises[start]))));
      const usual = (letter: Letter) => content.pictures.find((p) => p.letter === letter)!.id;
      return {
        name: profile.name,
        avatar: typeof profile.avatar === 'string' ? profile.avatar : await mediaText(profile.avatar.mediaId),
        lastChoice: choiceOf(profile),
        active: profile.active.join(''),
        sees: own.filter((p) => seen.has(p.id)).map((p) => p.word),
        standards: wordsOf(Object.fromEntries(Object.values(standards).filter((p) => p.id !== usual(p.letter)).map((p) => [p.letter, p.id]))),
        progress: waysText(await loadWays(profile.id, letterMode)),
        // Missing in what comes from before version 2.0.
        lastVariant: profile.writingVariant,
        writing: Object.keys({ ...free, ...trace }).length > 0 ? { free, trace } : undefined,
      };
    })),
    ownPictures: await Promise.all(own.map(async (picture) => {
      const audience = audienceOf(picture);
      return {
        letter: picture.letter,
        word: picture.word,
        photo: await mediaText(picture.image.mediaId),
        for: isUndecided(picture) ? 'undecided' : audience === 'all' ? audience : audience.map(nameOf),
        recording: await recordingOf(`picture:${picture.id}`),
      };
    })),
    sounds: await recordings(content.letters.map((letter) => [letter, `letter:${letter}`])),
    words: await recordings(content.pictures.map((p) => [p.word, `picture:${p.id}`])),
    letterAudio: settings.letterAudio,
    hidden: settings.hidden.map(wordOf),
    generalStandards: wordsOf(settings.standards),
    mediaCount: await (await openDatabase()).count('media'),
  };
}

const toFile = (bytes: Uint8Array<ArrayBuffer>): Blob => new Blob([bytes], { type: 'application/json' });

/** The photos and recordings of a backup, like `mediaOf` those of a database. */
const mediaIn = (backup: Uint8Array): ReturnType<typeof mediaOf> =>
  Object.fromEntries((JSON.parse(Buffer.from(backup).toString()).media as { id: string; mime: string; data: string }[])
    .map(({ id, mime, data }) => [id, { mime, bytes: { $bytes: data } }]));

const emptyDevice = (): Promise<void> => new Promise((resolve, reject) => {
  const request = indexedDB.deleteDatabase('alphabino');
  request.onsuccess = () => resolve();
  request.onerror = () => reject(request.error);
});

/** Lets the write number `failing` go wrong. */
function failWrite(failing: number): { count(): number } {
  const put = IDBObjectStore.prototype.put;
  let count = 0;
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
    if (++count === failing) throw new DOMException('full', 'QuotaExceededError');
    return put.apply(this, args);
  });
  return { count: () => count };
}

afterEach(() => { vi.restoreAllMocks(); });

it('there is a saved state of every version that was published, and of the one to be published next', () => {
  const versions = savedStates.map((s) => s.version);
  expect(versions).toEqual(expect.arrayContaining(['1.0', '1.1', '1.2', '2.0']));
  // The version the app shows. The last number is for repairs that change nothing about what is stored.
  const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };
  expect(versions.at(-1), 'npm run freeze, see saved-states/README.md').toBe(version.replace(/\.\d+$/, ''));
});

describe.each(savedStates)('the saved state of version $version', ({ folder, database, backup, expected }) => {
  it('was never changed', () => {
    const sums = readFileSync(new URL('SHA256SUMS', folder), 'utf8').trim().split('\n').map((line) => line.split('  '));
    expect(sums.map(([, name]) => name)).toEqual(['backup.json', 'database.json']);
    for (const [sum, name] of sums) {
      expect(createHash('sha256').update(readFileSync(new URL(name, folder))).digest('hex'), name).toBe(sum);
    }
  });

  describe('as the old version left it on the device', () => {
    /** Beside a progress for each way of writing, the one from before stays. */
    const oldProgress = (dump: DatabaseDump) => recordsOf(dump, 'progress').filter(({ key }) => (key as string[])[1] === 'letters');

    it('is complete, and reading it changes nothing', async () => {
      await putDatabase(database);
      await openDatabase();
      const opened = await dumpDatabase();
      // Only a new version of the database may have converted something.
      if (opened.version === database.version) expect(opened).toEqual(database);
      expect(mediaOf(opened)).toEqual(mediaOf(database));

      expect(await found()).toEqual(expected);
      // Whatever became of the records in a new version of the database.
      expect(await progressFound()).toEqual(progressInDatabase(database));
      await loadLetterSettings(content);
      expect(await countStored()).toEqual({
        profiles: expected.children.length,
        ownPictures: expected.ownPictures.length,
        recordings: recordsOf(database, 'recordings').length,
      });
      expect(await exportBackup()).toMatchObject({ missing: 0 });
      expect(await dumpDatabase()).toEqual(opened);
    });

    it('loses nothing when the children play on, in all exercises and ways of writing', async () => {
      await putDatabase(database);
      const children = await listProfiles();
      const before = progressInDatabase(database);
      const day = '2027-01-05';
      for (const { id, active } of children) {
        for (const exercise of Object.values(exercises)) {
          const save = answerSaver(id, exercise, { order: content.introOrder, active });
          for (const way of CASE_MODES) await save({ way, letter: active[0], isRight: true, day });
        }
        await changeProfile(id, (p) => withChoice(p, 'mixed'));
      }
      const after = await found();
      expect(after).toEqual({
        ...expected,
        children: expected.children.map((child, i) => ({
          ...child, lastChoice: 'mixed', progress: after.children[i].progress, writing: after.children[i].writing,
        })),
      });
      const now = await progressFound();
      for (const { id, active: [letter] } of children) {
        for (const start of Object.keys(exercises)) {
          for (const way of CASE_MODES) {
            const { [way]: old = { states: {}, introduced: [], taskCount: 0, missesInRow: 0, recent: [] } as Progress } = before[id][start];
            const own = now[id][start][way]!;
            expect(own.taskCount).toBe(old.taskCount + 1);
            // Only what was answered has changed; more letters may have been introduced.
            expect(own.introduced.slice(0, old.introduced.length)).toEqual(old.introduced);
            expect({ ...own.states, [letter]: undefined }).toEqual({ ...old.states, [letter]: undefined });
            expect(own.statistics!.days).toEqual({ ...old.statistics?.days, [day]: { [letter]: [1, 0] } });
            expect({ ...own.statistics!.streaks, [letter]: undefined }).toEqual({ ...old.statistics?.streaks, [letter]: undefined });
          }
        }
      }
      const dump = await dumpDatabase();
      expect(mediaOf(dump)).toEqual(mediaOf(database));
      expect(oldProgress(dump)).toEqual(oldProgress(database));
    });

    it('keeps all photos and recordings when parents say for whom the pictures are and change a word', async () => {
      await putDatabase(database);
      const [first] = await listProfiles();
      const undecided = expected.ownPictures.filter((p) => p.for === 'undecided').length;
      expect(await assignUndecided([first.id], content)).toBe(undecided);
      const { id, letter, image } = (await listOwnPictures())[0];
      await saveOwnPicture({ id, letter, word: 'Wilhelm', image });
      expect((await found()).ownPictures).toEqual(expected.ownPictures.map((picture, i) => ({
        ...picture, word: i === 0 ? 'Wilhelm' : picture.word, for: picture.for === 'undecided' ? [first.name] : picture.for,
      })));
      expect(mediaOf(await dumpDatabase())).toEqual(mediaOf(database));
    });

    it('stays as it was if opening it fails, and can be opened the next time', async () => {
      await putDatabase(database);
      // As soon as a new version of the database converts something, this stops it.
      const broken = () => { throw new DOMException('full', 'QuotaExceededError'); };
      const spies = [
        ...(['put', 'add', 'delete', 'clear', 'createIndex'] as const).map((method) => vi.spyOn(IDBObjectStore.prototype, method).mockImplementation(broken)),
        ...(['createObjectStore', 'deleteObjectStore'] as const).map((method) => vi.spyOn(IDBDatabase.prototype, method).mockImplementation(broken)),
        ...(['update', 'delete'] as const).map((method) => vi.spyOn(IDBCursor.prototype, method).mockImplementation(broken)),
      ];
      await openDatabase().catch(() => {});
      spies.forEach((spy) => spy.mockRestore());
      expect(await dumpDatabase()).toEqual(database);
      expect(await found()).toEqual(expected);
      expect(await progressFound()).toEqual(progressInDatabase(database));
    });

    it('comes back completely from a backup made after the update', async () => {
      await putDatabase(database);
      const { file, missing } = await exportBackup();
      expect(missing).toBe(0);
      await emptyDevice();
      await importBackup(file);
      expect(await found()).toEqual(expected);
      expect(await progressFound()).toEqual(progressInDatabase(database));
      expect(mediaOf(await dumpDatabase())).toEqual(mediaOf(database));
    });
  });

  describe('as a backup', () => {
    it('is restored completely, exported and restored again', async () => {
      await emptyDevice();
      await importBackup(toFile(backup));
      expect(await found()).toEqual(expected);
      expect(await progressFound()).toEqual(progressInBackup(backup));
      const restored = await dumpDatabase();
      expect(mediaOf(restored)).toEqual(mediaIn(backup));
      // Both files are from the same moment.
      expect(mediaOf(restored)).toEqual(mediaOf(database));
      expect(progressInBackup(backup)).toEqual(progressInDatabase(database));

      const again = await exportBackup();
      expect(again.missing).toBe(0);
      expect(mediaIn(new Uint8Array(await again.file.arrayBuffer()))).toEqual(mediaIn(backup));
      await emptyDevice();
      await importBackup(again.file);
      expect(await dumpDatabase()).toEqual(restored);
      expect(await found()).toEqual(expected);
      expect(await progressFound()).toEqual(progressInBackup(backup));
    });

    it('that cannot be stored completely leaves the state on the device as it was', async () => {
      await putDatabase(database);
      await openDatabase();
      const before = await dumpDatabase();
      const json = JSON.parse(backup.toString());
      const writes = ['profiles', 'progress', 'ownPictures', 'recordings', 'media'].reduce((sum, name) => sum + json[name].length, 1);
      for (const failing of [1, Math.ceil(writes / 2), writes]) {
        const spy = failWrite(failing);
        await expect(importBackup(toFile(backup))).rejects.toMatchObject({ reason: 'no-space' });
        expect(spy.count()).toBe(failing);
        vi.restoreAllMocks();
        expect(await dumpDatabase()).toEqual(before);
      }
      expect(await found()).toEqual(expected);
    });
  });
});
