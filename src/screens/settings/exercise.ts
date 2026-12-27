export type Exercise = [number, number];

const FACTORS = [6, 7, 8, 9];
const all: Exercise[] = FACTORS.flatMap((a) => FACTORS.map((b): Exercise => [a, b]));

export const resultOf = ([a, b]: Exercise): number => a * b;

/** A multiplication that few children can do yet; its result differs from that of `previous`. */
export function nextExercise(previous: Exercise | undefined, random: () => number): Exercise {
  const others = all.filter((exercise) => !previous || resultOf(exercise) !== resultOf(previous));
  return others[Math.floor(random() * others.length)];
}
