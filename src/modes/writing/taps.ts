/** So long after a tap was taken from its pointer the browser may still send the click for it. */
const LATE_CLICK_MS = 700;

/**
 * Lets the buttons in `root` take taps while a hand rests on the writing field.
 * Browsers send a click only for a finger that is alone on the screen.
 */
export function takeTapsBesideHand(root: HTMLElement): void {
  let taken: { button: HTMLButtonElement; time: number } | undefined;
  root.addEventListener('pointerup', (event) => {
    if (event.pointerType !== 'touch' || event.isPrimary || !(event.target instanceof Element)) return;
    const button = event.target.closest('button');
    if (!button) return;
    const { left, right, top, bottom } = button.getBoundingClientRect();
    // Whoever slides off the button has thought better of it.
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) return;
    taken = { button, time: performance.now() };
    button.click();
  });
  root.addEventListener('click', (event) => {
    if (!event.isTrusted || !taken || performance.now() - taken.time > LATE_CLICK_MS) return;
    if (!taken.button.contains(event.target as Node)) return;
    taken = undefined;
    event.stopPropagation();
  }, { capture: true });
}
