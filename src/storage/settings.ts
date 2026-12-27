import type { Letter } from '../content';
import { openDatabase } from './db';

export interface Settings {
  letterAudio: 'sound' | 'name';
  /** Picture ids, valid for all children. */
  standards: Partial<Record<Letter, string>>;
  /** Ids of hidden pictures. */
  hidden: string[];
}

export async function getSettings(): Promise<Settings> {
  const stored = await (await openDatabase()).get('settings', 'settings');
  return { letterAudio: 'sound', standards: {}, hidden: [], ...stored };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await (await openDatabase()).put('settings', settings, 'settings');
}
