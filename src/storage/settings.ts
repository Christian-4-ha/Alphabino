import type { Letter } from '../content';
import { openDatabase } from './db';

export const SETTINGS_KEY = 'settings';

export interface Settings {
  letterAudio: 'sound' | 'name';
  /** Picture ids, valid for all children. */
  standards: Partial<Record<Letter, string>>;
  /** Ids of hidden pictures. */
  hidden: string[];
}

export const withDefaults = (stored: Settings | undefined): Settings =>
  ({ letterAudio: 'sound', standards: {}, hidden: [], ...stored });

export async function getSettings(): Promise<Settings> {
  return withDefaults(await (await openDatabase()).get('settings', SETTINGS_KEY));
}

export async function saveSettings(settings: Settings): Promise<void> {
  await (await openDatabase()).put('settings', settings, SETTINGS_KEY);
}

/** Replaces the settings by what `change` makes of their newest state and returns them. */
export async function changeSettings(change: (settings: Settings) => Settings): Promise<Settings> {
  const tx = (await openDatabase()).transaction('settings', 'readwrite');
  const changed = change(withDefaults(await tx.store.get(SETTINGS_KEY)));
  await Promise.all([tx.store.put(changed, SETTINGS_KEY), tx.done]);
  return changed;
}
