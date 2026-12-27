import type { Screen } from '../frame';
import { gateScreen } from './gate';
import { listSections } from './sections';

/** The way into the settings from the children's area; `from` is where the way back leads. */
export const settingsScreen = (from: Screen): Screen =>
  gateScreen(from, (root, nav) => listSections()[0].screen(root, nav));
