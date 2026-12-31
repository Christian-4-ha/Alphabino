import type { Letter, Picture } from '../../content';
import { formsOf } from '../../learning/case-mode';
import type { CaseMode } from '../../learning/case-mode';
import type { Day } from '../../learning/statistics';
import type { Answer, Course } from '../../learning/ways';
import type { WritingVariant } from '../../learning/writing-variant';
import { checkLetter, checkPair, checkTraced } from '../../writing/check';
import type { Strokes, Verdict } from '../../writing/check';
import { createLesson } from '../lesson';
import type { LessonSetup } from '../lesson';
import { modelOf } from './model';
import type { ModelStroke } from './model';
import { isStroke } from './pause';

export interface GameSetup extends LessonSetup {
  variant: WritingVariant;
  today(): Day;
}

export interface WritingTask {
  letter: Letter;
  way: CaseMode;
  /** What is to be written, "A" or "a" or both of them. */
  forms: string[];
  /** Where the dashes run, and the letter after the solution. */
  model: ModelStroke[];
}

/** What becomes of "Fertig". */
export type Reaction =
  /** Nothing is there yet. */
  | 'empty'
  | 'right'
  /** Something is still missing. Counts for nothing. */
  | 'unfinished'
  /** The right letter, but in the other size. Counts for nothing. */
  | 'size'
  /** Something else: from now on the dashed letter is there. */
  | 'help'
  /** Something else than the dashes. */
  | 'again'
  /** It is enough: the letter is shown, and the task ends as wrong. */
  | 'over';

export interface Outcome {
  reaction: Reaction;
  /** To be saved, once the task is solved. */
  answer?: Answer;
}

/** One child's writing tasks, one after the other. Knows the rules, but nothing of screen, sound and time. */
export interface WritingGame {
  readonly task: WritingTask;
  readonly course: Course;
  /** The dashed letter is to be seen. */
  readonly isGuided: boolean;
  readonly solved: boolean;
  /** The app looks by itself. The answer to save if the letter is there; anything else means nothing. */
  look(strokes: Strokes): Answer | undefined;
  /** The child says it is done. */
  finish(strokes: Strokes): Outcome;
  /** All pictures of the letter asked that can be shown, the standard first. */
  readonly pictures: Picture[];
  /** The one of `pictures` to be seen. */
  readonly shown: Picture;
  /** Goes on to the next of `pictures`; after the last one it starts again. */
  showAnother(): void;
  next(): void;
}

/** So often a child may say "Fertig" for something else than the dashes. Then it goes on all the same. */
const MOST_TRIES = 3;

/** Whether `strokes` are the letters asked, wherever they stand. */
function verdictOf({ letter, forms: [form, other] }: WritingTask, strokes: Strokes): Verdict {
  return other ? checkPair(strokes, letter).verdict : checkLetter(strokes, form!);
}

export function createWritingGame(setup: GameSetup): WritingGame {
  const { variant, today } = setup;
  const { course, pick, learn, picturesOf } = createLesson(setup);

  let task: WritingTask;
  let isGuided: boolean;
  let hasMissed: boolean;
  let solved: boolean;
  /** Hints that are given only once per task. */
  let hints: Set<Reaction>;
  /** How often "Fertig" was wrong along the dashes, and the last stroke at that time. */
  let tries: number;
  let triedWith: Strokes[number] | undefined;
  /** How many pictures the child has gone on. */
  let turned: number;

  function next(): void {
    const { letter, way } = pick();
    const forms = formsOf(letter, way);
    task = { letter, way, forms, model: modelOf(forms) };
    isGuided = variant === 'trace';
    [hasMissed, solved, hints, tries, triedWith, turned] = [false, false, new Set(), 0, undefined, 0];
  }
  next();

  const verdictAlongDashes = (strokes: Strokes) => checkTraced(strokes, task.model.map(({ points }) => points));

  function solve(): Answer {
    solved = true;
    const answer: Answer = { way: task.way, letter: task.letter, isRight: !hasMissed, day: today() };
    learn(answer);
    return answer;
  }

  function finishFreely(strokes: Strokes): Reaction {
    const verdict = verdictOf(task, strokes);
    if (verdict === 'fits') return 'right';
    const hint = verdict === 'unfinished' ? 'unfinished' : verdict === 'otherCase' ? 'size' : undefined;
    if (hint && !hints.has(hint)) {
      hints.add(hint);
      return hint;
    }
    hasMissed = true;
    isGuided = true;
    return 'help';
  }

  function finishAlongDashes(strokes: Strokes): Reaction {
    const verdict = verdictAlongDashes(strokes);
    // Who writes beside the dashes has written it as well.
    if (verdict === 'fits' || verdictOf(task, strokes) === 'fits') return 'right';
    if (verdict === 'no') hasMissed = true;
    if (strokes.at(-1) !== triedWith) tries++;
    triedWith = strokes.at(-1);
    if (tries >= MOST_TRIES) {
      hasMissed = true;
      return 'over';
    }
    return verdict === 'no' ? 'again' : 'unfinished';
  }

  return {
    get task() { return task; },
    course,
    get isGuided() { return isGuided; },
    get solved() { return solved; },
    look(strokes) {
      if (solved || !strokes.some(isStroke)) return undefined;
      const verdict = isGuided ? verdictAlongDashes(strokes) : verdictOf(task, strokes);
      return verdict === 'fits' ? solve() : undefined;
    },
    finish(strokes) {
      if (solved || !strokes.some(isStroke)) return { reaction: 'empty' };
      const reaction = isGuided ? finishAlongDashes(strokes) : finishFreely(strokes);
      return reaction === 'right' || reaction === 'over' ? { reaction, answer: solve() } : { reaction };
    },
    get pictures() { return picturesOf(task.letter); },
    get shown() {
      const all = picturesOf(task.letter);
      return all[turned % all.length]!;
    },
    showAnother() { turned++; },
    next,
  };
}
