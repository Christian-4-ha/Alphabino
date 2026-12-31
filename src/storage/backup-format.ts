import { getContent } from '../content';
import type { Letter } from '../content';
import { CASE_MODES, caseModeOf } from '../learning/case-mode';
import type { Latest, LetterState, Progress, Stage } from '../learning/progress';
import { KNOWN_DAYS, KNOWN_STREAK } from '../learning/statistics';
import type { Day, Statistics, Streak } from '../learning/statistics';
import { WRITING_VARIANTS } from '../learning/writing-variant';
import type { WithAudience } from './audience';
import { Base64Error, fromBase64 } from './base64';
import { isOwnPictureId } from './ids';
import type { NewMedia, RecordingKey } from './media';
import { isMediaType } from './media-type';
import type { MediaKind } from './media-type';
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

export type BackupProblem =
  | 'unreadable' | 'foreign' | 'damaged' | 'newer' | 'no-space' | 'failed'
  /** Something in the storage would be refused when it is restored. */
  | 'not-restorable';

export class BackupError extends Error {
  constructor(readonly reason: BackupProblem) {
    super(`Backup: ${reason}`);
  }
}

/**
 * Only against abuse. The forms leave it to the browser to limit names and
 * words, and 40 emoji can already be 600 UTF-16 units long.
 */
const TEXT_LENGTH = 2_000;
const ID_LENGTH = 100;
const { letters } = getContent('de');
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

type MediaInfo = Omit<NewMedia, 'bytes'>;

function mediaInfoOf(value: unknown): MediaInfo {
  const { id: mediaId, mime } = fieldsOf(value);
  if (typeof mime !== 'string' || !(isMediaType(mime, 'image') || isMediaType(mime, 'audio'))) damaged();
  return { id: id(mediaId), mime };
}

function mediaOf(value: unknown): NewMedia {
  const info = mediaInfoOf(value);
  const { data } = fieldsOf(value);
  if (typeof data !== 'string') damaged();
  try {
    return { ...info, bytes: fromBase64(data) };
  } catch (error) {
    if (error instanceof Base64Error) damaged();
    throw error;
  }
}

function createdAtOf(value: unknown): Date {
  const date = new Date(text(value, ID_LENGTH));
  return Number.isNaN(date.getTime()) ? damaged() : date;
}

/** Accepts any year a clock can show. */
function day(value: unknown): Day {
  return typeof value === 'string' && /^\d{4,6}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value) ? value : damaged();
}

function countsOf(value: unknown): [right: number, wrong: number] {
  const counts = listOf(value, count);
  return counts.length === 2 ? [counts[0], counts[1]] : damaged();
}

function streakOf(value: unknown): Streak {
  const { right, days } = fieldsOf(value);
  const streak = { right: count(right), days: unique(listOf(days, day), (d) => d) };
  const isPossible = streak.right >= 1 && streak.right <= KNOWN_STREAK && streak.days.length >= 1 && streak.days.length <= KNOWN_DAYS;
  return isPossible ? streak : damaged();
}

function statisticsOf(value: unknown): Statistics {
  const { days, streaks } = fieldsOf(value);
  return {
    days: Object.fromEntries(Object.entries(fieldsOf(days)).map(([key, counts]) => [day(key), byLetter(counts, countsOf)])),
    streaks: byLetter(streaks, streakOf),
  };
}

/** `items` if they are not more than a progress remembers. */
const lastOnes = <T>(items: T[]): T[] => (items.length <= 3 ? items : damaged());

function latestOf(value: unknown): Latest {
  const { turn, ways } = fieldsOf(value);
  return { turn: count(turn), ways: lastOnes(listOf(ways, (way) => oneOf(way, CASE_MODES))) };
}

function progressOf(value: unknown): Progress {
  const { states, introduced, taskCount, missesInRow, recent, latest, statistics } = fieldsOf(value);
  return {
    states: byLetter(states, (state): LetterState => {
      const { stage, lastSeen } = fieldsOf(state);
      return { stage: oneOf(stage, stages), lastSeen: count(lastSeen) };
    }),
    introduced: uniqueLetters(introduced),
    taskCount: count(taskCount),
    missesInRow: count(missesInRow),
    recent: lastOnes(listOf(recent, letter)),
    // Missing in what comes from before version 1.2.
    ...(latest === undefined ? {} : { latest: latestOf(latest) }),
    ...(statistics === undefined ? {} : { statistics: statisticsOf(statistics) }),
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

/** Everything but the content of the `media`, which the rest refers to. */
function metadataOf(file: Fields, media: MediaInfo[]): Omit<Backup, 'media'> {
  const types = new Map(unique(media, (m) => m.id).map((m) => [m.id, m.mime]));
  const reference = (value: unknown, kind: MediaKind): string => {
    const mediaId = id(value);
    return isMediaType(types.get(mediaId) ?? '', kind) ? mediaId : damaged();
  };
  const photo = (value: unknown) => ({ mediaId: reference(fieldsOf(value).mediaId, 'image') });

  const profiles = unique(listOf(file.profiles, (value): Profile => {
    const { id: profileId, name, avatar, caseMode, isMixed, active, standardOverrides, writingVariant } = fieldsOf(value);
    const profile: Profile = {
      id: id(profileId),
      name: text(name, TEXT_LENGTH),
      avatar: typeof avatar === 'string' ? avatar : photo(avatar),
      caseMode: caseModeOf(caseMode) ?? damaged(),
      ...(isMixed === undefined ? {} : { isMixed: oneOf(isMixed, [true] as const) }),
      active: uniqueLetters(active),
      standardOverrides: byLetter(standardOverrides, id),
      ...(writingVariant === undefined ? {} : { writingVariant: oneOf(writingVariant, WRITING_VARIANTS) }),
    };
    // It becomes part of an address.
    if (typeof avatar === 'string' && !/^[a-z]{1,40}$/.test(avatar)) damaged();
    return profile.active.length > 0 ? profile : damaged();
  }), (p) => p.id);
  const children = profiles.map((p) => p.id);

  /** Backups from before version 1.2 say nothing about it. */
  function audienceFields({ profileIds, isForAll }: Fields): WithAudience {
    if (profileIds !== undefined) return { profileIds: unique(listOf(profileIds, (child) => oneOf(child, children)), (child) => child) };
    return isForAll === undefined ? {} : { isForAll: oneOf(isForAll, [true] as const) };
  }

  return {
    createdAt: createdAtOf(file.createdAt),
    profiles,
    progress: unique(listOf(file.progress, (value) => {
      const { profileId, modeId, progress } = fieldsOf(value);
      return { profileId: oneOf(profileId, children), modeId: id(modeId), progress: progressOf(progress) };
    }), (p) => JSON.stringify([p.profileId, p.modeId])),
    settings: settingsOf(file.settings),
    ownPictures: unique(listOf(file.ownPictures, (value): OwnPicture => {
      const fields = fieldsOf(value);
      const own = id(fields.id);
      if (!isOwnPictureId(own)) damaged();
      return {
        id: own, letter: letter(fields.letter), word: text(fields.word, TEXT_LENGTH), image: photo(fields.image), ...audienceFields(fields),
      };
    }), (p) => p.id),
    recordings: unique(listOf(file.recordings, (value) => {
      const { key, mediaId } = fieldsOf(value);
      return { key: recordingKeyOf(key), mediaId: reference(mediaId, 'audio') };
    }), (r) => r.key),
  };
}

function contentOf(file: Fields): Backup {
  const media = listOf(file.media, mediaOf);
  return { ...metadataOf(file, media), media };
}

/** Rejects with `not-restorable` what `readBackup` would refuse: `metadata` is the JSON of a backup without its media. */
export function requireRestorable(metadata: string, media: MediaInfo[]): void {
  try {
    metadataOf(fieldsOf(JSON.parse(metadata)), media.map(mediaInfoOf));
  } catch (error) {
    throw error instanceof BackupError ? new BackupError('not-restorable') : error;
  }
}

/**
 * Reads and checks a backup completely, without touching the storage. Rejects
 * with a `BackupError`. Only what is wrong with the file itself counts as
 * `damaged` or `foreign`: parents might throw it away.
 */
export async function readBackup(file: Blob): Promise<Backup> {
  try {
    return await read(file);
  } catch (error) {
    // For example too little memory.
    throw error instanceof BackupError ? error : new BackupError('failed');
  }
}

async function read(file: Blob): Promise<Backup> {
  let start: string;
  let whole: string;
  try {
    start = await file.slice(0, 1_000).text();
    // A film chosen by mistake should not fill the memory first.
    if (!start.trimStart().startsWith('{')) throw new BackupError('foreign');
    whole = await file.text();
  } catch (error) {
    throw error instanceof DOMException ? new BackupError('unreadable') : error;
  }

  let content: unknown;
  try {
    content = JSON.parse(whole);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new BackupError(/"app"\s*:\s*"alphabino"/.test(start) ? 'damaged' : 'foreign');
  }
  if (!isFields(content) || content.app !== APP) throw new BackupError('foreign');
  // Before the rest, which may look different in a newer version.
  if (count(content.version) > VERSION) throw new BackupError('newer');
  if (content.version === 0) damaged();
  return contentOf(content);
}
