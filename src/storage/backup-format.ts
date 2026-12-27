import { getContent } from '../content';
import type { Letter } from '../content';
import type { LetterState, Progress, Stage } from '../learning/progress';
import type { CaseMode } from '../learning/task';
import { fromBase64 } from './base64';
import { isOwnPictureId } from './ids';
import type { NewMedia, RecordingKey } from './media';
import type { OwnPicture } from './pictures';
import type { Profile } from './profiles';
import type { Settings } from './settings';

export const APP = 'alphabino';
/** Of the file format. A higher one comes from a newer version of the app. */
export const VERSION = 1;

/** The content of a backup file, checked. */
export interface Backup {
  createdAt: Date;
  profiles: Profile[];
  progress: { profileId: string; modeId: string; progress: Progress }[];
  settings: Settings;
  ownPictures: OwnPicture[];
  recordings: { key: RecordingKey; mediaId: string }[];
  media: NewMedia[];
}

export type BackupProblem = 'unreadable' | 'foreign' | 'damaged' | 'newer' | 'no-space' | 'failed';

export class BackupError extends Error {
  constructor(readonly reason: BackupProblem) {
    super(`Backup: ${reason}`);
  }
}

/** More than the forms allow, in case a later version of them is more generous. */
const TEXT_LENGTH = 60;
const ID_LENGTH = 100;
const { letters } = getContent('de');
const caseModes = Object.keys({ upper: 1, lower: 1, both: 1, mixed: 1 } satisfies Record<CaseMode, 1>) as CaseMode[];
const stages: Stage[] = [0, 1, 2, 3, 4, 5];

// What is read from a file could be anything. These let through what is as it
// should be, and build new objects from known fields only.

type Fields = Record<string, unknown>;

function damaged(): never {
  throw new BackupError('damaged');
}

const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);
const fieldsOf = (value: unknown): Fields => (isFields(value) ? value : damaged());
const listOf = <T>(value: unknown, read: (item: unknown) => T): T[] => (Array.isArray(value) ? value.map(read) : damaged());
const oneOf = <T>(value: unknown, allowed: readonly T[]): T => (allowed.includes(value as T) ? value as T : damaged());
const count = (value: unknown): number => (Number.isSafeInteger(value) && value as number >= 0 ? value as number : damaged());

function text(value: unknown, maxLength: number): string {
  return typeof value === 'string' && value.trim() !== '' && value.length <= maxLength ? value : damaged();
}
const id = (value: unknown): string => text(value, ID_LENGTH);
const letter = (value: unknown): Letter => oneOf(value, letters);

function unique<T>(items: T[], keyOf: (item: T) => string): T[] {
  return new Set(items.map(keyOf)).size === items.length ? items : damaged();
}
const uniqueLetters = (value: unknown): Letter[] => unique(listOf(value, letter), (l) => l);

/** Only letters can be keys, so nothing like `__proto__` gets in. */
function byLetter<T>(value: unknown, read: (item: unknown) => T): Partial<Record<Letter, T>> {
  return Object.fromEntries(Object.entries(fieldsOf(value)).map(([key, item]) => [letter(key), read(item)]));
}

type MediaKind = 'image' | 'audio';

function mediaOf(value: unknown): NewMedia {
  const { id: mediaId, mime, data } = fieldsOf(value);
  const type = text(mime, ID_LENGTH);
  // The part after the semicolon names the codec of recordings. SVG could contain scripts.
  if (!/^(image|audio)\/[a-z0-9.+-]+(;[ -~]*)?$/i.test(type) || /^image\/svg/i.test(type)) damaged();
  if (typeof data !== 'string') damaged();
  try {
    return { id: id(mediaId), mime: type, bytes: fromBase64(data) };
  } catch {
    return damaged();
  }
}

function createdAtOf(value: unknown): Date {
  const date = new Date(text(value, ID_LENGTH));
  return Number.isNaN(date.getTime()) ? damaged() : date;
}

function progressOf(value: unknown): Progress {
  const { states, introduced, taskCount, missesInRow, recent } = fieldsOf(value);
  const latest = listOf(recent, letter);
  if (latest.length > 3) damaged();
  return {
    states: byLetter(states, (state): LetterState => {
      const { stage, lastSeen } = fieldsOf(state);
      return { stage: oneOf(stage, stages), lastSeen: count(lastSeen) };
    }),
    introduced: uniqueLetters(introduced),
    taskCount: count(taskCount),
    missesInRow: count(missesInRow),
    recent: latest,
  };
}

function settingsOf(value: unknown): Settings {
  const { letterAudio, standards, hidden } = fieldsOf(value);
  return { letterAudio: oneOf(letterAudio, ['sound', 'name'] as const), standards: byLetter(standards, id), hidden: listOf(hidden, id) };
}

function recordingKeyOf(value: unknown): RecordingKey {
  const key = id(value);
  if (key.startsWith('picture:')) return `picture:${id(key.slice('picture:'.length))}`;
  return oneOf(key, letters.map((l) => `letter:${l}` as const));
}

function contentOf(file: Fields): Backup {
  const media = unique(listOf(file.media, mediaOf), (m) => m.id);
  const kinds = new Map(media.map((m) => [m.id, m.mime.slice(0, 5).toLowerCase()]));
  const reference = (value: unknown, kind: MediaKind): string => {
    const mediaId = id(value);
    return kinds.get(mediaId) === kind ? mediaId : damaged();
  };
  const photo = (value: unknown) => ({ mediaId: reference(fieldsOf(value).mediaId, 'image') });

  const profiles = unique(listOf(file.profiles, (value): Profile => {
    const { id: profileId, name, avatar, caseMode, active, standardOverrides } = fieldsOf(value);
    const profile: Profile = {
      id: id(profileId),
      name: text(name, TEXT_LENGTH),
      avatar: typeof avatar === 'string' ? avatar : photo(avatar),
      caseMode: oneOf(caseMode, caseModes),
      active: uniqueLetters(active),
      standardOverrides: byLetter(standardOverrides, id),
    };
    // It becomes part of an address.
    if (typeof avatar === 'string' && !/^[a-z]{1,40}$/.test(avatar)) damaged();
    return profile.active.length > 0 ? profile : damaged();
  }), (p) => p.id);
  const children = profiles.map((p) => p.id);

  return {
    createdAt: createdAtOf(file.createdAt),
    profiles,
    progress: unique(listOf(file.progress, (value) => {
      const { profileId, modeId, progress } = fieldsOf(value);
      return { profileId: oneOf(profileId, children), modeId: id(modeId), progress: progressOf(progress) };
    }), (p) => JSON.stringify([p.profileId, p.modeId])),
    settings: settingsOf(file.settings),
    ownPictures: unique(listOf(file.ownPictures, (value): OwnPicture => {
      const { id: pictureId, letter: ofLetter, word, image } = fieldsOf(value);
      const own = id(pictureId);
      return isOwnPictureId(own) ? { id: own, letter: letter(ofLetter), word: text(word, TEXT_LENGTH), image: photo(image) } : damaged();
    }), (p) => p.id),
    recordings: unique(listOf(file.recordings, (value) => {
      const { key, mediaId } = fieldsOf(value);
      return { key: recordingKeyOf(key), mediaId: reference(mediaId, 'audio') };
    }), (r) => r.key),
    media,
  };
}

/** Reads and checks a backup completely, without touching the storage. Rejects with a `BackupError`. */
export async function readBackup(file: Blob): Promise<Backup> {
  let start: string;
  let whole: string;
  try {
    start = await file.slice(0, 1_000).text();
    // A film chosen by mistake should not fill the memory first.
    if (!start.trimStart().startsWith('{')) throw new BackupError('foreign');
    whole = await file.text();
  } catch (error) {
    throw error instanceof BackupError ? error : new BackupError('unreadable');
  }

  let content: unknown;
  try {
    content = JSON.parse(whole);
  } catch {
    throw new BackupError(/"app"\s*:\s*"alphabino"/.test(start) ? 'damaged' : 'foreign');
  }
  if (!isFields(content) || content.app !== APP) throw new BackupError('foreign');
  // Before the rest, which may look different in a newer version.
  if (count(content.version) > VERSION) throw new BackupError('newer');
  if (content.version === 0) damaged();
  return contentOf(content);
}
