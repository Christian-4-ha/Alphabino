import type { Letter } from '../content';
import { CASE_MODES } from '../learning/case-mode';
import type { CaseMode } from '../learning/case-mode';
import type { Progress } from '../learning/progress';
import { resultsOf } from '../learning/statistics';
import type { LetterResult } from '../learning/statistics';
import { learnt } from '../learning/ways';
import type { Answer, Course, Ways } from '../learning/ways';
import { openDatabase } from './db';

/** What has a progress of its own for each way of writing. The ids contain no colon. */
export interface Exercise {
  modeId: string;
  /** For a mode that can be played in several ways, which are different skills. */
  variant?: string;
}

/**
 * The key of a record is "letters:upper" or "write:free:upper". Until version
 * 1.2 it was only "letters", for all ways of writing. That record stays as it
 * was: it is the start of each of them, and an older version still finds it.
 */
const keyOf = ({ modeId, variant }: Exercise, way: CaseMode): string => [modeId, ...(variant ? [variant] : []), way].join(':');

/** The part of an object store that is needed to read. */
interface Readable {
  get(key: [string, string]): Promise<Progress | undefined>;
}

async function readWays(store: Readable, profileId: string, exercise: Exercise): Promise<Ways> {
  const [before, ...own] = await Promise.all([
    exercise.variant ? undefined : store.get([profileId, exercise.modeId]),
    ...CASE_MODES.map((way) => store.get([profileId, keyOf(exercise, way)])),
  ]);
  return Object.fromEntries(CASE_MODES.map((way, i) => [way, own[i] ?? before]).filter(([, progress]) => progress));
}

export async function loadWays(profileId: string, exercise: Exercise): Promise<Ways> {
  return readWays((await openDatabase()).transaction('progress').store, profileId, exercise);
}

/**
 * Replaces the progress of a child by what `change` makes of its newest state,
 * so that simultaneous changes all count. Stores all of it or nothing. Does
 * nothing if the child does not exist any more, so that no progress stays
 * behind without a child.
 */
export async function changeWays(profileId: string, exercise: Exercise, change: (ways: Ways) => Ways): Promise<void> {
  const tx = (await openDatabase()).transaction(['profiles', 'progress'], 'readwrite');
  // A failed request is reported by itself; this keeps the abort that follows from being reported again.
  tx.done.catch(() => {});
  try {
    const store = tx.objectStore('progress');
    if (await tx.objectStore('profiles').index('id').getKey(profileId) !== undefined) {
      const before = await readWays(store, profileId, exercise);
      const after = change(before);
      for (const way of CASE_MODES) {
        const progress = after[way];
        if (progress && progress !== before[way]) await store.put(progress, [profileId, keyOf(exercise, way)]);
      }
    }
  } catch (error) {
    abort(tx);
    throw error;
  }
  await tx.done;
}

function abort(tx: { abort(): void }): void {
  try {
    tx.abort();
  } catch {
    // Already aborted by the failed request.
  }
}

/**
 * Stores the answers of one game, one after the other. After a failure the
 * returned function rejects, and the answer is stored along with the next one.
 */
export function answerSaver(profileId: string, exercise: Exercise, course: Course): (answer: Answer) => Promise<void> {
  const unsaved: Answer[] = [];
  let latest: Promise<void> = Promise.resolve();
  async function saveAll(): Promise<void> {
    const count = unsaved.length;
    if (count === 0) return;
    await changeWays(profileId, exercise, (ways) => unsaved.slice(0, count).reduce((w, answer) => learnt(w, answer, course), ways));
    unsaved.splice(0, count);
  }
  return (answer) => {
    unsaved.push(answer);
    // Not at the same time: a failed answer must not be stored twice.
    const work = latest.then(saveAll);
    latest = work.catch(() => {});
    return work;
  };
}

/** All ways of writing and variants of a mode, with their statistics and what is left from before version 1.2. */
export async function deleteProgress(profileId: string, modeId: string): Promise<void> {
  const tx = (await openDatabase()).transaction('progress', 'readwrite');
  tx.done.catch(() => {});
  try {
    await tx.store.delete([profileId, modeId]);
    // The semicolon comes right after the colon.
    await tx.store.delete(IDBKeyRange.bound([profileId, `${modeId}:`], [profileId, `${modeId};`], false, true));
  } catch (error) {
    abort(tx);
    throw error;
  }
  await tx.done;
}

/** What there is to see about each of `letters`, for every way of writing. */
export async function loadStatistics(profileId: string, exercise: Exercise, letters: Letter[]): Promise<Record<CaseMode, LetterResult[]>> {
  const { upper, lower, both } = await loadWays(profileId, exercise);
  return {
    upper: resultsOf(upper?.statistics, letters),
    lower: resultsOf(lower?.statistics, letters),
    both: resultsOf(both?.statistics, letters),
  };
}
