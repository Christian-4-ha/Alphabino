import type { Content, Letter } from '../content';
import { audienceOf, fieldsFor, isFor, isUndecided } from './audience';
import type { Audience, WithAudience } from './audience';
import { openDatabase } from './db';
import { isOwnPictureId } from './ids';
import { addMedia, changeWithMedia } from './media';
import type { MediaRef, MediaTransaction, NewMedia } from './media';
import type { Profile } from './profiles';
import { SETTINGS_KEY, withDefaults } from './settings';
import type { Settings } from './settings';

export interface OwnPicture extends WithAudience {
  /** From `newOwnPictureId()`. */
  id: string;
  letter: Letter;
  word: string;
  image: MediaRef;
}

/** What the form for word and photo knows of a picture. */
export type OwnPictureContent = Omit<OwnPicture, keyof WithAudience>;

/** A picture with everything parents can set for it. */
export interface LetterPicture {
  id: string;
  letter: Letter;
  word: string;
  /** Path relative to the app's base URL, or a photo. */
  image: string | MediaRef;
  isOwn: boolean;
  /** For whom it is. */
  audience: Audience;
  /** Nobody has said yet for whom it is. */
  isUndecided: boolean;
  /** Ids of the children that can come across it. */
  seenBy: string[];
  /** Ids of the children that are asked for it. */
  standardFor: string[];
  /** Parents have hidden it, and no child needs it as its last one. */
  isHidden: boolean;
  /** What a new child would get; true for exactly one picture of a letter. */
  isStandard: boolean;
  /** Media id of the recorded word. */
  recording: string | null;
}

export interface LetterSettings {
  letter: Letter;
  /** Media id of the recorded sound. */
  sound: string | null;
  /** Id of what parents chose for all children, if they did. */
  generalStandard?: string;
  /** Ids of the children for whom another choice than that counts. */
  ownChoices: string[];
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

type Child = Pick<Profile, 'id' | 'standardOverrides'>;

/** What `child` sees of a letter, or a new child. The picture it is asked for is its own choice, or else the general one. */
function viewOf<P extends WithAudience & { id: string }>(ofLetter: P[], letter: Letter, settings: Settings, child?: Child) {
  const visible = visibleOf(ofLetter.filter((p) => (child ? isFor(p, child.id) : audienceOf(p) === 'all')), settings.hidden);
  const choice = child?.standardOverrides[letter];
  const standard = standardOf(visible, choice, settings.standards[letter]);
  return { visible, standard, isOwnChoice: standard.id === choice };
}

/** In the order they were added. */
export async function listOwnPictures(): Promise<OwnPicture[]> {
  return (await openDatabase()).getAll('ownPictures');
}

/** For all letters of `content`, also what is hidden. */
export async function loadLetterSettings(content: Content): Promise<LetterSettings[]> {
  const tx = (await openDatabase()).transaction(['profiles', 'ownPictures', 'settings', 'recordings']);
  const [children, own, stored, keys, media] = await Promise.all([
    tx.objectStore('profiles').getAll(),
    tx.objectStore('ownPictures').getAll(),
    tx.objectStore('settings').get(SETTINGS_KEY),
    tx.objectStore('recordings').getAllKeys(),
    tx.objectStore('recordings').getAll(),
  ]);
  const settings = withDefaults(stored);
  const recordings = new Map(keys.map((key, i) => [key, media[i]]));
  const all: (Omit<OwnPicture, 'image'> & { image: string | MediaRef })[] =
    [...content.pictures.map(({ src, ...rest }) => ({ ...rest, image: src })), ...own];

  return content.letters.map((letter) => {
    const ofLetter = all.filter((p) => p.letter === letter);
    const general = viewOf(ofLetter, letter, settings);
    const views = children.map((child) => ({ child, ...viewOf(ofLetter, letter, settings, child) }));
    const idsOf = (some: typeof views) => some.map(({ child }) => child.id);
    return {
      letter,
      sound: recordings.get(`letter:${letter}`) ?? null,
      generalStandard: settings.standards[letter],
      ownChoices: idsOf(views.filter((v) => v.isOwnChoice)),
      pictures: ofLetter.map((picture) => ({
        id: picture.id,
        letter,
        word: picture.word,
        image: picture.image,
        isOwn: isOwnPictureId(picture.id),
        audience: audienceOf(picture),
        isUndecided: isOwnPictureId(picture.id) && isUndecided(picture),
        seenBy: idsOf(views.filter((v) => v.visible.includes(picture))),
        standardFor: idsOf(views.filter((v) => v.standard === picture)),
        isHidden: settings.hidden.includes(picture.id) && !(views.length > 0 ? views : [general]).some((v) => v.visible.includes(picture)),
        isStandard: picture === general.standard,
        recording: recordings.get(`picture:${picture.id}`) ?? null,
      })),
    };
  });
}

async function editSettings(tx: MediaTransaction, change: (settings: Settings) => Settings): Promise<void> {
  const store = tx.objectStore('settings');
  await store.put(change(withDefaults(await store.get(SETTINGS_KEY))), SETTINGS_KEY);
}

type Choices = Settings['standards'];
const without = (choices: Choices, id: string): Choices =>
  Object.fromEntries(Object.entries(choices).filter(([, chosen]) => chosen !== id));

/** Replaces the choices of every child by what `change` makes of them. */
async function editChoices(tx: MediaTransaction, change: (choices: Choices, childId: string) => Choices): Promise<void> {
  for (let cursor = await tx.objectStore('profiles').openCursor(); cursor; cursor = await cursor.continue()) {
    const profile = cursor.value;
    const standardOverrides = change(profile.standardOverrides, profile.id);
    if (standardOverrides !== profile.standardOverrides) await cursor.update({ ...profile, standardOverrides });
  }
}

/** Nobody has the picture as a standard any more, so that it does not surprise by coming back later. */
async function removeAsStandard(tx: MediaTransaction, id: string): Promise<void> {
  await editSettings(tx, (settings) => ({ ...settings, standards: without(settings.standards, id) }));
  await editChoices(tx, (choices) => (Object.values(choices).includes(id) ? without(choices, id) : choices));
}

/**
 * Everybody the picture is for is asked for it from now on. For all children it
 * becomes the general standard, and what single ones had instead is cleared:
 * otherwise the newest choice would not be the one that counts.
 */
async function makeStandard(tx: MediaTransaction, letter: Letter, picture: WithAudience & { id: string }): Promise<void> {
  const { id } = picture;
  const isGeneral = audienceOf(picture) === 'all';
  await editSettings(tx, (settings) => ({
    ...settings,
    standards: isGeneral ? { ...settings.standards, [letter]: id } : settings.standards,
    hidden: settings.hidden.filter((h) => h !== id),
  }));
  await editChoices(tx, (choices, childId) => {
    if (!isGeneral) return isFor(picture, childId) ? { ...choices, [letter]: id } : choices;
    const { [letter]: before, ...others } = choices;
    return before === undefined ? choices : others;
  });
}

/** The pictures of the letter that `id` belongs to. */
async function siblings(
  tx: MediaTransaction, id: string, content: Content,
): Promise<(WithAudience & { id: string; letter: Letter })[]> {
  const all: (WithAudience & { id: string; letter: Letter })[] = [...content.pictures, ...await tx.objectStore('ownPictures').getAll()];
  const letter = all.find((p) => p.id === id)?.letter;
  return all.filter((p) => p.letter === letter);
}

const childIds = async (tx: MediaTransaction): Promise<string[]> => (await tx.objectStore('profiles').getAll()).map((p) => p.id);

/**
 * Adds an own picture for `audience`, or changes one, which without `audience`
 * stays for whom it is. `photo` belongs to `picture.image`; a replaced one is
 * deleted.
 */
export function saveOwnPicture(
  picture: OwnPictureContent,
  { photo, audience, asStandard = false }: { photo?: NewMedia; audience?: Audience; asStandard?: boolean } = {},
): Promise<void> {
  return changeWithMedia(async (tx) => {
    await addMedia(tx, photo);
    const store = tx.objectStore('ownPictures');
    const key = await store.index('id').getKey(picture.id);
    const old = key === undefined ? undefined : await store.get(key);
    const saved: OwnPicture = audience === undefined
      ? { ...old, ...picture }
      : { ...picture, ...fieldsFor(audience, await childIds(tx)) };
    // Saved again after a seeming failure, maybe for somebody else.
    if (old && audience !== undefined) await removeAsStandard(tx, picture.id);
    await store.put(saved, key);
    if (asStandard) await makeStandard(tx, picture.letter, saved);
    return old ? [old.image.mediaId] : [];
  });
}

/**
 * Stores for whom the own picture `old` is, and lets its role follow: it stays
 * the standard of the children it stays with. If all it was for had it as
 * their standard, so do new ones, unless parents chose something else for them.
 */
async function assign(tx: MediaTransaction, key: number, old: OwnPicture, audience: Audience, content: Content): Promise<void> {
  const { id, letter } = old;
  const { profileIds: _ids, isForAll: _isForAll, ...picture } = old;
  const children = await tx.objectStore('profiles').getAll();
  const next: OwnPicture = { ...picture, ...fieldsFor(audience, children.map((c) => c.id)) };
  const ofLetter = await siblings(tx, id, content);
  await tx.objectStore('ownPictures').put(next, key);
  if (audienceOf(old) === 'all' && audience === 'all') return;

  const settings = withDefaults(await tx.objectStore('settings').get(SETTINGS_KEY));
  const general = settings.standards[letter];
  const isTaken = general !== id && viewOf(ofLetter, letter, settings).visible.some((p) => p.id === general);
  const views = new Map(children.map((child) => [child.id, viewOf(ofLetter, letter, settings, child)]));
  const before = children.filter((child) => isFor(old, child.id));
  const had = new Set(before.map((child) => child.id).filter((childId) => views.get(childId)!.standard.id === id));
  const isRole = before.length > 0 && had.size === before.length;
  const isGeneral = audience === 'all' && isRole && !isTaken;

  await removeAsStandard(tx, id);
  if (isGeneral) await editSettings(tx, (s) => ({ ...s, standards: { ...s.standards, [letter]: id } }));
  else await editChoices(tx, (choices, childId) => {
    const isNew = !isFor(old, childId);
    const isFree = !isTaken && !views.get(childId)!.isOwnChoice;
    return isFor(next, childId) && (had.has(childId) || (isNew && isRole && isFree)) ? { ...choices, [letter]: id } : choices;
  });
}

/**
 * Changes for whom an own picture is to what `change` makes of the newest
 * state, so that simultaneous changes all count. Nothing happens if it is gone.
 */
export function changeAudience(id: string, change: (audience: Audience) => Audience, content: Content): Promise<void> {
  return changeWithMedia(async (tx) => {
    const store = tx.objectStore('ownPictures');
    const key = await store.index('id').getKey(id);
    const old = key === undefined ? undefined : await store.get(key);
    if (key === undefined || !old) return [];
    const audience = audienceOf(old);
    // An older version leaves the ids of deleted children behind; they are nobody.
    const children = await childIds(tx);
    await assign(tx, key, old, change(audience === 'all' ? audience : audience.filter((child) => children.includes(child))), content);
    return [];
  });
}

/**
 * The answer for all own pictures from before there was a choice, all or none
 * of them. They are not undecided any more. Returns how many there were: none
 * if an earlier answer has arrived after all.
 */
export async function assignUndecided(audience: Audience, content: Content): Promise<number> {
  let count = 0;
  await changeWithMedia(async (tx) => {
    const store = tx.objectStore('ownPictures');
    const [keys, pictures] = [await store.getAllKeys(), await store.getAll()];
    for (const [i, picture] of pictures.entries()) {
      if (!isUndecided(picture)) continue;
      await assign(tx, keys[i], picture, audience, content);
      count++;
    }
    return [];
  });
  return count;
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

/** Makes `id` the picture of `letter` that all children it is for are asked for, and shows it if it was hidden. */
export function setStandard(letter: Letter, id: string): Promise<void> {
  return changeWithMedia(async (tx) => {
    const own = isOwnPictureId(id) ? await tx.objectStore('ownPictures').index('id').get(id) : { id };
    // It may have been deleted in another tab.
    if (own) await makeStandard(tx, letter, own);
    return [];
  });
}

/** Hides a picture or shows it again. False if it stays because a child sees no other one of its letter. */
export async function setHidden(id: string, isHidden: boolean, content: Content): Promise<boolean> {
  let isDone = true;
  await changeWithMedia(async (tx) => {
    const { hidden } = withDefaults(await tx.objectStore('settings').get(SETTINGS_KEY));
    const others = hidden.filter((h) => h !== id);
    if (!isHidden) {
      await editSettings(tx, (settings) => ({ ...settings, hidden: others }));
      return [];
    }
    const rest = (await siblings(tx, id, content)).filter((p) => p.id !== id && !hidden.includes(p.id));
    const children = await childIds(tx);
    isDone = rest.length > 0 && children.every((childId) => rest.some((p) => isFor(p, childId)));
    if (!isDone) return [];
    await removeAsStandard(tx, id);
    await editSettings(tx, (settings) => ({ ...settings, hidden: [...others, id] }));
    return [];
  });
  return isDone;
}
