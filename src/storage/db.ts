import { openDB } from 'idb';
import type { DBSchema, IDBPDatabase } from 'idb';
import type { Progress } from '../learning/progress';
import type { RecordingKey } from './media';
import type { OwnPicture } from './pictures';
import type { Profile } from './profiles';
import type { Settings } from './settings';

/** ArrayBuffer instead of Blob, because Safari is unreliable with stored Blobs. */
export interface StoredMedia {
  bytes: ArrayBuffer;
  mime: string;
}

export interface Schema extends DBSchema {
  /** Numbered keys, so that profiles and pictures keep the order they were added in. */
  profiles: { key: number; value: Profile; indexes: { id: string } };
  ownPictures: { key: number; value: OwnPicture; indexes: { id: string } };
  progress: { key: [profileId: string, modeId: string]; value: Progress };
  settings: { key: 'settings'; value: Settings };
  media: { key: string; value: StoredMedia };
  recordings: { key: RecordingKey; value: string };
}

const NAME = 'alphabino';
const VERSION = 1;

let database: Promise<IDBPDatabase<Schema>> | undefined;

/** The one shared connection. It reopens after a failure or when iOS dropped it in the background. */
export function openDatabase(): Promise<IDBPDatabase<Schema>> {
  if (database) return database;
  const forget = () => {
    if (database === opening) database = undefined;
  };
  const opening = openDB<Schema>(NAME, VERSION, {
    /**
     * All of it happens in one transaction: if anything in here throws, the
     * database stays as the older version left it. saved-states/ has one of
     * each version to try it with.
     */
    upgrade(db, oldVersion, _newVersion, tx) {
      // Whoever opens the database hears of a failure; this keeps the abort from being reported again.
      tx.done.catch(() => {});
      if (oldVersion < 1) {
        db.createObjectStore('profiles', { autoIncrement: true }).createIndex('id', 'id', { unique: true });
        db.createObjectStore('ownPictures', { autoIncrement: true }).createIndex('id', 'id', { unique: true });
        db.createObjectStore('progress');
        db.createObjectStore('settings');
        db.createObjectStore('media');
        db.createObjectStore('recordings');
      }
    },
    /** A newer version of the app wants to upgrade the database. */
    blocking(_current, _blocked, event) {
      forget();
      (event.target as IDBDatabase).close();
    },
    terminated: forget,
  });
  database = opening;
  opening.catch(forget);
  return opening;
}
