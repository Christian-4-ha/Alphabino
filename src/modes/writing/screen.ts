import { letterSounds } from '../../audio/letter-sounds';
import { getContent } from '../../content';
import { choiceOf, offeredBy } from '../../learning/case-mode';
import { dayOf } from '../../learning/statistics';
import type { Answer } from '../../learning/ways';
import type { WritingVariant } from '../../learning/writing-variant';
import { el } from '../../screens/dom';
import type { Nav, Screen } from '../../screens/frame';
import { iconButton } from '../../screens/icons';
import { menuScreen } from '../../screens/menu';
import { answerInTime, troubleMessage } from '../../screens/trouble';
import { loadLibrary } from '../../storage/library';
import type { Library } from '../../storage/library';
import type { Profile } from '../../storage/profiles';
import { answerSaver, loadWays } from '../../storage/progress';
import type { Exercise } from '../../storage/progress';
import { createImages, loadAhead } from '../images';
import type { Images } from '../images';
import { createBoard } from './board';
import { createWritingGame } from './game';
import type { WritingGame } from './game';
import { MODE_ID } from './id';
import { createWatch, pauseFor } from './pause';
import { takeTapsBesideHand } from './taps';

/** No taps count while the board changes, so a double tap counts once. */
const CHANGE_MS = 450;
/** So long the next task waits for its picture, which is mostly there already. */
const NEXT_LIMIT_MS = 500;

async function load(child: Profile, exercise: Exercise, variant: WritingVariant, images: Images): Promise<{ game: WritingGame; library: Library }> {
  const content = getContent('de');
  const [library, ways] = await answerInTime(Promise.all([loadLibrary(child, content), loadWays(child.id, exercise)]));
  const game = createWritingGame({
    content, library, ways, variant, active: child.active, offered: () => offeredBy(choiceOf(child)),
    today: () => dayOf(new Date()), random: Math.random, isBroken: images.isBroken,
  });
  return { game, library };
}

/** Writing letters with the finger, in the way of writing the child has chosen last. */
export const writingScreen = (child: Profile, variant: WritingVariant): Screen => (root, nav) => {
  const exercise: Exercise = { modeId: MODE_ID, variant };
  root.classList.add('letters', 'writing');
  takeTapsBesideHand(root);
  root.append(
    el('header', { className: 'bar' },
      el('h1', { className: 'visually-hidden' }, 'Buchstaben schreiben'),
      iconButton('home', 'Zum Menü', () => nav.go(menuScreen(child)))),
  );
  const images = createImages();
  let leave = () => {};
  let left = false;
  load(child, exercise, variant, images).then(
    ({ game, library }) => {
      if (left) return;
      leave = play(root, nav, game, images, answerSaver(child.id, exercise, game.course));
      letterSounds.loadAhead();
      void loadAhead(Object.values(library.standards), images, () => left);
    },
    (error: unknown) => {
      console.error('Writing not loaded', error);
      root.append(el('div', { className: 'stage' }, troubleMessage()));
    },
  );
  return () => {
    left = true;
    leave();
  };
};

/** Runs the game in `root` until the returned function is called. */
function play(root: HTMLElement, nav: Nav, game: WritingGame, images: Images, save: (answer: Answer) => Promise<void>): () => void {
  const { speaker } = nav;
  let hasLeft = false;
  let isChanging = false;
  let changeTimer: ReturnType<typeof setTimeout>;

  function change(act: () => void): void {
    beginChange();
    act();
    endChangeSoon();
  }

  function beginChange(): void {
    isChanging = true;
    clearTimeout(changeTimer);
    // For the style sheet: nothing looks pressed that does not react.
    root.dataset.changing = '';
  }

  function endChangeSoon(): void {
    changeTimer = setTimeout(() => {
      isChanging = false;
      delete root.dataset.changing;
    }, CHANGE_MS);
  }

  const onTap = (act: () => void) => (): void => { if (!isChanging) act(); };

  /** For what changes the drawing: while a finger writes, a tap below the field comes from the hand. */
  const onFieldTap = (act: () => void) => onTap(() => { if (!board.field.isWriting) act(); });

  const watch = createWatch(() => {
    const answer = game.look(board.field.strokes);
    if (answer) change(() => showSolution(answer, true));
  });

  function showSolution(answer: Answer, isCheered: boolean): void {
    watch.hold();
    // Playing on matters more than this one answer, which is tried again with the next one.
    save(answer).catch((error: unknown) => console.error('Progress not saved', error));
    board.showSolution(game.task, isCheered, game.pictures.length > 1);
    void speaker.picture(game.shown);
  }

  const board = createBoard(images, {
    onWord: onTap(() => { void speaker.picture(game.shown); }),
    onMore: onTap(() => change(() => {
      game.showAnother();
      board.showAnother(game.shown);
      void speaker.picture(game.shown);
    })),
    onErase: onFieldTap(() => board.field.erase()),
    onFinish: onFieldTap(() => change(() => {
      const { reaction, answer } = game.finish(board.field.strokes);
      if (answer) showSolution(answer, reaction === 'right');
      else if (reaction !== 'right' && reaction !== 'over') board.react(reaction);
    })),
    onLetter: onTap(() => { void speaker.letter(game.task.letter); }),
    onNext: onTap(() => {
      speaker.stop();
      game.next();
      void showTask(NEXT_LIMIT_MS);
    }),
    onInk(isDrawing) {
      if (isDrawing) watch.hold();
      else watch.rest(pauseFor(board.field.strokes, game.task.forms, game.isGuided));
    },
  });

  /** In silence: whoever wants to hear the word taps the picture. */
  async function showTask(imageLimitMs?: number): Promise<void> {
    beginChange();
    let picture;
    do {
      picture = game.shown;
      await images.ready([picture], imageLimitMs);
    } while (!hasLeft && game.shown !== picture);
    if (hasLeft) return;
    if (!board.element.isConnected) root.append(board.element);
    board.showTask(game.task, game.isGuided, picture);
    endChangeSoon();
    // Ahead of the arrow.
    void images.ready(game.pictures);
  }

  void showTask();
  return () => {
    hasLeft = true;
    clearTimeout(changeTimer);
    watch.hold();
    board.field.stop();
  };
}
