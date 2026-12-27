import type { Progress } from '../learning/progress';
import { openDatabase } from './db';

export async function loadProgress(profileId: string, modeId: string): Promise<Progress | undefined> {
  return (await openDatabase()).get('progress', [profileId, modeId]);
}

export async function deleteProgress(profileId: string, modeId: string): Promise<void> {
  await (await openDatabase()).delete('progress', [profileId, modeId]);
}

/** Does nothing if the child does not exist any more, so that no progress stays behind without a child. */
export async function saveProgress(profileId: string, modeId: string, progress: Progress): Promise<void> {
  const tx = (await openDatabase()).transaction(['profiles', 'progress'], 'readwrite');
  // A failed request is reported by itself; this keeps the abort that follows from being reported again.
  tx.done.catch(() => {});
  const key = await tx.objectStore('profiles').index('id').getKey(profileId);
  if (key !== undefined) await tx.objectStore('progress').put(progress, [profileId, modeId]);
  await tx.done;
}
