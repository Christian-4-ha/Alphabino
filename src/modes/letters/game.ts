import type { Content, Letter, Picture } from '../../content';
import { pickLetter } from '../../learning/picker';
import { emptyProgress, introOrder, recordAnswer } from '../../learning/progress';
import type { Progress } from '../../learning/progress';
import { buildTask } from '../../learning/task';
import type { CaseMode, LetterTask } from '../../learning/task';
import { isOwnPictureId } from '../../storage/ids';
import type { Library } from '../../storage/library';

export interface GameSetup {
  content: Content;
  library: Library;
  caseMode: CaseMode;
  active: Letter[];
  /** Undefined for a child that plays for the first time. */
  progress: Progress | undefined;
  /** Returns values in [0, 1). */
  random: () => number;
}

/** One child's tasks, one after the other. Knows the rules, but nothing of screen and sound. */
export interface Game {
  readonly task: LetterTask;
  readonly solved: boolean;
  /** All pictures of the letter asked, the standard first. */
  readonly pictures: Picture[];
  /** Takes a tap on one of the options. The progress to save, if that solved the task. */
  choose(picture: Picture): Progress | undefined;
  /** The one of `pictures` to be seen after the solution. */
  readonly shown: Picture;
  /** Goes on to the next of `pictures`; after the last one it starts again. */
  showAnother(): void;
  next(): void;
}

export function createGame({ content, library, caseMode, active, progress: stored, random }: GameSetup): Game {
  const withOwnPicture = content.letters.filter((l) => library.byLetter[l].some((p) => isOwnPictureId(p.id)));
  const order = introOrder(content.introOrder, withOwnPicture);
  let progress = stored ?? emptyProgress(order, active);

  const newTask = () => buildTask(
    pickLetter(progress, active, random), library.standards, content.soundGroups, caseMode, random,
  );
  let task = newTask();
  let missed = false;
  let solved = false;
  let index = 0;

  return {
    get task() { return task; },
    get solved() { return solved; },
    get pictures() { return library.byLetter[task.letter]; },
    choose(picture) {
      if (solved) return undefined;
      if (picture.id !== task.correctId) {
        missed = true;
        return undefined;
      }
      solved = true;
      progress = recordAnswer(progress, task.letter, !missed, order, active);
      return progress;
    },
    get shown() { return library.byLetter[task.letter][index]; },
    showAnother() { index = (index + 1) % library.byLetter[task.letter].length; },
    next() {
      task = newTask();
      missed = false;
      solved = false;
      index = 0;
    },
  };
}
