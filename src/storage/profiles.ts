import type { Letter } from '../content';
import { caseModeOf } from '../learning/case-mode';
import type { WithChoice } from '../learning/case-mode';
import type { WritingVariant } from '../learning/writing-variant';
import { openDatabase } from './db';
import { addMedia, changeWithMedia } from './media';
import type { MediaRef, NewMedia } from './media';

export interface Profile extends WithChoice {
  id: string;
  name: string;
  /** Name of an animal picture, or a photo. */
  avatar: string | MediaRef;
  active: Letter[];
  /** Picture ids that replace the general standard for this child. */
  standardOverrides: Partial<Record<Letter, string>>;
  /** How it has practised writing last. Missing until it has chosen, and in everything from before version 2.0. */
  writingVariant?: WritingVariant;
}

const photoOf = (profile: Profile | undefined): string[] =>
  profile && typeof profile.avatar !== 'string' ? [profile.avatar.mediaId] : [];

/**
 * `stored` as this version knows it. It is not rewritten in the storage, which
 * an older version may still have open in another tab.
 */
export const upToDate = (stored: Profile): Profile => ({ ...stored, caseMode: caseModeOf(stored.caseMode) ?? 'both' });

/** In the order they were created. */
export async function listProfiles(): Promise<Profile[]> {
  return (await (await openDatabase()).getAll('profiles')).map(upToDate);
}

/** Adds or changes a profile, together with a new `photo` that its avatar refers to. A replaced one is deleted. */
export function saveProfile(profile: Profile, photo?: NewMedia): Promise<void> {
  return changeWithMedia(async (tx) => {
    await addMedia(tx, photo);
    const store = tx.objectStore('profiles');
    const key = await store.index('id').getKey(profile.id);
    const old = key === undefined ? undefined : await store.get(key);
    await store.put(profile, key);
    return photoOf(old);
  });
}

/**
 * Replaces a profile by what `change` makes of its newest state and returns it.
 * Simultaneous changes come one after the other, so none is lost. Rejects if
 * the child does not exist any more. A new `photo` is stored along with it.
 */
export async function changeProfile(id: string, change: (profile: Profile) => Profile, photo?: NewMedia): Promise<Profile> {
  let changed: Profile | undefined;
  await changeWithMedia(async (tx) => {
    const store = tx.objectStore('profiles');
    const key = await store.index('id').getKey(id);
    const old = key === undefined ? undefined : await store.get(key);
    if (!old) throw new Error(`Unknown profile: ${id}`);
    await addMedia(tx, photo);
    changed = change(upToDate(old));
    await store.put(changed, key);
    return photoOf(old);
  });
  return changed!;
}

/** Also deletes the child's progress in all modes and its photo. Own pictures stay, even if they are for no child then. */
export function deleteProfile(id: string): Promise<void> {
  return changeWithMedia(async (tx) => {
    // An array sorts after every string, so this covers all modes of the profile.
    await tx.objectStore('progress').delete(IDBKeyRange.bound([id], [id, []]));
    for (let cursor = await tx.objectStore('ownPictures').openCursor(); cursor; cursor = await cursor.continue()) {
      const { profileIds, ...picture } = cursor.value;
      if (profileIds?.includes(id)) await cursor.update({ ...picture, profileIds: profileIds.filter((other) => other !== id) });
    }
    const store = tx.objectStore('profiles');
    const key = await store.index('id').getKey(id);
    if (key === undefined) return [];
    const profile = await store.get(key);
    await store.delete(key);
    return photoOf(profile);
  });
}
