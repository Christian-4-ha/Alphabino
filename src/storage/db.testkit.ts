import 'fake-indexeddb/auto';
import type { Progress } from '../learning/progress';
import { openDatabase } from './db';
import { addMedia, changeWithMedia, newMedia } from './media';

/** Empties every store, so that each test starts on a fresh device. */
export async function clearDatabase(): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(db.objectStoreNames, 'readwrite');
  await Promise.all([...tx.objectStoreNames].map((name) => tx.objectStore(name).clear()));
  await tx.done;
}

export const bytes = (...values: number[]): ArrayBuffer => new Uint8Array(values).buffer;

/** Stores media that nothing refers to yet. */
export async function putMedia(content: ArrayBuffer, mime: string): Promise<string> {
  const media = newMedia({ bytes: content, mime });
  await changeWithMedia(async (tx) => {
    await addMedia(tx, media);
    return [];
  });
  return media.id;
}

/** Media in use stays. */
export const deleteMedia = (id: string): Promise<void> => changeWithMedia(async () => [id]);

/** Stores a progress under a key of its own, like "letters", which versions before 1.2 had for all ways of writing. */
export async function putProgress(profileId: string, key: string, progress: Progress): Promise<void> {
  await (await openDatabase()).put('progress', progress, [profileId, key]);
}
