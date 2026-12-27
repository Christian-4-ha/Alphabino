/**
 * Not in the database: it is about this device, so a restored backup must
 * neither contain nor replace it.
 */
const KEY = 'alphabino.lastBackup';

/** When the last backup was saved from this device, or null if there is none as far as known. */
export function getLastBackup(): Date | null {
  try {
    const date = new Date(localStorage.getItem(KEY) ?? '');
    return Number.isNaN(date.getTime()) ? null : date;
  } catch {
    return null;
  }
}

export function setLastBackup(date: Date): void {
  try {
    localStorage.setItem(KEY, date.toISOString());
  } catch {
    // Only the reminder is missing then; the backup itself is safe.
  }
}
