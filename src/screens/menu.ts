import { listModes } from '../modes/registry';
import type { Profile } from '../storage/profiles';
import { avatarImage } from './avatar';
import { button, drawing, el } from './dom';
import type { Screen } from './frame';
import { icon, iconButton } from './icons';
import { profilesScreen } from './profiles';
import { settingsScreen } from './settings';

/** Everything `profile` can do in the app. */
export const menuScreen = (profile: Profile): Screen => (root, nav) => {
  const tiles = listModes().map((mode) => button(
    { className: 'mode-tile block', onTap: () => nav.go(mode.screen(profile), mode.name) },
    drawing(mode.icon),
    el('span', { className: 'mode-tile__name' }, mode.name),
  ));
  root.append(
    el('h1', { className: 'visually-hidden' }, 'Menü'),
    el('header', { className: 'bar' },
      button(
        { className: 'who', label: `${profile.name}: Kind wechseln`, onTap: () => nav.go(profilesScreen) },
        avatarImage(profile.avatar), el('span', { className: 'who__name' }, profile.name), icon('swap'),
      ),
      iconButton('settings', 'Einstellungen', () => nav.go(settingsScreen(menuScreen(profile))))),
    el('div', { className: 'stage' }, el('div', { className: 'mode-tiles' }, ...tiles)),
  );
  return () => {};
};
