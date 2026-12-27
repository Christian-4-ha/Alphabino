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
  /** True for a picture that cannot be shown. That may turn out late. */
  isBroken(picture: Picture): boolean;
}

/** One child's tasks, one after the other. Knows the rules, but nothing of screen and sound. */
export interface Game {
  readonly task: LetterTask;
  readonly solved: boolean;
  /** Another task for the same letter, without the pictures that are broken. */
  replaceBroken(): void;
  /** All pictures of the letter asked that can be shown, the standard first. */
  readonly pictures: Picture[];
  /** Takes a tap on one of the options. The progress to save, if that solved the task. */
  choose(picture: Picture): Progress | undefined;
  /** The one of `pictures` to be seen after the solution. */
  readonly shown: Picture;
  /** Goes on to the next of `pictures`; after the last one it starts again. */
  showAnother(): void;
  next(): void;
}

export function createGame({ content, library, caseMode, active, progress: stored, random, isBroken }: GameSetup): Game {
  const withOwnPicture = content.letters.filter((l) => library.byLetter[l].some((p) => isOwnPictureId(p.id)));
  const order = introOrder(content.introOrder, withOwnPicture);
  let progress = stored ?? emptyProgress(order, active);

  function picturesOf(letter: Letter): Picture[] {
    const good = library.byLetter[letter].filter((p) => !isBroken(p));
    return good.length > 0 ? good : content.pictures.filter((p) => p.letter === letter).slice(0, 1);
  }
  function taskFor(letter: Letter): LetterTask {
    const pictures = Object.fromEntries(content.letters.map((l) => [l, picturesOf(l)])) as Library['byLetter'];
    return buildTask(letter, pictures, content, caseMode, random);
  }
  let task: LetterTask;
  let shown: Picture;
  let missed: boolean;
  let solved: boolean;
  function begin(letter: Letter): void {
    task = taskFor(letter);
    [shown] = picturesOf(letter);
    missed = false;
    solved = false;
  }
  const next = () => begin(pickLetter(progress, active, random));
  next();

  return {
    get task() { return task; },
    get solved() { return solved; },
    get pictures() { return picturesOf(task.letter); },
    replaceBroken: () => begin(task.letter),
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
    get shown() { return shown; },
    showAnother() {
      const all = picturesOf(task.letter);
      shown = all[(all.indexOf(shown) + 1) % all.length];
    },
    next,
  };
}
