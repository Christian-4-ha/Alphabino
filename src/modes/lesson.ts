import type { Content, Letter, Picture } from '../content';
import type { CaseMode } from '../learning/case-mode';
import { pickTask } from '../learning/picker';
import type { Choice } from '../learning/picker';
import { introOrder } from '../learning/progress';
import { learnt, readyWays } from '../learning/ways';
import type { Answer, Course, Ways } from '../learning/ways';
import { isOwnPictureId } from '../storage/ids';
import type { Library } from '../storage/library';

export interface LessonSetup {
  content: Content;
  library: Library;
  active: Letter[];
  /** What the child has learnt. Empty if it plays for the first time. */
  ways: Ways;
  /** The ways of writing the next task may come in. Asked before every task. */
  offered(): CaseMode[];
  /** Returns values in [0, 1). */
  random: () => number;
  /** True for a picture that cannot be shown. That may turn out late. */
  isBroken(picture: Picture): boolean;
}

/** Which letter comes next, and with which pictures. The same for all games with letters. */
export interface Lesson {
  readonly course: Course;
  /** The letter for the next task and the way of writing it comes in. */
  pick(): Choice;
  learn(answer: Answer): void;
  /** All pictures of `letter` that can be shown, the standard first. Never empty. */
  picturesOf(letter: Letter): Picture[];
}

export function createLesson({ content, library, active, ways: stored, offered, random, isBroken }: LessonSetup): Lesson {
  const withOwnPicture = content.letters.filter((l) => library.byLetter[l].some((p) => isOwnPictureId(p.id)));
  const course: Course = { order: introOrder(content.introOrder, withOwnPicture), active };
  let ways = readyWays(stored, course);
  return {
    course,
    pick: () => pickTask(ways, offered(), active, random),
    learn(answer) { ways = readyWays(learnt(ways, answer, course), course); },
    picturesOf(letter) {
      const good = library.byLetter[letter].filter((p) => !isBroken(p));
      return good.length > 0 ? good : content.pictures.filter((p) => p.letter === letter).slice(0, 1);
    },
  };
}
