import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bytes, clearDatabase, deleteMedia, putMedia } from './db.testkit';
import type { Progress } from '../learning/progress';
import { getContent } from '../content';
import { openDatabase } from './db';
import { newId, newOwnPictureId } from './ids';
import {
  changeWithMedia, getMediaUrl, getRecording, saveRecording, setRecording,
} from './media';
import { deleteOwnPicture, listOwnPictures, saveOwnPicture } from './pictures';
import type { OwnPicture } from './pictures';
import { changeProfile, deleteProfile, listProfiles, saveProfile } from './profiles';
import type { Profile } from './profiles';
import { deleteProgress, loadProgress, saveProgress } from './progress';
import { getSettings, saveSettings } from './settings';

const profile = (id: string, change: Partial<Profile> = {}): Profile => ({
  id, name: 'Mia', avatar: 'fuchs', caseMode: 'both', active: ['A', 'M'], standardOverrides: {}, ...change,
});
const progress = (taskCount: number): Progress => ({
  states: { A: { stage: 2, lastSeen: 1 } }, introduced: ['A'], taskCount, missesInRow: 0, recent: ['A'],
});
const willi = (mediaId: string, change: Partial<OwnPicture> = {}): OwnPicture => ({
  id: 'own:willi', letter: 'W', word: 'Willi', image: { mediaId }, ...change,
});
const mediaCount = async () => (await openDatabase()).count('media');

beforeEach(clearDatabase);
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('profiles', () => {
  it('saves, changes and lists profiles in the order they were created', async () => {
    await saveProfile(profile('z'));
    await saveProfile(profile('a', { name: 'Ben' }));
    await saveProfile(profile('z', { name: 'Mia Marie' }));
    expect(await listProfiles()).toEqual([profile('z', { name: 'Mia Marie' }), profile('a', { name: 'Ben' })]);
  });

  it('deletes a profile with its progress and keeps the others', async () => {
    for (const id of ['a', 'ab']) {
      await saveProfile(profile(id));
      await saveProgress(id, 'letters', progress(1));
      await saveProgress(id, 'words', progress(2));
    }
    await deleteProfile('a');
    expect(await listProfiles()).toEqual([profile('ab')]);
    expect(await loadProgress('a', 'letters')).toBeUndefined();
    expect(await loadProgress('a', 'words')).toBeUndefined();
    expect(await loadProgress('ab', 'letters')).toEqual(progress(1));
  });

  it('deletes the photo when it is replaced or its profile goes', async () => {
    const [first, second] = [await putMedia(bytes(1), 'image/jpeg'), await putMedia(bytes(2), 'image/jpeg')];
    await saveProfile(profile('a', { avatar: { mediaId: first } }));
    await saveProfile(profile('a', { avatar: { mediaId: second } }));
    await expect(getMediaUrl(first)).rejects.toThrow();
    await expect(getMediaUrl(second)).resolves.toMatch(/^blob:/);
    await deleteProfile('a');
    expect(await mediaCount()).toBe(0);
  });

  it('stores a new photo together with the profile', async () => {
    const photo = (id: string) => ({ id, bytes: bytes(1), mime: 'image/jpeg' });
    await saveProfile(profile('a', { avatar: { mediaId: 'p1' } }), photo('p1'));
    await expect(getMediaUrl('p1')).resolves.toMatch(/^blob:/);
    await changeProfile('a', (p) => ({ ...p, avatar: { mediaId: 'p2' } }), photo('p2'));
    await expect(getMediaUrl('p2')).resolves.toMatch(/^blob:/);
    expect(await mediaCount()).toBe(1);
    await expect(changeProfile('gone', (p) => p, photo('p3'))).rejects.toThrow('gone');
    expect(await mediaCount()).toBe(1);
  });

  it('keeps a photo that something else still uses', async () => {
    const photo = await putMedia(bytes(1), 'image/jpeg');
    await saveProfile(profile('a', { avatar: { mediaId: photo } }));
    await saveOwnPicture(willi(photo));
    await deleteProfile('a');
    expect(await mediaCount()).toBe(1);
  });
});

describe('changing a profile', () => {
  it('builds every change on the newest state, even for simultaneous calls', async () => {
    await saveProfile(profile('a'));
    const results = await Promise.all([
      changeProfile('a', (p) => ({ ...p, active: [...p.active, 'O'] })),
      changeProfile('a', (p) => ({ ...p, active: [...p.active, 'S'] })),
      changeProfile('a', (p) => ({ ...p, caseMode: 'upper' })),
    ]);
    const expected = profile('a', { active: ['A', 'M', 'O', 'S'], caseMode: 'upper' });
    expect(results[2]).toEqual(expected);
    expect(await listProfiles()).toEqual([expected]);
  });

  it('deletes a photo only when it is replaced', async () => {
    const photo = await putMedia(bytes(1), 'image/jpeg');
    await saveProfile(profile('a', { avatar: { mediaId: photo } }));
    await changeProfile('a', (p) => ({ ...p, name: 'Ben' }));
    expect(await mediaCount()).toBe(1);
    await changeProfile('a', (p) => ({ ...p, avatar: 'igel' }));
    expect(await mediaCount()).toBe(0);
  });

  it('rejects for a child that is gone, and does not bring it back', async () => {
    await expect(changeProfile('a', (p) => p)).rejects.toThrow();
    expect(await listProfiles()).toEqual([]);
  });
});

describe('a profile of version 1.0 with the mixed way of writing', () => {
  const old = (id: string) => ({ ...profile(id), caseMode: 'mixed' as Profile['caseMode'] });

  it('is read as one with both forms', async () => {
    await saveProfile(old('a'));
    await saveProfile(profile('b', { caseMode: 'lower' }));
    expect(await listProfiles()).toEqual([profile('a', { caseMode: 'both' }), profile('b', { caseMode: 'lower' })]);
  });

  it('is changed on that basis, and stored so', async () => {
    await saveProfile(old('a'));
    expect(await changeProfile('a', (p) => ({ ...p, name: `Mia ${p.caseMode}` }))).toEqual(profile('a', { name: 'Mia both' }));
    expect(await (await openDatabase()).getAll('profiles')).toEqual([profile('a', { name: 'Mia both' })]);
  });
});

describe('progress', () => {
  beforeEach(async () => { for (const id of ['a', 'b']) await saveProfile(profile(id)); });

  it('of a child that was deleted meanwhile does not come back', async () => {
    await saveProgress('a', 'letters', progress(1));
    // Both are on their way at the same time, in this order.
    await Promise.all([deleteProfile('a'), saveProgress('a', 'letters', progress(2))]);
    await saveProgress('a', 'words', progress(3));
    expect(await (await openDatabase()).count('progress')).toBe(0);
    await saveProgress('b', 'letters', progress(4));
    expect(await loadProgress('b', 'letters')).toEqual(progress(4));
  });

  it('is deleted for one mode of one child', async () => {
    for (const [id, mode] of [['a', 'letters'], ['a', 'words'], ['b', 'letters']]) await saveProgress(id, mode, progress(1));
    await deleteProgress('a', 'letters');
    expect(await loadProgress('a', 'letters')).toBeUndefined();
    expect(await loadProgress('a', 'words')).toEqual(progress(1));
    expect(await loadProgress('b', 'letters')).toEqual(progress(1));
  });

  it('is kept apart by profile and mode', async () => {
    await saveProgress('a', 'letters', progress(1));
    await saveProgress('a', 'words', progress(2));
    await saveProgress('b', 'letters', progress(3));
    expect(await loadProgress('a', 'letters')).toEqual(progress(1));
    expect(await loadProgress('a', 'words')).toEqual(progress(2));
    expect(await loadProgress('b', 'letters')).toEqual(progress(3));
    expect(await loadProgress('b', 'words')).toBeUndefined();
  });
});

describe('settings', () => {
  it('has defaults that callers cannot spoil', async () => {
    const defaults = { letterAudio: 'sound', standards: {}, hidden: [] };
    (await getSettings()).hidden.push('de:affe');
    expect(await getSettings()).toEqual(defaults);
  });

  it('saves and loads', async () => {
    const settings = { letterAudio: 'name' as const, standards: { W: 'own:willi' }, hidden: ['de:affe'] };
    await saveSettings(settings);
    expect(await getSettings()).toEqual(settings);
  });
});

describe('media', () => {
  it('stores an ArrayBuffer with its MIME type', async () => {
    const id = await putMedia(bytes(1, 2, 3), 'audio/mp4');
    const stored = await (await openDatabase()).get('media', id);
    expect(stored?.bytes).toBeInstanceOf(ArrayBuffer);
    const blob = await (await fetch(await getMediaUrl(id))).blob();
    expect(blob.type).toBe('audio/mp4');
    expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([1, 2, 3]);
  });

  it('creates one URL per id, even for simultaneous calls', async () => {
    const create = vi.spyOn(URL, 'createObjectURL');
    const id = await putMedia(bytes(1), 'image/jpeg');
    const [a, b] = await Promise.all([getMediaUrl(id), getMediaUrl(id)]);
    expect([b, await getMediaUrl(id)]).toEqual([a, a]);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('rejects an unknown id', async () => {
    await expect(getMediaUrl('missing')).rejects.toThrow('missing');
  });

  it('revokes the URL on deletion, even one still being created', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    const id = await putMedia(bytes(1), 'image/jpeg');
    const pending = getMediaUrl(id);
    await deleteMedia(id);
    const url = await pending;
    await vi.waitFor(() => expect(revoke).toHaveBeenCalledWith(url));
    await expect(getMediaUrl(id)).rejects.toThrow();
  });
});

describe('own pictures and recordings', () => {
  it('saves and lists own pictures in the order they were added', async () => {
    const one = willi('m1');
    const two = willi('m2', { id: 'own:a', word: 'Wanda' });
    await saveOwnPicture(one);
    await saveOwnPicture(two);
    expect(await listOwnPictures()).toEqual([one, two]);
  });

  it('deletes image and recording with the picture and revokes their URLs', async () => {
    const [image, sound] = [await putMedia(bytes(1), 'image/jpeg'), await putMedia(bytes(2), 'audio/mp4')];
    await saveOwnPicture(willi(image));
    await setRecording('picture:own:willi', sound);
    const urls = [await getMediaUrl(image), await getMediaUrl(sound)];
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    await deleteOwnPicture('own:willi', getContent('de'));
    expect(await listOwnPictures()).toEqual([]);
    expect(await getRecording('picture:own:willi')).toBeNull();
    expect(await mediaCount()).toBe(0);
    await vi.waitFor(() => expect(revoke.mock.calls.flat().sort()).toEqual([...urls].sort()));
  });

  it('deletes the old image when it is replaced', async () => {
    const [first, second] = [await putMedia(bytes(1), 'image/jpeg'), await putMedia(bytes(2), 'image/jpeg')];
    await saveOwnPicture(willi(first));
    await saveOwnPicture(willi(second));
    await expect(getMediaUrl(first)).rejects.toThrow();
    expect(await mediaCount()).toBe(1);
  });

  it('replaces and clears recordings together with their media', async () => {
    const [first, second] = [await putMedia(bytes(1), 'audio/mp4'), await putMedia(bytes(2), 'audio/mp4')];
    expect(await getRecording('letter:A')).toBeNull();
    await setRecording('letter:A', first);
    await setRecording('letter:A', first);
    expect(await getRecording('letter:A')).toBe(first);
    expect(await mediaCount()).toBe(1 + 1);
    await setRecording('letter:A', second);
    expect(await getRecording('letter:A')).toBe(second);
    await expect(getMediaUrl(first)).rejects.toThrow();
    await setRecording('letter:A', null);
    expect(await getRecording('letter:A')).toBeNull();
    expect(await mediaCount()).toBe(0);
  });

  it('stores a recording together with its media and replaces the one before', async () => {
    const recording = (id: string) => ({ id, bytes: bytes(1), mime: 'audio/mp4' });
    await saveRecording('letter:M', recording('r1'));
    await saveRecording('letter:M', recording('r2'));
    expect(await getRecording('letter:M')).toBe('r2');
    expect(await mediaCount()).toBe(1);
  });

  it('changes nothing when a save fails half-way', async () => {
    const image = await putMedia(bytes(1), 'image/jpeg');
    await saveOwnPicture(willi(image));
    await expect(changeWithMedia(async (tx) => {
      await tx.objectStore('ownPictures').clear();
      throw new Error('half-way');
    })).rejects.toThrow('half-way');
    expect(await listOwnPictures()).toEqual([willi(image)]);
    expect(await mediaCount()).toBe(1);
  });
});

describe('connection', () => {
  it('makes way for a newer app version and reopens afterwards', async () => {
    await saveProfile(profile('a'));
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase('alphabino');
      request.onsuccess = () => resolve();
      request.onblocked = () => reject(new Error('blocked'));
    });
    expect(await listProfiles()).toEqual([]);
  });
});

describe('ids', () => {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it('are unique, and own pictures have their own prefix', () => {
    expect(newId()).toMatch(uuid);
    expect(newOwnPictureId()).toMatch(/^own:[0-9a-f-]{36}$/);
  });

  it('work without a secure context', () => {
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
    expect(newId()).toMatch(uuid);
    expect(newId()).not.toBe(newId());
  });
});
