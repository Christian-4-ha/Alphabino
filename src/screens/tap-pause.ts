const TAP_PAUSE_MS = 350;

/** `node` takes no taps for a moment: the second tap of a double tap must not hit whatever appears in the same place. */
export function pauseTaps(node: HTMLElement): void {
  node.style.pointerEvents = 'none';
  setTimeout(() => { node.style.pointerEvents = ''; }, TAP_PAUSE_MS);
}
