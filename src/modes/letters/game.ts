import type { Letter, Picture } from '../../content';
import type { CaseMode } from '../../learning/case-mode';
import type { Day } from '../../learning/statistics';
import { buildTask } from '../../learning/task';
import type { LetterTask } from '../../learning/task';
import type { Answer, Course } from '../../learning/ways';
import type { Library } from '../../storage/library';
import { createLesson } from '../lesson';
import type { LessonSetup } from '../lesson';

export interface GameSetup extends LessonSetup {
  today(): Day;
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

export function createGame(setup: GameSetup): Game {
  const { content, today, random } = setup;
  const { course, pick, learn, picturesOf } = createLesson(setup);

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
    const choice = pick();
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
      learn(answer);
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
