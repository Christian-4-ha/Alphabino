import { toBase64 } from './base64';
import { APP, BackupError, readBackup, VERSION } from './backup-format';
import type { Backup } from './backup-format';
import { openDatabase } from './db';
import { changeWithMedia, forgetMediaUrls, STORES } from './media';
import type { Profile } from './profiles';
import { SETTINGS_KEY, withDefaults } from './settings';

/** Called after every photo or recording. */
type OnProgress = (done: number, total: number) => void;

const ANIMAL_WITHOUT_PHOTO = 'fuchs';

/**
 * Everything in the storage as a JSON file with the media in Base64, as it was
 * at one moment. References to something that is missing are left out, so that
 * the file can always be restored. Rejects when `signal` aborts.
 */
export async function exportBackup(
  { createdAt = new Date(), onProgress, signal }: { createdAt?: Date; onProgress?: OnProgress; signal?: AbortSignal } = {},
): Promise<Blob> {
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
  const known = new Set(mediaIds);
  const children = new Set(profiles.map((p) => p.id));
  const withAvatar = (profile: Profile): Profile =>
    (typeof profile.avatar === 'string' || known.has(profile.avatar.mediaId) ? profile : { ...profile, avatar: ANIMAL_WITHOUT_PHOTO });

  const head = JSON.stringify({
    app: APP,
    version: VERSION,
    createdAt: createdAt.toISOString(),
    profiles: profiles.map(withAvatar),
    progress: progressKeys
      .map(([profileId, modeId], i) => ({ profileId, modeId, progress: progress[i] }))
      .filter((entry) => children.has(entry.profileId)),
    settings: withDefaults(settings),
    ownPictures: ownPictures.filter((p) => known.has(p.image.mediaId)),
    recordings: recordingKeys.map((key, i) => ({ key, mediaId: recordings[i] })).filter((entry) => known.has(entry.mediaId)),
  });

  // One after the other and each at once into a Blob, which browsers keep
  // outside of the memory of the page.
  const media: Blob[] = [];
  for (let cursor = await tx.objectStore('media').openCursor(); cursor; cursor = await cursor.continue()) {
    if (signal?.aborted) throw new Error('The backup is not wanted any more');
    const { bytes, mime } = cursor.value;
    const start = `${media.length > 0 ? ',' : ''}\n{"id":${JSON.stringify(cursor.key)},"mime":${JSON.stringify(mime)},"data":"`;
    media.push(new Blob([start, ...toBase64(bytes), '"}']));
    onProgress?.(media.length, mediaIds.length);
  }
  return new Blob([head.slice(0, -1), ',"media":[', ...media, ']}'], { type: 'application/json' });
}

/** With the date it has where the device is. */
export function backupFileName(date: Date): string {
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  return `alphabino-sicherung-${day}.json`;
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
}

/** Checks `file` completely, then replaces everything by it. Rejects with a `BackupError`, without having changed anything. */
export async function importBackup(file: Blob): Promise<void> {
  await restoreBackup(await readBackup(file));
}
