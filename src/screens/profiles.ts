import { listProfiles, saveProfile } from '../storage/profiles';
import type { Profile } from '../storage/profiles';
import { keepStorage } from '../storage/persist';
import { avatarImage } from './avatar';
import { createChildForm } from './child-form';
import { button, el } from './dom';
import type { Nav, Screen } from './frame';
import { icon, iconButton } from './icons';
import { isIosTab } from './installed';
import { menuScreen } from './menu';
import { settingsScreen } from './settings';
import { openRestore } from './settings/restore';
import { answerInTime, troubleMessage } from './trouble';

function wordmark(): HTMLElement {
  const blocks = [...'Alphabino'].map((letter) => el('span', { ariaHidden: 'true' }, letter));
  return el('h1', { className: 'wordmark', ariaLabel: 'Alphabino' }, ...blocks);
}

/** The start of the app: every child finds itself here. Without any child it goes on to the form. */
export const profilesScreen: Screen = (root, nav) => {
  const bar = el('header', { className: 'bar bar--start' }, wordmark());
  root.append(bar);
  answerInTime(listProfiles()).then(
    (profiles) => {
      if (profiles.length === 0) nav.go(firstChildScreen);
      else {
        showProfiles(root, bar, nav, profiles);
        // From the first child on there is something to lose.
        void keepStorage();
      }
    },
    () => root.replaceChildren(el('div', { className: 'stage' }, troubleMessage())),
  );
  return () => {};
};

function showProfiles(root: HTMLElement, bar: HTMLElement, nav: Nav, profiles: Profile[]): void {
  const cards = profiles.map((profile) => button(
    { className: 'child-card block', onTap: () => nav.go(menuScreen(profile)) },
    avatarImage(profile.avatar),
    el('span', { className: profile.name.length > 10 ? 'child-card__name child-card__name--long' : 'child-card__name' }, profile.name),
  ));
  bar.append(iconButton('settings', 'Einstellungen', () => nav.go(settingsScreen(profilesScreen))));
  root.append(el('div', { className: 'stage' }, el('div', { className: 'children' }, ...cards)));
}

/** In the browser, because children and photos added there do not move into the installed app. */
const installFirst = (): HTMLElement => el('p', { className: 'bar__hint' },
  'Für Eltern: Am besten zuerst installieren, mit ', el('b', { className: 'with-icon' }, icon('share'), 'Teilen'), ' und „Zum Home-Bildschirm“.');

/** First start: parents enter the first child without passing the gate of the settings. */
const firstChildScreen: Screen = (root, nav) => {
  const leaving = new AbortController();
  const form = createChildForm({
    // After a new device or a deleted icon nobody should have to make up a child first.
    instead: [button({ className: 'button restore-button', onTap: () => openRestore(root, nav, leaving.signal) }, 'Sicherung wiederherstellen')],
    onSave: async (child, photo) => {
      await answerInTime(saveProfile(child, photo));
      nav.go(profilesScreen);
    },
  });
  root.append(
    el('header', { className: 'bar' }, wordmark(), ...(isIosTab() ? [installFirst()] : [])),
    el('div', { className: 'stage' }, form.element),
  );
  return () => {
    leaving.abort();
    form.leave();
  };
};
