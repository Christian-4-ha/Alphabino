import type { Progress } from '../learning/progress';
import { openDatabase } from './db';

export async function loadProgress(profileId: string, modeId: string): Promise<Progress | undefined> {
  return (await openDatabase()).get('progress', [profileId, modeId]);
}

export async function deleteProgress(profileId: string, modeId: string): Promise<void> {
  await (await openDatabase()).delete('progress', [profileId, modeId]);
}

export async function saveProgress(profileId: string, modeId: string, progress: Progress): Promise<void> {
  await (await openDatabase()).put('progress', progress, [profileId, modeId]);
}
