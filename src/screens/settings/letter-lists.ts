import type { Letter } from '../../content';

/** `active` with `letter` switched on or off, in the order of `letters`. The last one stays on. */
export function withLetter(active: Letter[], letter: Letter, isOn: boolean, letters: Letter[]): Letter[] {
  const wanted = letters.filter((l) => (l === letter ? isOn : active.includes(l)));
  return wanted.length > 0 ? wanted : active;
}
