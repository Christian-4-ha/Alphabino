import { answerInTime } from '../trouble';

export const SAVE_PROBLEM = 'Das Speichern hat nicht geklappt. Bitte noch einmal versuchen.';

/** Controls that react to a tap at once, but in the end show what is stored. */
export interface StoredState<T> {
  /** What is stored, as far as known. */
  readonly current: T;
  /**
   * Runs `change`, which returns what is stored afterwards. After a failure
   * `note` says so, nothing is returned and the storage is read again.
   */
  save(note: HTMLElement, change: () => Promise<T>): Promise<T | undefined>;
}

/** `show` sets the controls; it is called after changes, not for the `first` state. */
export function keepStored<T>(first: T, read: () => Promise<T>, show: (stored: T) => void): StoredState<T> {
  let stored = first;
  let pending = 0;
  let attempts = 0;

  // Not while something is being saved, which would take back those taps.
  const showIfSettled = () => { if (pending === 0) show(stored); };

  return {
    get current() { return stored; },
    async save(note, change) {
      const attempt = ++attempts;
      note.textContent = '';
      pending++;
      const work = change();
      try {
        stored = await answerInTime(work);
        return stored;
      } catch {
        note.textContent = SAVE_PROBLEM;
        // After the time limit the change may still land; the message was wrong then.
        void work.then((late) => {
          if (attempt === attempts) note.textContent = '';
          return late;
        }, read).then((newest) => {
          stored = newest;
          showIfSettled();
        }, () => {});
        return undefined;
      } finally {
        pending--;
        showIfSettled();
      }
    },
  };
}
