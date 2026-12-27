import type { Letter } from '../content';
import { requireActive, stateOf, usableLetters, type Progress } from './progress';

/** Stage from which a letter counts as secure, so asking it is a likely success. */
export const SECURE_STAGE = 4;

function pickEvenly(letters: Letter[], random: () => number): Letter {
  return letters[Math.floor(random() * letters.length)];
}

/** Highest stage first; among equals the one unseen for longest. */
function safest(p: Progress, letters: Letter[]): Letter {
  return letters.reduce((best, letter) => {
    const a = stateOf(p, letter);
    const b = stateOf(p, best);
    const better = a.stage > b.stage || (a.stage === b.stage && a.lastSeen < b.lastSeen);
    return better ? letter : best;
  });
}

/** Unsure letters and letters not asked for a while come up more often. */
function weight(p: Progress, letter: Letter): number {
  const { stage, lastSeen } = stateOf(p, letter);
  return 6 - stage + Math.min(5, Math.floor((p.taskCount - lastSeen) / 20));
}

function pickWeighted(p: Progress, letters: Letter[], random: () => number): Letter {
  const total = letters.reduce((sum, letter) => sum + weight(p, letter), 0);
  let rest = random() * total;
  for (const letter of letters) {
    rest -= weight(p, letter);
    if (rest < 0) return letter;
  }
  return letters[letters.length - 1];
}

/** Chooses the letter of the next task. `random` returns values in [0, 1). */
export function pickLetter(p: Progress, active: Letter[], random: () => number): Letter {
  requireActive(active);
  const usable = usableLetters(p, active);
  const pool = usable.length > 0 ? usable : active;

  // Rule 1: never the same letter twice in a row, unless there is no other.
  const others = pool.filter((letter) => letter !== p.recent.at(-1));
  const candidates = others.length > 0 ? others : pool;

  // Rule 2: after two misses in a row, the safest letter.
  if (p.missesInRow >= 2) return safest(p, candidates);

  // Rule 3: at least every fourth task is a secure letter, once there is one.
  const isSecure = (letter: Letter) => stateOf(p, letter).stage >= SECURE_STAGE;
  const secure = candidates.filter(isSecure);
  const hadSecure = p.recent.some((letter) => pool.includes(letter) && isSecure(letter));
  if (!hadSecure && secure.length > 0) return pickEvenly(secure, random);

  // Rule 4: weighted by how unsure the letter is and how long it was not asked.
  return pickWeighted(p, candidates, random);
}
