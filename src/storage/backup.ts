import { fieldsFor } from './audience';
import { toBase64 } from './base64';
import { APP, BackupError, readBackup, requireRestorable, VERSION } from './backup-format';
import type { Backup } from './backup-format';
import { openDatabase } from './db';
import { changeWithMedia, forgetMediaUrls, STORES } from './media';
import { tellOtherTabs } from './other-tabs';
import { isOwnPictureId } from './ids';
import { upToDate } from './profiles';
import { SETTINGS_KEY, withDefaults } from './settings';

/** Called after every photo or recording. */
type OnProgress = (done: number, total: number) => void;

export interface ExportedBackup {
  file: Blob;
  /** How many photos and recordings are not in it, because the storage has lost them. */
  missing: number;
}

const ANIMAL_WITHOUT_PHOTO = 'fuchs';
const PICTURE_KEY = 'picture:';

/**
 * Everything in the storage as a JSON file with the media in Base64, as it was
 * at one moment. What refers to something missing is left out, and nothing is
 * exported that could not be restored: this rejects with a `BackupError` then.
 * Also rejects when `signal` aborts.
 */
export async function exportBackup(
  { createdAt = new Date(), onProgress, signal }: { createdAt?: Date; onProgress?: OnProgress; signal?: AbortSignal } = {},
): Promise<ExportedBackup> {
  const tx = (await openDatabase()).transaction(STORES);
  tx.done.catch(() => {});
  const [profiles, progressKeys, progress, settings, ownPictures, recordingKeys, recordings, mediaIds] = await Promise.all([
    tx.objectStore('profiles').getAll(),
    tx.objectStore('progress').getAllKeys(),
    tx.objectStore('progress').getAll(),
    tx.objectStore('settings').get(SETTINGS_KEY),
    tx.objectStore('ownPictures').getAll(),
    tx.objectStore('recordings').getAllKeys(),
    tx.objectStore('recordings').getAll(),
    tx.objectStore('media').getAllKeys(),
  ]);
  const stored = new Set(mediaIds);
  const used = new Set<string>();
  let missing = 0;
  /** Notes that the media is needed. */
  function isThere(mediaId: string): boolean {
    if (stored.has(mediaId)) used.add(mediaId);
    else missing++;
    return stored.has(mediaId);
  }
  const children = new Set(profiles.map((p) => p.id));
  const pictures = ownPictures
    .filter((p) => isThere(p.image.mediaId))
    .map((p) => (p.profileIds ? { ...p, isForAll: undefined, ...fieldsFor(p.profileIds, [...children]) } : p));
  const pictureIds = new Set(pictures.map((p) => p.id));
  /** The recorded word of an own picture that is left out would never be heard. */
  function isReachable(key: string): boolean {
    const pictureId = key.startsWith(PICTURE_KEY) ? key.slice(PICTURE_KEY.length) : '';
    return !isOwnPictureId(pictureId) || pictureIds.has(pictureId);
  }

  const head = JSON.stringify({
    app: APP,
    version: VERSION,
    createdAt: createdAt.toISOString(),
    profiles: profiles.map(upToDate).map((p) => (typeof p.avatar === 'string' || isThere(p.avatar.mediaId) ? p : { ...p, avatar: ANIMAL_WITHOUT_PHOTO })),
    progress: progressKeys
      .map(([profileId, modeId], i) => ({ profileId, modeId, progress: progress[i] }))
      .filter((entry) => children.has(entry.profileId)),
    settings: withDefaults(settings),
    ownPictures: pictures,
    recordings: recordingKeys
      .map((key, i) => ({ key, mediaId: recordings[i] }))
      .filter(({ key, mediaId }) => isReachable(key) && isThere(mediaId)),
  });

  // One after the other and each at once into a Blob, which browsers keep
  // outside of the memory of the page.
  const media: Blob[] = [];
  const infos: { id: string; mime: string }[] = [];
  for (let cursor = await tx.objectStore('media').openCursor(); cursor; cursor = await cursor.continue()) {
    if (signal?.aborted) throw new Error('The backup is not wanted any more');
    if (!used.has(cursor.key)) continue;
    const { bytes, mime } = cursor.value;
    infos.push({ id: cursor.key, mime });
    const start = `${media.length > 0 ? ',' : ''}\n{"id":${JSON.stringify(cursor.key)},"mime":${JSON.stringify(mime)},"data":"`;
    media.push(new Blob([start, ...toBase64(bytes), '"}']));
    onProgress?.(media.length, used.size);
  }
  // While the original data still exists.
  requireRestorable(head, infos);
  return { file: new Blob([head.slice(0, -1), ',"media":[', ...media, ']}'], { type: 'application/json' }), missing };
}

/** With the date it has where the device is. */
export function backupFileName(date: Date): string {
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  return `alphabino-sicherung-${day}.json`;
}

/** How much there is that restoring would replace. */
export async function countStored(): Promise<{ profiles: number; ownPictures: number; recordings: number }> {
  const tx = (await openDatabase()).transaction(['profiles', 'ownPictures', 'recordings']);
  const [profiles, ownPictures, recordings] = await Promise.all([
    tx.objectStore('profiles').count(), tx.objectStore('ownPictures').count(), tx.objectStore('recordings').count(),
  ]);
  return { profiles, ownPictures, recordings };
}

/**
 * Replaces everything in the storage by the content of `backup`, or changes
 * nothing and rejects with a `BackupError`.
 */
export async function restoreBackup(backup: Backup, onProgress?: OnProgress): Promise<void> {
  try {
    await changeWithMedia(async (tx) => {
      await Promise.all(STORES.map((name) => tx.objectStore(name).clear()));
      for (const profile of backup.profiles) await tx.objectStore('profiles').put(profile);
      for (const { profileId, modeId, progress } of backup.progress) await tx.objectStore('progress').put(progress, [profileId, modeId]);
      for (const picture of backup.ownPictures) await tx.objectStore('ownPictures').put(picture);
      for (const { key, mediaId } of backup.recordings) await tx.objectStore('recordings').put(mediaId, key);
      // One after the other, so that not all of them are copied at the same time.
      for (const [i, { id, bytes, mime }] of backup.media.entries()) {
        await tx.objectStore('media').put({ bytes, mime }, id);
        onProgress?.(i + 1, backup.media.length);
      }
      await tx.objectStore('settings').put(backup.settings, SETTINGS_KEY);
      return [];
    });
  } catch (error) {
    throw new BackupError((error as DOMException | null)?.name === 'QuotaExceededError' ? 'no-space' : 'failed');
  }
  // The same ids may stand for other media now.
  forgetMediaUrls();
  tellOtherTabs();
}

/** Checks `file` completely, then replaces everything by it. Rejects with a `BackupError`, without having changed anything. */
export async function importBackup(file: Blob): Promise<void> {
  await restoreBackup(await readBackup(file));
}
