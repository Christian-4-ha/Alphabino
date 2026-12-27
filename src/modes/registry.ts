import type { Screen } from '../screens/frame';
import type { Profile } from '../storage/profiles';

export interface Mode {
  id: string;
  /** Shown on the tile and spoken when it is tapped. */
  name: string;
  /** Source of an SVG drawing. */
  icon: string;
  screen(profile: Profile): Screen;
}

const modes: Mode[] = [];

/** The menu shows the modes in the order they were registered. */
export function registerMode(mode: Mode): void {
  modes.push(mode);
}

export function listModes(): Mode[] {
  return [...modes];
}
