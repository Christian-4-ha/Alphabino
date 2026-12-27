import type { Speaker } from '../audio/speaker';

/** Draws itself into `root`, an empty element of its own, and returns its clean-up. */
export type Screen = (root: HTMLElement, nav: Nav) => () => void;

/** What a screen gets to work with. Every mounted screen has its own. */
export interface Nav {
  /**
   * Leaves this screen for the next one, which silences the speaker. `announce`
   * is then spoken while the next screen appears. Once this screen has been
   * left, calls do nothing, so data that arrives late cannot pull anybody back.
   */
  go(screen: Screen, announce?: string): void;
  /**
   * Resolves when the announcement on the way here is over or was cut off; at
   * once without one. Never rejects. A screen that starts to speak by itself
   * waits for it, because a new sound would cut the announcement off.
   */
  announced: Promise<void>;
  /** Falls silent for good once this screen has been left, so it cannot disturb the next one. */
  speaker: Speaker;
}

/** A second tap of a double tap must not hit whatever appears in the same place. */
const TAP_PAUSE_MS = 350;

/** `speaker` for one screen: without effect from the moment `hasLeft` says so. */
function guarded(speaker: Speaker, hasLeft: () => boolean): Speaker {
  const unlessLeft = <A extends unknown[]>(speak: (...args: A) => Promise<void>) =>
    async (...args: A) => { if (!hasLeft()) await speak(...args); };
  return {
    letter: unlessLeft((letter) => speaker.letter(letter)),
    picture: unlessLeft((picture) => speaker.picture(picture)),
    say: unlessLeft((text) => speaker.say(text)),
    stop: () => { if (!hasLeft()) speaker.stop(); },
    hasGermanVoice: () => speaker.hasGermanVoice(),
    unlock: () => speaker.unlock(),
  };
}

/** Shows one screen at a time in `host`, starting with `first`. */
export function startFrame(host: HTMLElement, speaker: Speaker, first: Screen): void {
  let leaveCurrent: (() => void) | undefined;

  function show(screen: Screen, announce?: string): void {
    const isChange = leaveCurrent !== undefined;
    leaveCurrent?.();
    speaker.stop();

    const root = document.createElement('div');
    root.className = 'screen';
    root.style.pointerEvents = 'none';
    setTimeout(() => { root.style.pointerEvents = ''; }, TAP_PAUSE_MS);
    root.tabIndex = -1;
    host.append(root);
    // Screen readers and keyboards start anew here. Before the screen draws, so that it can choose another place.
    if (isChange) root.focus({ preventScroll: true });

    let left = false;
    let cleanUp: (() => void) | undefined;
    leaveCurrent = () => {
      left = true;
      root.remove();
      cleanUp?.();
    };

    cleanUp = screen(root, {
      go: (next, text) => { if (!left) show(next, text); },
      announced: announce === undefined ? Promise.resolve() : speaker.say(announce),
      speaker: guarded(speaker, () => left),
    });
    // It has already passed on to another screen while it was being mounted.
    if (left) cleanUp();
  }

  show(first);
}
