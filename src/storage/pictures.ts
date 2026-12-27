import type { Content, Letter } from '../content';
import { openDatabase } from './db';
import { isOwnPictureId } from './ids';
import { addMedia, changeWithMedia } from './media';
import type { MediaRef, MediaTransaction, NewMedia } from './media';
import { SETTINGS_KEY, withDefaults } from './settings';
import type { Settings } from './settings';

export interface OwnPicture {
  /** From `newOwnPictureId()`. */
  id: string;
  letter: Letter;
  word: string;
  image: MediaRef;
}

/** A picture with everything parents can set for it. */
export interface LetterPicture {
  id: string;
  letter: Letter;
  word: string;
  /** Path relative to the app's base URL, or a photo. */
  image: string | MediaRef;
  isOwn: boolean;
  isHidden: boolean;
  /** The general one; true for exactly one picture of a letter. */
  isStandard: boolean;
  /** Media id of the recorded word. */
  recording: string | null;
}

export interface LetterSettings {
  letter: Letter;
  /** Media id of the recorded sound. */
  sound: string | null;
  /** Built-in ones first, then own ones as they were added. */
  pictures: LetterPicture[];
}

/** All of `ofLetter` that are not hidden. A letter is never without a picture: at worst the first one stays. */
export function visibleOf<P extends { id: string }>(ofLetter: P[], hidden: string[]): P[] {
  const visible = ofLetter.filter((p) => !hidden.includes(p.id));
  return visible.length > 0 ? visible : ofLetter.slice(0, 1);
}

/** The first of the `wanted` ids that is among the `visible` pictures, otherwise the first of these. */
export function standardOf<P extends { id: string }>(visible: P[], ...wanted: (string | undefined)[]): P {
  return wanted.map((id) => visible.find((p) => p.id === id)).find((p) => p !== undefined) ?? visible[0];
}

/** In the order they were added. */
export async function listOwnPictures(): Promise<OwnPicture[]> {
  return (await openDatabase()).getAll('ownPictures');
}

/** For all letters of `content`, also what is hidden. */
export async function loadLetterSettings(content: Content): Promise<LetterSettings[]> {
  const tx = (await openDatabase()).transaction(['ownPictures', 'settings', 'recordings']);
  const [own, stored, keys, media] = await Promise.all([
    tx.objectStore('ownPictures').getAll(),
    tx.objectStore('settings').get(SETTINGS_KEY),
    tx.objectStore('recordings').getAllKeys(),
    tx.objectStore('recordings').getAll(),
  ]);
  const settings = withDefaults(stored);
  const recordings = new Map(keys.map((key, i) => [key, media[i]]));
  const all = [...content.pictures.map(({ src, ...rest }) => ({ ...rest, image: src })), ...own];

  return content.letters.map((letter) => {
    const ofLetter = all.filter((p) => p.letter === letter);
    const visible = visibleOf(ofLetter, settings.hidden);
    const standard = standardOf(visible, settings.standards[letter]);
    return {
      letter,
      sound: recordings.get(`letter:${letter}`) ?? null,
      pictures: ofLetter.map((picture) => ({
        ...picture,
        isOwn: isOwnPictureId(picture.id),
        isHidden: !visible.includes(picture),
        isStandard: picture === standard,
        recording: recordings.get(`picture:${picture.id}`) ?? null,
      })),
    };
  });
}

async function editSettings(tx: MediaTransaction, change: (settings: Settings) => Settings): Promise<void> {
  const store = tx.objectStore('settings');
  await store.put(change(withDefaults(await store.get(SETTINGS_KEY))), SETTINGS_KEY);
}

const without = (choices: Settings['standards'], id: string): Settings['standards'] =>
  Object.fromEntries(Object.entries(choices).filter(([, chosen]) => chosen !== id));

/** Nobody has the picture as a standard any more, so that it does not surprise by coming back later. */
async function removeAsStandard(tx: MediaTransaction, id: string): Promise<void> {
  await editSettings(tx, (settings) => ({ ...settings, standards: without(settings.standards, id) }));
  for (let cursor = await tx.objectStore('profiles').openCursor(); cursor; cursor = await cursor.continue()) {
    const profile = cursor.value;
    if (!Object.values(profile.standardOverrides).includes(id)) continue;
    await cursor.update({ ...profile, standardOverrides: without(profile.standardOverrides, id) });
  }
}

/** The pictures of the letter that `id` belongs to. */
async function siblings(tx: MediaTransaction, id: string, content: Content): Promise<{ id: string; letter: Letter }[]> {
  const all = [...content.pictures, ...await tx.objectStore('ownPictures').getAll()];
  const letter = all.find((p) => p.id === id)?.letter;
  return all.filter((p) => p.letter === letter);
}

/** Adds or changes an own picture. `photo` belongs to `picture.image`; a replaced one is deleted. */
export function saveOwnPicture(
  picture: OwnPicture, { photo, asStandard = false }: { photo?: NewMedia; asStandard?: boolean } = {},
): Promise<void> {
  return changeWithMedia(async (tx) => {
    await addMedia(tx, photo);
    const store = tx.objectStore('ownPictures');
    const key = await store.index('id').getKey(picture.id);
    const old = key === undefined ? undefined : await store.get(key);
    await store.put(picture, key);
    if (asStandard) {
      await editSettings(tx, (settings) => ({ ...settings, standards: { ...settings.standards, [picture.letter]: picture.id } }));
    }
    return old ? [old.image.mediaId] : [];
  });
}

/**
 * Also deletes the photo, the recording and every choice of the picture. If no
 * other one of the letter is visible, the first built-in one appears again.
 */
export function deleteOwnPicture(id: string, content: Content): Promise<void> {
  return changeWithMedia(async (tx) => {
    const pictures = tx.objectStore('ownPictures');
    const recordings = tx.objectStore('recordings');
    const key = await pictures.index('id').getKey(id);
    if (key === undefined) return [];
    const picture = await pictures.get(key);
    const rest = (await siblings(tx, id, content)).filter((p) => p.id !== id);
    const recording = await recordings.get(`picture:${id}`);
    await pictures.delete(key);
    await recordings.delete(`picture:${id}`);
    await removeAsStandard(tx, id);
    await editSettings(tx, (settings) => {
      const [first] = visibleOf(rest, settings.hidden);
      return { ...settings, hidden: settings.hidden.filter((h) => h !== first?.id) };
    });
    return [picture?.image.mediaId, recording].filter((m) => m !== undefined);
  });
}

/** Makes `id` the general picture of `letter`, and shows it if it was hidden. */
export function setStandard(letter: Letter, id: string): Promise<void> {
  return changeWithMedia(async (tx) => {
    await editSettings(tx, (settings) => ({
      ...settings, standards: { ...settings.standards, [letter]: id }, hidden: settings.hidden.filter((h) => h !== id),
    }));
    return [];
  });
}

/** Hides a picture or shows it again. False if it stays because it is the last visible one of its letter. */
export async function setHidden(id: string, isHidden: boolean, content: Content): Promise<boolean> {
  let isDone = true;
  await changeWithMedia(async (tx) => {
    const { hidden } = withDefaults(await tx.objectStore('settings').get(SETTINGS_KEY));
    const others = hidden.filter((h) => h !== id);
    if (!isHidden) {
      await editSettings(tx, (settings) => ({ ...settings, hidden: others }));
      return [];
    }
    isDone = (await siblings(tx, id, content)).some((p) => p.id !== id && !hidden.includes(p.id));
    if (!isDone) return [];
    await removeAsStandard(tx, id);
    await editSettings(tx, (settings) => ({ ...settings, hidden: [...others, id] }));
    return [];
  });
  return isDone;
}
