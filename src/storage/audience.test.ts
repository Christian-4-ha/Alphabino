import { beforeEach, describe, expect, it } from 'vitest';
import { getContent } from '../content';
import type { Letter } from '../content';
import { audienceOf, withChild } from './audience';
import type { Audience } from './audience';
import { openDatabase } from './db';
import { bytes, clearDatabase } from './db.testkit';
import { loadLibrary } from './library';
import { saveRecording } from './media';
import type { NewMedia } from './media';
import {
  assignUndecided, changeAudience, deleteOwnPicture, listOwnPictures, loadLetterSettings, saveOwnPicture, setHidden, setStandard,
} from './pictures';
import { changeProfile, deleteProfile, listProfiles, saveProfile } from './profiles';
import type { Profile } from './profiles';
import { changeSettings, getSettings } from './settings';

const content = getContent('de');
const photo = (id: string): NewMedia => ({ id, bytes: bytes(1, 2, 3), mime: 'image/jpeg' });
const child = (id: string, standardOverrides: Profile['standardOverrides'] = {}): Profile => ({
  id, name: id, avatar: 'fuchs', caseMode: 'both', active: ['L', 'W'], standardOverrides,
});
/** An own picture; without `audience` as version 1.1 has stored it. */
const add = (word: string, audience?: Audience, asStandard = false, letter: Letter = 'L'): Promise<void> =>
  saveOwnPicture({ id: `own:${word}`, letter, word, image: { mediaId: word } }, { photo: photo(word), audience, asStandard });

const seenBy = async (id: string, letter: Letter = 'L'): Promise<string[]> =>
  (await loadLibrary((await listProfiles()).find((p) => p.id === id)!, content)).byLetter[letter].map((p) => p.word);
/** The standards of all children for a letter. */
const standards = async (letter: Letter = 'L'): Promise<string[]> =>
  Promise.all((await listProfiles()).map(async (p) => (await loadLibrary(p, content)).standards[letter].word));
const overrides = async () => (await listProfiles()).map((p) => p.standardOverrides);
const audiences = async () => Object.fromEntries((await listOwnPictures()).map((p) => [p.word, audienceOf(p)]));
const only = (...ids: string[]) => (): Audience => ids;
const everybody = (): Audience => 'all';
const records = async () => {
  const db = await openDatabase();
  return Promise.all([...db.objectStoreNames].map(async (name) => [name, await db.getAllKeys(name), await db.getAll(name)]));
};
const settingsOf = async (id: string) =>
  (await loadLetterSettings(content)).flatMap((l) => l.pictures).find((p) => p.id === id)!;

beforeEach(async () => {
  await clearDatabase();
  for (const id of ['willi', 'mia']) await saveProfile(child(id));
});

describe('a picture for certain children', () => {
  it('is only seen by them', async () => {
    await add('Lisa', ['willi']);
    expect(await seenBy('willi')).toContain('Lisa');
    expect(await seenBy('mia')).not.toContain('Lisa');
    expect(await seenBy('mia')).toEqual(content.pictures.filter((p) => p.letter === 'L').map((p) => p.word));
  });

  it('can be the standard of one child while another child has its own', async () => {
    await add('Lisa', ['willi'], true);
    await add('Leo', ['mia'], true);
    expect(await standards()).toEqual(['Lisa', 'Leo']);
    expect((await getSettings()).standards).toEqual({});
    expect(await overrides()).toEqual([{ L: 'own:Lisa' }, { L: 'own:Leo' }]);
    expect((await settingsOf('own:Lisa')).standardFor).toEqual(['willi']);
    expect((await settingsOf('own:Leo')).standardFor).toEqual(['mia']);
  });

  it('becomes their standard later, too, and nobody else notices', async () => {
    await add('Lisa', ['willi']);
    await setStandard('L', 'own:Lisa');
    expect((await getSettings()).standards).toEqual({});
    expect(await standards()).toEqual(['Lisa', 'Löwe']);
  });

  it('keeps for whom it is when word or photo change', async () => {
    await add('Lisa', ['willi'], true);
    await saveOwnPicture({ id: 'own:Lisa', letter: 'L', word: 'Lisbeth', image: { mediaId: 'new' } }, { photo: photo('new') });
    expect(await audiences()).toEqual({ Lisbeth: ['willi'] });
    expect(await standards()).toEqual(['Lisbeth', 'Löwe']);
  });

  it('is not seen by a child that is added later, one for all children is', async () => {
    await add('Lisa', ['willi', 'mia']);
    await add('Leo', 'all');
    await saveProfile(child('ben'));
    expect(await seenBy('ben')).not.toContain('Lisa');
    expect(await seenBy('ben')).toContain('Leo');
  });

  it('leaves the other children a picture, even if all others are hidden', async () => {
    await add('Lisa', 'all');
    const builtIn = content.pictures.filter((p) => p.letter === 'L').map((p) => p.id);
    for (const id of builtIn) await setHidden(id, true, content);
    await changeAudience('own:Lisa', only('willi'), content);
    expect(await seenBy('willi')).toEqual(['Lisa']);
    expect(await seenBy('mia')).toEqual(['Löwe']);
    const { pictures } = (await loadLetterSettings(content)).find((l) => l.letter === 'L')!;
    expect(pictures.map((p) => p.seenBy)).toEqual([['mia'], ...builtIn.slice(1).map(() => []), ['willi']]);
    expect(pictures[0].isHidden).toBe(false);
    expect(pictures[1].isHidden).toBe(true);
  });

  it('is no reason to hide the last picture another child sees', async () => {
    await add('Quirin', ['willi'], false, 'Q');
    expect(await setHidden('de:qualle', true, content)).toBe(false);
    await add('Quentin', ['mia'], false, 'Q');
    expect(await setHidden('de:qualle', true, content)).toBe(true);
  });
});

describe('the standard for all children', () => {
  it('chosen now is not hidden by an earlier choice of one child', async () => {
    await add('Lisa', ['willi'], true);
    await setStandard('L', 'de:lampe');
    expect(await standards()).toEqual(['Lampe', 'Lampe']);
    expect(await overrides()).toEqual([{}, {}]);
    await add('Leo', 'all', true);
    expect(await standards()).toEqual(['Leo', 'Leo']);
  });

  it('leaves the choices for other letters alone', async () => {
    await changeProfile('willi', (p) => ({ ...p, standardOverrides: { W: 'de:wolf', L: 'de:lampe' } }));
    await setStandard('L', 'de:loewe');
    expect((await overrides())[0]).toEqual({ W: 'de:wolf' });
  });

  it('falls back when a child may not see it, as an older version in another tab can leave it', async () => {
    await add('Lisa', ['willi']);
    await changeSettings((s) => ({ ...s, standards: { L: 'own:Lisa' } }));
    await changeProfile('mia', (p) => ({ ...p, standardOverrides: { L: 'own:Lisa' } }));
    expect(await standards()).toEqual(['Lisa', 'Löwe']);
    expect((await settingsOf('own:Lisa')).standardFor).toEqual(['willi']);
    expect((await settingsOf('de:loewe')).standardFor).toEqual(['mia']);
  });
});

describe('changing for whom a picture is', () => {
  it('takes the role as the standard from all to one child, and back', async () => {
    await add('Lisa', 'all', true);
    await changeAudience('own:Lisa', only('willi'), content);
    expect((await getSettings()).standards).toEqual({});
    expect(await overrides()).toEqual([{ L: 'own:Lisa' }, {}]);
    expect(await standards()).toEqual(['Lisa', 'Löwe']);
    await changeAudience('own:Lisa', everybody, content);
    expect((await getSettings()).standards).toEqual({ L: 'own:Lisa' });
    expect(await overrides()).toEqual([{}, {}]);
  });

  it('moves the role from the wrong child to the right one', async () => {
    await add('Lisa', ['willi'], true);
    await changeAudience('own:Lisa', (a) => withChild(a, 'mia', true), content);
    await changeAudience('own:Lisa', (a) => withChild(a, 'willi', false), content);
    expect(await audiences()).toEqual({ Lisa: ['mia'] });
    expect(await standards()).toEqual(['Löwe', 'Lisa']);
    expect(await overrides()).toEqual([{}, { L: 'own:Lisa' }]);
  });

  it('does not take away what was chosen for another child or for all', async () => {
    await add('Leo', ['mia'], true);
    await add('Lisa', ['willi'], true);
    await changeAudience('own:Lisa', only('willi', 'mia'), content);
    expect(await standards()).toEqual(['Lisa', 'Leo']);
    await changeAudience('own:Leo', only('willi'), content);
    await changeSettings((s) => ({ ...s, standards: { L: 'de:lampe' } }));
    await changeAudience('own:Lisa', only('willi'), content);
    await changeAudience('own:Lisa', everybody, content);
    expect((await getSettings()).standards).toEqual({ L: 'de:lampe' });
    expect(await standards()).toEqual(['Lisa', 'Lampe']);
  });

  it('does not make a standard of a picture that was none', async () => {
    await add('Lisa', 'all');
    await changeAudience('own:Lisa', only('willi'), content);
    await changeAudience('own:Lisa', everybody, content);
    expect((await getSettings()).standards).toEqual({});
    expect(await overrides()).toEqual([{}, {}]);
  });

  it('builds on the newest state, also for simultaneous changes', async () => {
    await saveProfile(child('ben'));
    await add('Lisa', ['willi']);
    await Promise.all([
      changeAudience('own:Lisa', (a) => withChild(a, 'mia', true), content),
      changeAudience('own:Lisa', (a) => withChild(a, 'ben', true), content),
      saveOwnPicture({ id: 'own:Lisa', letter: 'L', word: 'Lisbeth', image: { mediaId: 'Lisa' } }),
      setStandard('L', 'own:Lisa'),
      deleteProfile('mia'),
    ]);
    expect(await audiences()).toEqual({ Lisbeth: ['willi', 'ben'] });
    expect(await standards()).toEqual(['Lisbeth', 'Lisbeth']);
  });

  it('changes nothing if it fails half-way', async () => {
    await add('Lisa', 'all', true);
    const before = await records();
    const put = IDBCursor.prototype.update;
    IDBCursor.prototype.update = () => { throw new DOMException('full', 'QuotaExceededError'); };
    await expect(changeAudience('own:Lisa', only('willi'), content)).rejects.toThrow();
    IDBCursor.prototype.update = put;
    expect(await records()).toEqual(before);
  });

  it('does not count a child that is gone as another one, so the last living child stays', async () => {
    await add('Lisa', ['willi', 'mia'], true);
    // As a version that did not know these lists leaves it behind when it deletes a child.
    const db = await openDatabase();
    await db.delete('profiles', (await db.getAllKeys('profiles'))[1]);
    await changeAudience('own:Lisa', (a) => withChild(a, 'willi', false), content);
    expect(await audiences()).toEqual({ Lisa: ['willi'] });
    expect(await standards()).toEqual(['Lisa']);
  });

  it('from all to all keeps every choice', async () => {
    await add('Lisa', 'all', true);
    await changeProfile('mia', (p) => ({ ...p, standardOverrides: { L: 'de:lampe' } }));
    const before = await records();
    await changeAudience('own:Lisa', everybody, content);
    expect(await records()).toEqual(before);
    expect(await standards()).toEqual(['Lisa', 'Lampe']);
  });

  it('by saving it again takes the role from those it is not for any more', async () => {
    await add('Lisa', ['willi'], true);
    await add('Lisa', ['mia'], true);
    expect(await overrides()).toEqual([{}, { L: 'own:Lisa' }]);
    await add('Lisa', 'all', true);
    await add('Lisa', ['willi']);
    expect((await getSettings()).standards).toEqual({});
    expect(await overrides()).toEqual([{}, {}]);
    expect(await standards()).toEqual(['Löwe', 'Löwe']);
  });

  it('does nothing for a picture or a child that is gone', async () => {
    await add('Lisa', ['willi']);
    await changeAudience('own:gone', everybody, content);
    await changeAudience('own:Lisa', only('willi', 'gone'), content);
    await add('Leo', ['gone'], true);
    expect(await audiences()).toEqual({ Lisa: ['willi'], Leo: [] });
    expect(await standards()).toEqual(['Löwe', 'Löwe']);
  });
});

describe('pictures from before there was a choice', () => {
  beforeEach(async () => {
    await add('Lisa', undefined, true);
    await add('Leo');
    await add('Wanda', undefined, false, 'W');
  });

  it('are for all children, and reading them changes nothing', async () => {
    const before = await records();
    expect(await listOwnPictures()).toEqual(['Lisa', 'Leo', 'Wanda'].map((word) => (
      { id: `own:${word}`, letter: word[0], word, image: { mediaId: word } })));
    for (const id of ['willi', 'mia']) expect(await seenBy(id)).toEqual(expect.arrayContaining(['Lisa', 'Leo']));
    expect(await standards()).toEqual(['Lisa', 'Lisa']);
    expect((await loadLetterSettings(content)).flatMap((l) => l.pictures).filter((p) => p.isUndecided).map((p) => p.word))
      .toEqual(['Lisa', 'Leo', 'Wanda']);
    expect(await records()).toEqual(before);
  });

  it('are assigned all at once, with their role as a standard', async () => {
    await add('Ludwig', 'all');
    await saveRecording('picture:own:Lisa', { id: 'word', bytes: bytes(7, 8), mime: 'audio/mp4' });
    await saveRecording('letter:L', { id: 'lll', bytes: bytes(9), mime: 'audio/mp4' });
    const untouched = async () => (await records()).filter(([name]) => ['media', 'recordings', 'progress'].includes(name as string));
    const before = await untouched();
    expect(await assignUndecided(['willi'], content)).toBe(3);
    // A second answer comes too late.
    expect(await assignUndecided(['mia'], content)).toBe(0);
    expect(await untouched()).toEqual(before);
    expect(await audiences()).toEqual({ Lisa: ['willi'], Leo: ['willi'], Wanda: ['willi'], Ludwig: 'all' });
    expect(await standards()).toEqual(['Lisa', 'Löwe']);
    expect((await getSettings()).standards).toEqual({});
    expect((await listOwnPictures()).map((p) => p.word)).toEqual(['Lisa', 'Leo', 'Wanda', 'Ludwig']);
  });

  it('are not asked about again after an answer, whatever it was', async () => {
    const undecided = async () => (await loadLetterSettings(content)).flatMap((l) => l.pictures).filter((p) => p.isUndecided);
    await changeProfile('mia', (p) => ({ ...p, standardOverrides: { L: 'own:Leo' } }));
    await assignUndecided('all', content);
    expect(await undecided()).toEqual([]);
    expect(await standards()).toEqual(['Lisa', 'Leo']);
    expect(await audiences()).toEqual({ Lisa: 'all', Leo: 'all', Wanda: 'all' });
    await add('Lena', 'all');
    expect(await undecided()).toEqual([]);
    await deleteOwnPicture('own:Lisa', content);
    await assignUndecided(['mia'], content);
    expect(await audiences()).toEqual({ Leo: 'all', Wanda: 'all', Lena: 'all' });
  });

  it('stay undecided when only the word changes', async () => {
    await saveOwnPicture({ id: 'own:Leo', letter: 'L', word: 'Leonie', image: { mediaId: 'Leo' } });
    expect((await settingsOf('own:Leo')).isUndecided).toBe(true);
  });
});

describe('deleting a child', () => {
  it('keeps its pictures with their photos, even if they are for nobody then', async () => {
    await add('Lisa', ['willi'], true);
    await add('Leo', ['willi', 'mia']);
    await add('Lena', 'all');
    await add('Lutz');
    await deleteProfile('willi');
    expect(await audiences()).toEqual({ Lisa: [], Leo: ['mia'], Lena: 'all', Lutz: 'all' });
    expect((await settingsOf('own:Lutz')).isUndecided).toBe(true);
    expect(await (await openDatabase()).getAllKeys('media')).toEqual(['Lena', 'Leo', 'Lisa', 'Lutz']);
    expect(await seenBy('mia')).not.toContain('Lisa');
    await changeAudience('own:Lisa', (a) => withChild(a, 'mia', true), content);
    expect(await seenBy('mia')).toContain('Lisa');
  });
});

describe('withChild', () => {
  it('starts anew from all children, and keeps the last child', () => {
    expect(withChild('all', 'mia', true)).toEqual(['mia']);
    expect(withChild([], 'mia', true)).toEqual(['mia']);
    expect(withChild(['mia'], 'mia', true)).toEqual(['mia']);
    expect(withChild(['mia', 'willi'], 'mia', false)).toEqual(['willi']);
    expect(withChild(['willi'], 'willi', false)).toEqual(['willi']);
  });
});
