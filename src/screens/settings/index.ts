import { el } from '../dom';
import type { Screen } from '../frame';
import { iconButton } from '../icons';
import { profilesScreen } from '../profiles';

/** Placeholder until the settings are built. Leads back to the start, because children may have changed. */
export const settingsScreen: Screen = (root, nav) => {
  root.append(
    el('header', { className: 'bar' }, iconButton('back', 'Zurück', () => nav.go(profilesScreen))),
    el('div', { className: 'stage' },
      el('section', { className: 'message block' },
        el('h1', {}, 'Einstellungen'), el('p', {}, 'Hier entstehen die Einstellungen für Eltern.'))),
  );
  return () => {};
};
