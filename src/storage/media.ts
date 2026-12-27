import type { IDBPTransaction } from 'idb';
import type { Letter } from '../content';
import { openDatabase } from './db';
import type { Schema } from './db';
import { newId } from './ids';

export interface MediaRef {
  mediaId: string;
}

export interface OwnPicture {
  /** From `newOwnPictureId()`. */
  id: string;
  letter: Letter;
  word: string;
  image: MediaRef;
}

export type RecordingKey = `letter:${Letter}` | `picture:${string}`;

const STORES = ['profiles', 'ownPictures', 'progress', 'media', 'recordings'] as const;
export type MediaTransaction = IDBPTransaction<Schema, typeof STORES, 'readwrite'>;

/** One object URL per media id; repeated calls would otherwise pile up memory. */
const urls = new Map<string, Promise<string>>();

async function createUrl(id: string): Promise<string> {
  const media = await (await openDatabase()).get('media', id);
  if (!media) throw new Error(`Unknown media: ${id}`);
  return URL.createObjectURL(new Blob([media.bytes], { type: media.mime }));
}

function releaseUrl(id: string): void {
  const url = urls.get(id);
  urls.delete(id);
  url?.then((u) => URL.revokeObjectURL(u), () => {});
}

async function deleteUnused(tx: MediaTransaction, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const [profiles, pictures, recordings] = await Promise.all([
    tx.objectStore('profiles').getAll(),
    tx.objectStore('ownPictures').getAll(),
    tx.objectStore('recordings').getAll(),
  ]);
  const avatars = profiles.map((p) => p.avatar).filter((a) => typeof a !== 'string');
  const used = new Set([...avatars, ...pictures.map((p) => p.image)].map((ref) => ref.mediaId).concat(recordings));
  const unused = ids.filter((id) => !used.has(id));
  await Promise.all(unused.map((id) => tx.objectStore('media').delete(id)));
  return unused;
}

/**
 * Runs `change` in one transaction and deletes the media it returns as no
 * longer needed, unless something else still uses them. If anything fails,
 * nothing is changed. `change` must only wait for the database.
 */
export async function changeWithMedia(change: (tx: MediaTransaction) => Promise<string[]>): Promise<void> {
  const tx = (await openDatabase()).transaction(STORES, 'readwrite');
  tx.done.catch(() => {});
  let deleted: string[];
  try {
    deleted = await deleteUnused(tx, await change(tx));
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // Already aborted by the failed request.
    }
    throw error;
  }
  await tx.done;
  deleted.forEach(releaseUrl);
}

export async function putMedia(bytes: ArrayBuffer, mime: string): Promise<string> {
  const id = newId();
  await (await openDatabase()).put('media', { bytes, mime }, id);
  return id;
}

/** Object URL for an image or recording, valid until the media is deleted. Rejects for an unknown id. */
export function getMediaUrl(id: string): Promise<string> {
  const known = urls.get(id);
  if (known) return known;
  const url = createUrl(id);
  urls.set(id, url);
  url.catch(() => {
    if (urls.get(id) === url) urls.delete(id);
  });
  return url;
}

/** For media that was stored but then not used, such as a rejected recording. Media in use stays. */
export function deleteMedia(id: string): Promise<void> {
  return changeWithMedia(async () => [id]);
}

/** In the order they were added. */
export async function listOwnPictures(): Promise<OwnPicture[]> {
  return (await openDatabase()).getAll('ownPictures');
}

export function saveOwnPicture(picture: OwnPicture): Promise<void> {
  return changeWithMedia(async (tx) => {
    const store = tx.objectStore('ownPictures');
    const key = await store.index('id').getKey(picture.id);
    const old = key === undefined ? undefined : await store.get(key);
    await store.put(picture, key);
    return old ? [old.image.mediaId] : [];
  });
}

/** Also deletes the image and the recording of the picture. */
export function deleteOwnPicture(id: string): Promise<void> {
  return changeWithMedia(async (tx) => {
    const pictures = tx.objectStore('ownPictures');
    const recordings = tx.objectStore('recordings');
    const key = await pictures.index('id').getKey(id);
    if (key === undefined) return [];
    const picture = await pictures.get(key);
    const recording = await recordings.get(`picture:${id}`);
    await pictures.delete(key);
    await recordings.delete(`picture:${id}`);
    return [picture?.image.mediaId, recording].filter((m) => m !== undefined);
  });
}

/** Media id of the recording, or null if there is none. */
export async function getRecording(key: RecordingKey): Promise<string | null> {
  return (await (await openDatabase()).get('recordings', key)) ?? null;
}

/** Sets, replaces or (with null) clears a recording; the previous media is deleted. */
export function setRecording(key: RecordingKey, mediaId: string | null): Promise<void> {
  return changeWithMedia(async (tx) => {
    const store = tx.objectStore('recordings');
    const old = await store.get(key);
    if (mediaId === null) await store.delete(key);
    else await store.put(mediaId, key);
    return old === undefined ? [] : [old];
  });
}
