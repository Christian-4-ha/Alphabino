import type { Letter } from '../content';
import type { CaseMode } from './case-mode';
import type { Statistics } from './statistics';

export type Stage = 0 | 1 | 2 | 3 | 4 | 5;

export interface LetterState {
  stage: Stage;
  /** Number of the task in which the letter was last asked. */
  lastSeen: number;
}

/**
 * What a child has learnt in one way of writing. Before version 1.2 there was
 * one for all of them together, without the optional parts. Version 1.1 can
 * still read and export these records; that needs the other parts as they are.
 */
export interface Progress {
  states: Partial<Record<Letter, LetterState>>;
  /** Letters the child has met, oldest first. */
  introduced: Letter[];
  taskCount: number;
  missesInRow: number;
  /** The last three letters asked, newest last. Like the misses, those of the child at that time, in any way of writing. */
  recent: Letter[];
  latest?: Latest;
  statistics?: Statistics;
}

/** The last task that has changed a progress, seen across all ways of writing. */
export interface Latest {
  /** Its number, counted across all of them. The highest one shows which progress is the newest. */
  turn: number;
  /** The ways of writing of the `recent` letters, newest last, as far as known. */
  ways: CaseMode[];
}

/** Letters a child starts with, and the number looked at before adding one. */
const GROUP_SIZE = 10;
/** Stage from which a letter counts towards introducing the next one. */
const READY_STAGE = 3;
/** How many of the group must be ready before the next letter is added. */
const READY_COUNT = 7;

export function requireActive(active: Letter[]): void {
  if (active.length === 0) throw new Error('At least one active letter is required');
}

export function stateOf(p: Progress, letter: Letter): LetterState {
  return p.states[letter] ?? { stage: 0, lastSeen: 0 };
}

/** Introduced letters that are also active, in order of introduction. */
export function usableLetters(p: Progress, active: Letter[]): Letter[] {
  return p.introduced.filter((letter) => active.includes(letter));
}

/** Adds active letters from `order` until ten are usable or none are left. */
function topUp(p: Progress, order: Letter[], active: Letter[]): Letter[] {
  const missing = Math.max(0, GROUP_SIZE - usableLetters(p, active).length);
  const next = order.filter((l) => active.includes(l) && !p.introduced.includes(l));
  return [...p.introduced, ...next.slice(0, missing)];
}

function introduce(p: Progress, order: Letter[], active: Letter[]): Letter[] {
  const usable = usableLetters(p, active);
  if (usable.length < GROUP_SIZE) return topUp(p, order, active);

  const ready = usable.slice(-GROUP_SIZE).filter((l) => stateOf(p, l).stage >= READY_STAGE);
  if (ready.length < READY_COUNT) return p.introduced;

  const next = order.find((l) => active.includes(l) && !p.introduced.includes(l));
  return next ? [...p.introduced, next] : p.introduced;
}

export function emptyProgress(order: Letter[], active: Letter[]): Progress {
  requireActive(active);
  const empty: Progress = { states: {}, introduced: [], taskCount: 0, missesInRow: 0, recent: [] };
  return { ...empty, introduced: topUp(empty, order, active) };
}

/** What a child goes on with: `stored` with enough letters to choose from, or a new start. */
export function readyToPlay(stored: Progress | undefined, order: Letter[], active: Letter[]): Progress {
  if (!stored) return emptyProgress(order, active);
  requireActive(active);
  return { ...stored, introduced: topUp(stored, order, active) };
}

/** `base` with the letters that have their own picture moved to the front. */
export function introOrder(base: Letter[], withOwnPicture: Letter[]): Letter[] {
  const own = base.filter((l) => withOwnPicture.includes(l));
  const others = base.filter((l) => !withOwnPicture.includes(l));
  return [...own, ...others];
}

export function recordAnswer(
  p: Progress,
  letter: Letter,
  firstTry: boolean,
  order: Letter[],
  active: Letter[],
): Progress {
  requireActive(active);
  const taskCount = p.taskCount + 1;
  const change = firstTry ? 1 : -1;
  const stage = Math.min(5, Math.max(0, stateOf(p, letter).stage + change)) as Stage;
  const answered: Progress = {
    ...p,
    states: { ...p.states, [letter]: { stage, lastSeen: taskCount } },
    taskCount,
    missesInRow: firstTry ? 0 : p.missesInRow + 1,
    recent: [...p.recent, letter].slice(-3),
  };
  return { ...answered, introduced: introduce(answered, order, active) };
}
