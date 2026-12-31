import type { Content, Letter, Picture } from '../../content';
import type { CaseMode } from '../../learning/case-mode';
import { pickTask } from '../../learning/picker';
import { introOrder } from '../../learning/progress';
import type { Day } from '../../learning/statistics';
import { buildTask } from '../../learning/task';
import type { LetterTask } from '../../learning/task';
import { learnt, readyWays } from '../../learning/ways';
import type { Answer, Course, Ways } from '../../learning/ways';
import { isOwnPictureId } from '../../storage/ids';
import type { Library } from '../../storage/library';

export interface GameSetup {
  content: Content;
  library: Library;
  active: Letter[];
  /** What the child has learnt. Empty if it plays for the first time. */
  ways: Ways;
  /** The ways of writing the next task may come in. Asked before every task. */
  offered(): CaseMode[];
  today(): Day;
  /** Returns values in [0, 1). */
  random: () => number;
  /** True for a picture that cannot be shown. That may turn out late. */
  isBroken(picture: Picture): boolean;
}

/** One child's tasks, one after the other. Knows the rules, but nothing of screen and sound. */
export interface Game {
  readonly task: LetterTask;
  /** The way of writing the task was chosen for, one of those offered. */
  readonly way: CaseMode;
  readonly course: Course;
  readonly solved: boolean;
  /** Another task for the same letter, without the pictures that are broken. */
  replaceBroken(): void;
  /** All pictures of the letter asked that can be shown, the standard first. */
  readonly pictures: Picture[];
  /** Takes a tap on one of the options while the letter is to be `seen` like this. The answer to save, if that solved the task. */
  choose(picture: Picture, seen: CaseMode): Answer | undefined;
  /** The one of `pictures` to be seen after the solution. */
  readonly shown: Picture;
  /** Goes on to the next of `pictures`; after the last one it starts again. */
  showAnother(): void;
  next(): void;
}

export function createGame({ content, library, active, ways: stored, offered, today, random, isBroken }: GameSetup): Game {
  const withOwnPicture = content.letters.filter((l) => library.byLetter[l].some((p) => isOwnPictureId(p.id)));
  const course: Course = { order: introOrder(content.introOrder, withOwnPicture), active };
  let ways = readyWays(stored, course);

  function picturesOf(letter: Letter): Picture[] {
    const good = library.byLetter[letter].filter((p) => !isBroken(p));
    return good.length > 0 ? good : content.pictures.filter((p) => p.letter === letter).slice(0, 1);
  }
  function taskFor(letter: Letter): LetterTask {
    const pictures = Object.fromEntries(content.letters.map((l) => [l, picturesOf(l)])) as Library['byLetter'];
    return buildTask(letter, pictures, content, random);
  }
  let task: LetterTask;
  let shown: Picture;
  let way: CaseMode;
  /** How the letter was to be seen at the first wrong try. It decides about the task. */
  let missedIn: CaseMode | undefined;
  let solved: boolean;
  function begin(letter: Letter): void {
    task = taskFor(letter);
    [shown] = picturesOf(letter);
    missedIn = undefined;
    solved = false;
  }
  function next(): void {
    const choice = pickTask(ways, offered(), active, random);
    way = choice.way;
    begin(choice.letter);
  }
  next();

  return {
    get task() { return task; },
    get way() { return way; },
    course,
    get solved() { return solved; },
    get pictures() { return picturesOf(task.letter); },
    replaceBroken: () => begin(task.letter),
    choose(picture, seen) {
      if (solved) return undefined;
      if (picture.id !== task.correctId) {
        missedIn ??= seen;
        return undefined;
      }
      solved = true;
      const answer: Answer = { way: missedIn ?? seen, letter: task.letter, isRight: missedIn === undefined, day: today() };
      ways = readyWays(learnt(ways, answer, course), course);
      return answer;
    },
    get shown() { return shown; },
    showAnother() {
      const all = picturesOf(task.letter);
      shown = all[(all.indexOf(shown) + 1) % all.length];
    },
    next,
  };
}
