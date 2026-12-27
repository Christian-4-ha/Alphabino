import type { Screen } from '../frame';
import type { IconName } from '../icons';
import { aboutScreen } from './about';
import { backupScreen } from './backup';
import { childrenScreen } from './children';
import { lettersScreen } from './letters';
import { soundScreen } from './sound';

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
  { id: 'letters', name: 'Buchstaben', icon: 'text', screen: lettersScreen() },
  { id: 'sound', name: 'Ton', icon: 'speaker', screen: soundScreen },
  { id: 'backup', name: 'Sicherung', icon: 'backup', screen: backupScreen },
  { id: 'about', name: 'Über die App', icon: 'info', screen: aboutScreen },
];
