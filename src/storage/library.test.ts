import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bytes, clearDatabase, putMedia } from './db.testkit';
import { getContent } from '../content';
import { loadLibrary } from './library';
import { getMediaUrl } from './media';
import { deleteOwnPicture, saveOwnPicture } from './pictures';
import type { Profile } from './profiles';
import { saveSettings } from './settings';

const content = getContent('de');
const child: Profile = {
  id: 'a', name: 'Mia', avatar: 'fuchs', caseMode: 'mixed', active: ['W'], standardOverrides: {},
};
const settings = { letterAudio: 'sound' as const, standards: {}, hidden: [] };
const ids = (pictures: { id: string }[]) => pictures.map((p) => p.id);

async function addWilli(): Promise<string> {
  const mediaId = await putMedia(bytes(1), 'image/jpeg');
  await saveOwnPicture({ id: 'own:willi', letter: 'W', word: 'Willi', image: { mediaId } });
  return mediaId;
}

beforeEach(clearDatabase);

describe('loadLibrary', () => {
  it('offers the built-in pictures, first one as standard', async () => {
    const { standards, byLetter } = await loadLibrary(child, content);
    expect(Object.keys(standards)).toEqual(content.letters);
    expect(standards.W.id).toBe('de:wal');
    expect(Object.values(byLetter).flat()).toEqual(content.pictures);
  });

  it('adds own pictures with a usable URL after the built-in ones', async () => {
    const mediaId = await addWilli();
    const { byLetter } = await loadLibrary(child, content);
    expect(ids(byLetter.W)).toEqual(['de:wal', 'de:wolf', 'de:wolke', 'de:wurm', 'own:willi']);
    expect(byLetter.W[4]).toEqual({ id: 'own:willi', letter: 'W', word: 'Willi', src: await getMediaUrl(mediaId) });
  });

  it('takes the standard from the child, then the settings, then the content', async () => {
    await addWilli();
    await saveSettings({ ...settings, standards: { W: 'own:willi' } });
    const general = await loadLibrary(child, content);
    expect(general.standards.W.id).toBe('own:willi');
    expect(ids(general.byLetter.W)).toEqual(['own:willi', 'de:wal', 'de:wolf', 'de:wolke', 'de:wurm']);
    const own = await loadLibrary({ ...child, standardOverrides: { W: 'de:wolf' } }, content);
    expect(own.standards.W.id).toBe('de:wolf');
    expect(ids(own.byLetter.W)).toEqual(['de:wolf', 'de:wal', 'de:wolke', 'de:wurm', 'own:willi']);
  });

  it('falls back when the chosen own picture was deleted', async () => {
    await addWilli();
    await saveSettings({ ...settings, standards: { W: 'own:willi' } });
    await deleteOwnPicture('own:willi', content);
    expect((await loadLibrary(child, content)).standards.W.id).toBe('de:wal');
  });

  it('lets a hidden choice of the child fall through to the settings', async () => {
    await saveSettings({ ...settings, standards: { W: 'de:wurm' }, hidden: ['de:wolf', 'de:wal'] });
    const { standards, byLetter } = await loadLibrary({ ...child, standardOverrides: { W: 'de:wolf' } }, content);
    expect(standards.W.id).toBe('de:wurm');
    expect(ids(byLetter.W)).toEqual(['de:wurm', 'de:wolke']);
  });

  it('ignores a choice that belongs to another letter', async () => {
    const { standards } = await loadLibrary({ ...child, standardOverrides: { W: 'de:affe' } }, content);
    expect(standards.W.id).toBe('de:wal');
  });

  it('keeps the first built-in picture when everything is hidden', async () => {
    await saveSettings({ ...settings, hidden: ids(content.pictures) });
    const { standards, byLetter } = await loadLibrary(child, content);
    expect(Object.keys(standards)).toHaveLength(26);
    expect(ids(byLetter.W)).toEqual(['de:wal']);
  });

  it('uses only an own picture when all built-in ones are hidden', async () => {
    await addWilli();
    await saveSettings({ ...settings, hidden: ids(content.pictures) });
    expect(ids((await loadLibrary(child, content)).byLetter.W)).toEqual(['own:willi']);
  });

  it('skips an own picture whose image is missing', async () => {
    await saveOwnPicture({ id: 'own:willi', letter: 'W', word: 'Willi', image: { mediaId: 'gone' } });
    expect(ids((await loadLibrary(child, content)).byLetter.W)).not.toContain('own:willi');
  });

  it('leaves the photo of a hidden own picture in the storage', async () => {
    await addWilli();
    const create = vi.spyOn(URL, 'createObjectURL');
    await saveSettings({ ...settings, hidden: [...ids(content.pictures), 'own:willi'] });
    // Not even as the last resort of its letter.
    expect(ids((await loadLibrary(child, content)).byLetter.W)).toEqual(['de:wal']);
    expect(create).not.toHaveBeenCalled();
    create.mockRestore();
  });
});
