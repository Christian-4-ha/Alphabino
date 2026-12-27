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
  /** The one speaker of the app. */
  speaker: Speaker;
}

/** A second tap of a double tap must not hit whatever appears in the same place. */
const TAP_PAUSE_MS = 350;

/** Shows one screen at a time in `host`, starting with `first`. */
export function startFrame(host: HTMLElement, speaker: Speaker, first: Screen): void {
  let leaveCurrent = () => {};

  function show(screen: Screen, announce?: string): void {
    leaveCurrent();
    speaker.stop();

    const root = document.createElement('div');
    root.className = 'screen';
    root.style.pointerEvents = 'none';
    setTimeout(() => { root.style.pointerEvents = ''; }, TAP_PAUSE_MS);
    host.append(root);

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
      speaker,
    });
    // It has already passed on to another screen while it was being mounted.
    if (left) cleanUp();
  }

  show(first);
}
