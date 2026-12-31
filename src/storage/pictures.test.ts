import { beforeEach, describe, expect, it } from 'vitest';
import { bytes, clearDatabase } from './db.testkit';
import { getContent } from '../content';
import type { Letter } from '../content';
import { openDatabase } from './db';
import { loadLibrary } from './library';
import { setRecording } from './media';
import type { NewMedia } from './media';
import { deleteOwnPicture, listOwnPictures, loadLetterSettings, saveOwnPicture, setHidden, setStandard } from './pictures';
import type { OwnPicture } from './pictures';
import { listProfiles, saveProfile } from './profiles';
import type { Profile } from './profiles';
import { changeSettings, getSettings, saveSettings } from './settings';

const content = getContent('de');
const photo = (id: string): NewMedia => ({ id, bytes: bytes(1), mime: 'image/jpeg' });
const willi: OwnPicture = { id: 'own:willi', letter: 'W', word: 'Willi', image: { mediaId: 'm1' } };
const child = (id: string, standardOverrides: Profile['standardOverrides']): Profile => ({
  id, name: 'Mia', avatar: 'fuchs', caseMode: 'both', active: ['W'], standardOverrides,
});
const defaults = { letterAudio: 'sound' as const, standards: {}, hidden: [] as string[] };
const of = async (letter: Letter) => (await loadLetterSettings(content)).find((l) => l.letter === letter)!;
const standardOf = async (letter: Letter) => (await of(letter)).pictures.filter((p) => p.isStandard).map((p) => p.id);
const mediaIds = async () => (await openDatabase()).getAllKeys('media');

beforeEach(clearDatabase);

describe('own pictures', () => {
  it('are saved together with their photo', async () => {
    await saveOwnPicture(willi, { photo: photo('m1') });
    expect(await listOwnPictures()).toEqual([willi]);
    expect(await mediaIds()).toEqual(['m1']);
    expect((await getSettings()).standards).toEqual({});
  });

  it('become the standard at once if wanted, keeping other settings', async () => {
    await saveSettings({ ...defaults, letterAudio: 'name', standards: { A: 'de:apfel' } });
    await saveOwnPicture(willi, { photo: photo('m1'), asStandard: true });
    expect(await getSettings()).toEqual({ letterAudio: 'name', standards: { A: 'de:apfel', W: 'own:willi' }, hidden: [] });
  });

  it('are there once after saving twice', async () => {
    await Promise.all([1, 2].map(() => saveOwnPicture(willi, { photo: photo('m1') })));
    expect(await listOwnPictures()).toEqual([willi]);
    expect(await mediaIds()).toEqual(['m1']);
  });

  it('lose the old photo when they get another one', async () => {
    await saveOwnPicture(willi, { photo: photo('m1') });
    await saveOwnPicture({ ...willi, image: { mediaId: 'm2' } }, { photo: photo('m2') });
    expect(await mediaIds()).toEqual(['m2']);
  });

  it('leave nothing behind that points to them when deleted', async () => {
    await saveOwnPicture(willi, { photo: photo('m1'), asStandard: true });
    await saveProfile(child('a', { W: 'own:willi', A: 'de:apfel' }));
    await saveProfile(child('b', { W: 'de:wolf' }));
    await deleteOwnPicture('own:willi', content);
    expect((await getSettings()).standards).toEqual({});
    expect((await listProfiles()).map((p) => p.standardOverrides)).toEqual([{ A: 'de:apfel' }, { W: 'de:wolf' }]);
    expect(await mediaIds()).toEqual([]);
    expect(await standardOf('W')).toEqual(['de:wal']);
  });

  it('bring back the first built-in picture when the last visible one is deleted', async () => {
    await saveOwnPicture(willi, { photo: photo('m1') });
    for (const id of ['de:wal', 'de:wolf', 'de:wolke', 'de:wurm', 'de:affe']) await setHidden(id, true, content);
    await deleteOwnPicture('own:willi', content);
    expect((await getSettings()).hidden).toEqual(['de:wolf', 'de:wolke', 'de:wurm', 'de:affe']);
  });
});

describe('hiding', () => {
  it('hides and shows again', async () => {
    expect(await setHidden('de:wolf', true, content)).toBe(true);
    expect(await setHidden('de:wolf', true, content)).toBe(true);
    expect((await getSettings()).hidden).toEqual(['de:wolf']);
    expect(await setHidden('de:wolf', false, content)).toBe(true);
    expect((await getSettings()).hidden).toEqual([]);
  });

  it('refuses for the last visible picture, also for simultaneous calls', async () => {
    expect(await setHidden('de:qualle', true, content)).toBe(false);
    expect(await Promise.all(['de:yak', 'de:yoga'].map((id) => setHidden(id, true, content)))).toEqual([true, false]);
    expect((await getSettings()).hidden).toEqual(['de:yak']);
  });

  it('counts own pictures as visible', async () => {
    await saveOwnPicture({ ...willi, letter: 'Q' }, { photo: photo('m1') });
    expect(await setHidden('de:qualle', true, content)).toBe(true);
    expect(await standardOf('Q')).toEqual(['own:willi']);
  });

  it('of a standard clears it everywhere, so the next one takes over', async () => {
    await saveSettings({ ...defaults, standards: { W: 'de:wolf', A: 'de:apfel' } });
    await saveProfile(child('a', { W: 'de:wolf' }));
    await setHidden('de:wolf', true, content);
    expect((await getSettings()).standards).toEqual({ A: 'de:apfel' });
    expect((await listProfiles())[0].standardOverrides).toEqual({});
    expect(await standardOf('W')).toEqual(['de:wal']);
  });

  it('that is refused leaves the standard alone', async () => {
    await saveSettings({ ...defaults, standards: { Q: 'de:qualle' } });
    await setHidden('de:qualle', true, content);
    expect((await getSettings()).standards).toEqual({ Q: 'de:qualle' });
  });
});

describe('the standard', () => {
  it('is exactly one, and the same as in the game', async () => {
    expect(await standardOf('W')).toEqual(['de:wal']);
    await setStandard('W', 'de:wurm');
    expect(await standardOf('W')).toEqual(['de:wurm']);
    expect((await loadLibrary(child('a', {}), content)).standards.W.id).toBe('de:wurm');
  });

  it('is visible, even if it was hidden before', async () => {
    await setHidden('de:wurm', true, content);
    await setStandard('W', 'de:wurm');
    expect((await getSettings()).hidden).toEqual([]);
  });
});

describe('loadLetterSettings', () => {
  it('lists every letter with its pictures and recordings', async () => {
    await saveProfile(child('a', {}));
    await saveOwnPicture(willi, { photo: photo('m1') });
    await setHidden('de:wolf', true, content);
    await setRecording('letter:W', 'r1');
    await setRecording('picture:own:willi', 'r2');
    const all = await loadLetterSettings(content);
    expect(all.map((l) => l.letter)).toEqual(content.letters);
    expect(all.filter((l) => l.sound !== null).map((l) => [l.letter, l.sound])).toEqual([['W', 'r1']]);
    const { pictures } = await of('W');
    expect(pictures.map((p) => p.word)).toEqual(['Wal', 'Wolf', 'Wolke', 'Wurm', 'Willi']);
    expect(pictures[0]).toEqual({
      id: 'de:wal', letter: 'W', word: 'Wal', image: 'pictures/wal.svg', recording: null,
      isOwn: false, audience: 'all', isUndecided: false, seenBy: ['a'], standardFor: ['a'], isHidden: false, isStandard: true,
    });
    expect(pictures[1].isHidden).toBe(true);
    expect(pictures[4]).toEqual({
      ...willi, isOwn: true, audience: 'all', isUndecided: true, seenBy: ['a'], standardFor: [], isHidden: false, isStandard: false, recording: 'r2',
    });
  });

  it('shows the first picture as visible when the storage says that all are hidden, like the game', async () => {
    await saveSettings({ ...defaults, hidden: ['de:yak', 'de:yoga'] });
    expect((await of('Y')).pictures.map((p) => [p.isHidden, p.isStandard])).toEqual([[false, true], [true, false]]);
  });
});

it('changes of the settings build on the newest state', async () => {
  const results = await Promise.all([
    changeSettings((s) => ({ ...s, letterAudio: 'name' })),
    changeSettings((s) => ({ ...s, hidden: ['de:wolf'] })),
  ]);
  expect(results[1]).toEqual({ letterAudio: 'name', standards: {}, hidden: ['de:wolf'] });
  expect(await getSettings()).toEqual(results[1]);
});
