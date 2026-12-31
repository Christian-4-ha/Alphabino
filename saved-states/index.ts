import { readdirSync, readFileSync } from 'node:fs';
import type { DatabaseDump } from './database';

type ProgressText = Record<string, { tasks: number; stages: string; answers: string; known: string }>;
/** Media as text: its type and size. */
type MediaText = string;

/**
 * What an unchanged family has to find in every later version. What was done
 * is written down by hand; how far each letter is and the sizes of the media
 * were read from the frozen files, not from what the tests find. Pictures are
 * called by their words. The tests compare each progress completely with
 * `database.json` and `backup.json`; here it is in short.
 */
export interface Expected {
  children: {
    name: string;
    avatar: string | MediaText;
    lastChoice: string;
    active: string;
    /** The own pictures this child comes across. */
    sees: string[];
    /** The picture a child is asked for, where it is not the usual one. */
    standards: Record<string, string>;
    /** For each way of writing: how far each letter is, and the right and wrong answers since version 1.2. */
    progress: ProgressText;
    /** How it has practised writing last, and its progress in both ways to do so, since version 2.0. */
    lastVariant?: string;
    writing?: { free: ProgressText; trace: ProgressText };
  }[];
  ownPictures: { letter: string; word: string; photo: MediaText; for: string | string[]; recording: MediaText | null }[];
  /** Recorded sounds of letters. */
  sounds: Record<string, MediaText>;
  /** Recorded words of pictures that come with the app. */
  words: Record<string, MediaText>;
  letterAudio: string;
  hidden: string[];
  generalStandards: Record<string, string>;
  /** All photos and recordings together. */
  mediaCount: number;
}

export interface SavedState {
  version: string;
  folder: URL;
  database: DatabaseDump;
  /** The file as parents have saved it. */
  backup: Buffer<ArrayBuffer>;
  expected: Expected;
}

const isVersion = (name: string): boolean => /^\d+\.\d+$/.test(name);
const byVersion = (a: string, b: string): number => a.localeCompare(b, 'en', { numeric: true });

/** One for each version there is a folder for, so that a new one is tested without any further change. */
export const savedStates: SavedState[] = readdirSync(new URL('.', import.meta.url)).filter(isVersion).sort(byVersion).map((version) => {
  const folder = new URL(`./${version}/`, import.meta.url);
  const read = (name: string) => readFileSync(new URL(name, folder));
  return {
    version,
    folder,
    database: JSON.parse(read('database.json').toString()),
    backup: read('backup.json'),
    expected: JSON.parse(read('expected.json').toString()),
  };
});

/** The records of a store. */
export const recordsOf = ({ stores }: DatabaseDump, name: string) => stores.find((store) => store.name === name)?.records ?? [];

export interface MediaRecord { mime: string; bytes: { $bytes: string } }
/** All photos and recordings by their ids, with their content as Base64. */
export const mediaOf = (dump: DatabaseDump): Record<string, MediaRecord> =>
  Object.fromEntries(recordsOf(dump, 'media').map(({ key, value }) => [key as string, value as MediaRecord]));
