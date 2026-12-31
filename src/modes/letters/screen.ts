import { letterSounds } from '../../audio/letter-sounds';
import { getContent } from '../../content';
import { choiceOf, offeredBy, toggled, withChoice } from '../../learning/case-mode';
import type { CaseMode, LetterForm } from '../../learning/case-mode';
import { dayOf } from '../../learning/statistics';
import { el } from '../../screens/dom';
import type { Nav, Screen } from '../../screens/frame';
import { iconButton } from '../../screens/icons';
import { menuScreen } from '../../screens/menu';
import { answerInTime, troubleMessage } from '../../screens/trouble';
import { loadLibrary } from '../../storage/library';
import type { Library } from '../../storage/library';
import { changeProfile } from '../../storage/profiles';
import type { Profile } from '../../storage/profiles';
import { answerSaver, loadWays } from '../../storage/progress';
import { createBoard } from './board';
import { createGame } from './game';
import type { Game } from './game';
import { MODE_ID } from './id';
import { createImages, loadAhead } from '../images';
import type { Images } from '../images';
import { letterFontReady } from './letter-card';

/** No taps count while the board changes, so a double tap counts once. Matches the animations in the style sheet. */
const CHANGE_MS = 450;
/** Without a voice the pictures would only flash up. */
const NAMING_MS = 700;
/** No taps count while the next task waits for its images, which are mostly there already. */
const NEXT_LIMIT_MS = 500;

const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

/** The way of writing of `child` may change while it plays. */
async function load(child: Profile, images: Images): Promise<{ game: Game; library: Library }> {
  const content = getContent('de');
  const [library, ways] = await answerInTime(Promise.all([loadLibrary(child, content), loadWays(child.id, { modeId: MODE_ID })]));
  await letterFontReady();
  const game = createGame({
    content, library, ways, active: child.active, offered: () => offeredBy(choiceOf(child)),
    today: () => dayOf(new Date()), random: Math.random, isBroken: images.isBroken,
  });
  return { game, library };
}

export const lettersScreen = (profile: Profile): Screen => (root, nav) => {
  /** Changes with the switches on the board, so that the way back and in again leads to the same forms. */
  const child = { ...profile };
  root.classList.add('letters');
  root.append(
    el('header', { className: 'bar' },
      el('h1', { className: 'visually-hidden' }, 'Buchstaben lernen'),
      iconButton('home', 'Zum Menü', () => nav.go(menuScreen({ ...child })))),
  );
  const images = createImages();
  let leave = () => {};
  let left = false;
  load(child, images).then(
    ({ game, library }) => {
      if (left) return;
      leave = play(root, nav, game, images, child);
      // After the images of the first task, which come first that way.
      letterSounds.loadAhead();
      void loadAhead(Object.values(library.standards), images, () => left);
    },
    (error: unknown) => {
      console.error('Letters not loaded', error);
      root.append(el('div', { className: 'stage' }, troubleMessage()));
    },
  );
  return () => {
    left = true;
    leave();
  };
};

/** Runs the game in `root` until the returned function is called. Keeps the way of writing in `child` up to date. */
function play(root: HTMLElement, nav: Nav, game: Game, images: Images, child: Profile): () => void {
  const { speaker } = nav;
  const save = answerSaver(child.id, { modeId: MODE_ID }, game.course);
  /** Changes with every tap that counts; whatever goes on by itself stops when it has changed. */
  let turn = 0;
  let isChanging = false;
  let changeTimer: ReturnType<typeof setTimeout>;
  /** The switch tapped last takes no second tap for a moment, everything else does. */
  let resting: LetterForm | null = null;
  let restTimer: ReturnType<typeof setTimeout>;

  /** How the letter is to be seen. "Mixed" stays for the whole game, because it has no switches. */
  const seen = (): CaseMode => (child.isMixed ? game.way : child.caseMode);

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

  function rest(form: LetterForm | null): void {
    clearTimeout(restTimer);
    resting = form;
    board.showResting(form);
    if (form) restTimer = setTimeout(() => rest(null), CHANGE_MS);
  }

  /** Ends the naming of the pictures. */
  function interrupt(): void {
    board.highlight(null);
    turn++;
  }

  const onTap = <A extends unknown[]>(act: (...args: A) => void) => (...args: A): void => {
    if (isChanging) return;
    interrupt();
    act(...args);
  };

  const board = createBoard(images, {
    onLetter: onTap(() => { void speaker.letter(game.task.letter); }),
    // No tap like the others: whatever is being said or named goes on.
    onForm: (form) => {
      if (isChanging || form === resting) return;
      const caseMode = toggled(child.caseMode, form);
      if (!caseMode) return board.refuseForm(form);
      rest(form);
      child.caseMode = caseMode;
      board.showLetter(game.task.letter, caseMode);
      // Goes on when the child leaves. Playing on matters more than this setting.
      changeProfile(child.id, (newest) => withChoice(newest, caseMode)).catch((error: unknown) => console.error('Forms not saved', error));
    },
    onPick: onTap((picture) => {
      beginChange();
      const answer = game.choose(picture, seen());
      if (answer) {
        // Playing on matters more than this one answer, which is tried again with the next one.
        save(answer).catch((error: unknown) => console.error('Progress not saved', error));
        board.showSolution(picture, game.pictures.length > 1);
      } else {
        board.wiggle(picture);
      }
      void speaker.picture(picture);
      endChangeSoon();
    }),
    onFound: onTap(() => { void speaker.picture(game.shown); }),
    onListen: onTap(() => {
      if (game.solved) void speaker.picture(game.shown);
      else void nameOptions();
    }),
    onMore: onTap(() => {
      beginChange();
      game.showAnother();
      board.showAnother(game.shown);
      void speaker.picture(game.shown);
      endChangeSoon();
    }),
    onNext: onTap(() => {
      speaker.stop();
      game.next();
      void showTask(NEXT_LIMIT_MS);
    }),
  }, !child.isMixed);

  async function nameOptions(): Promise<void> {
    const mine = turn;
    for (const picture of game.task.options) {
      board.highlight(picture);
      await Promise.all([speaker.picture(picture), wait(NAMING_MS)]);
      if (turn !== mine) return;
    }
    board.highlight(null);
  }

  /** In silence: hearing the letter would give the answer away. */
  async function showTask(imageLimitMs?: number): Promise<void> {
    const mine = turn;
    beginChange();
    await images.ready(game.task.options, imageLimitMs);
    while (turn === mine && game.task.options.some(images.isBroken)) {
      game.replaceBroken();
      await images.ready(game.task.options, imageLimitMs);
    }
    if (turn !== mine) return;
    board.showTask(game.task, seen());
    if (!board.element.isConnected) root.append(board.element);
    endChangeSoon();
    // Ahead of the arrow.
    void images.ready(game.pictures);
  }

  void showTask();
  return () => {
    interrupt();
    clearTimeout(changeTimer);
    clearTimeout(restTimer);
  };
}
