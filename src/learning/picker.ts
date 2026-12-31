import type { Letter } from '../content';
import type { CaseMode } from './case-mode';
import { requireActive, stateOf, usableLetters, type Progress } from './progress';
import { isKnown } from './statistics';
import { newestOf } from './ways';
import type { Ways } from './ways';

/** Stage from which a letter counts as secure, so asking it is a likely success. */
export const SECURE_STAGE = 4;
/** So many other letters come between two tasks with the same one, if there are enough. */
const LETTERS_BETWEEN = 3;
/** How much less often a known letter comes up than another one that is as sure. */
const KNOWN_WEIGHT = 1 / 4;

/** What a child can be asked next: a letter in one way of writing. */
export interface Choice {
  letter: Letter;
  way: CaseMode;
}
type Candidate = Choice & { progress: Progress };

const isSecure = (p: Progress | undefined, letter: Letter): boolean => p !== undefined && stateOf(p, letter).stage >= SECURE_STAGE;
const unseen = ({ progress, letter }: Candidate): number => progress.taskCount - stateOf(progress, letter).lastSeen;

function candidatesOf(way: CaseMode, progress: Progress, active: Letter[]): Candidate[] {
  const usable = usableLetters(progress, active);
  return (usable.length > 0 ? usable : active).map((letter) => ({ letter, way, progress }));
}

/**
 * Those without the last letters. With few letters fewer are left out, so that
 * there are still two to choose from: a child would learn a fixed order
 * instead of the letters. Only two letters have to take turns.
 */
function spreadOut(all: Candidate[], recent: Letter[]): Candidate[] {
  const count = new Set(all.map(({ letter }) => letter)).size;
  const between = Math.min(LETTERS_BETWEEN, Math.max(1, count - 2));
  const others = all.filter(({ letter }) => !recent.slice(-between).includes(letter));
  return others.length > 0 ? others : all;
}

/** Known letters before others, then by stage. Several can be equally safe. */
function safest(all: Candidate[]): Candidate[] {
  // Stages go up to 5.
  const rank = ({ progress, letter }: Candidate): number => stateOf(progress, letter).stage + (isKnown(progress.statistics, letter) ? 6 : 0);
  const highest = Math.max(...all.map(rank));
  return all.filter((c) => rank(c) === highest);
}

/** Unsure letters and letters not asked for a while come up more often, known ones only now and then. */
function weight(c: Candidate): number {
  const { stage } = stateOf(c.progress, c.letter);
  return (6 - stage + Math.min(5, Math.floor(unseen(c) / 20))) * (isKnown(c.progress.statistics, c.letter) ? KNOWN_WEIGHT : 1);
}

function pickWeighted(all: Candidate[], random: () => number): Candidate {
  let rest = random() * all.reduce((sum, c) => sum + weight(c), 0);
  for (const c of all) {
    rest -= weight(c);
    if (rest < 0) return c;
  }
  return all[all.length - 1];
}

/** One of the last letters was secure in the way of writing it was asked in, or if that is not known, in one of the `offered`. */
function hadSecure(ways: Ways, offered: CaseMode[], active: Letter[], { recent, latest }: Progress): boolean {
  return recent.some((letter, i) => {
    const way = latest?.ways.at(i - recent.length);
    return active.includes(letter) && (way ? [way] : offered).some((w) => isSecure(ways[w], letter));
  });
}

/**
 * Chooses the next task from the ways of writing `offered`, of which `ways`
 * has the progress. `random` returns values in [0, 1).
 */
export function pickTask(ways: Ways, offered: CaseMode[], active: Letter[], random: () => number): Choice {
  requireActive(active);
  const all = offered.flatMap((way) => (ways[way] ? candidatesOf(way, ways[way], active) : []));
  const newest = newestOf(ways);
  if (!newest || all.length === 0) throw new Error('Progress in an offered way of writing is required');
  const { letter, way } = pick();
  return { letter, way };

  function pick(): Candidate {
    // Rule 1: three other letters between two tasks with the same one, fewer if there are few. It holds for all other rules.
    const candidates = spreadOut(all, newest!.recent);

    // Rule 2: after two misses in a row, the safest letter.
    if (newest!.missesInRow >= 2) return pickWeighted(safest(candidates), random);

    // Rule 3: at least every fourth task is a secure letter, once there is one. Known letters are not brought back for that.
    const secure = candidates.filter((c) => isSecure(c.progress, c.letter) && !isKnown(c.progress.statistics, c.letter));
    if (secure.length > 0 && !hadSecure(ways, offered, active, newest!)) return pickWeighted(secure, random);

    // Rule 4: weighted by how unsure the letter is and how long it was not asked.
    return pickWeighted(candidates, random);
  }
}
