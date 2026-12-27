import type { Screen } from '../frame';
import type { IconName } from '../icons';
import { childrenScreen } from './children';

export interface Section {
  id: string;
  name: string;
  icon: IconName;
  /** Built with `settingsPage`. */
  screen: Screen;
}

/** The sections of the settings in the order of the list. A function, because the screens import this list in turn. */
export const listSections = (): Section[] => [
  { id: 'children', name: 'Kinder', icon: 'child', screen: childrenScreen },
];
