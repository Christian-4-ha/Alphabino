import 'fake-indexeddb/auto';
import { openDatabase } from './db';

/** Empties every store, so that each test starts on a fresh device. */
export async function clearDatabase(): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(db.objectStoreNames, 'readwrite');
  await Promise.all([...tx.objectStoreNames].map((name) => tx.objectStore(name).clear()));
  await tx.done;
}

export const bytes = (...values: number[]): ArrayBuffer => new Uint8Array(values).buffer;
