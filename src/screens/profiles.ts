import { listProfiles, saveProfile } from '../storage/profiles';
import type { Profile } from '../storage/profiles';
import { avatarImage } from './avatar';
import { createChildForm } from './child-form';
import { button, el } from './dom';
import type { Nav, Screen } from './frame';
import { iconButton } from './icons';
import { menuScreen } from './menu';
import { settingsScreen } from './settings';

/** Now and then Safari's database gives no answer at all. */
const LOAD_LIMIT_MS = 5_000;

function wordmark(): HTMLElement {
  const blocks = [...'Alphabino'].map((letter) => el('span', { ariaHidden: 'true' }, letter));
  return el('h1', { className: 'wordmark', ariaLabel: 'Alphabino' }, ...blocks);
}

function load(): Promise<Profile[]> {
  return new Promise((resolve, reject) => {
    setTimeout(() => reject(new Error('The storage does not answer')), LOAD_LIMIT_MS);
    listProfiles().then(resolve, reject);
  });
}

/** The start of the app: every child finds itself here. Without any child it goes on to the form. */
export const profilesScreen: Screen = (root, nav) => {
  load().then(
    (profiles) => {
      if (profiles.length === 0) nav.go(firstChildScreen);
      else showProfiles(root, nav, profiles);
    },
    () => showTrouble(root),
  );
  return () => {};
};

function showProfiles(root: HTMLElement, nav: Nav, profiles: Profile[]): void {
  const cards = profiles.map((profile) => button(
    { className: 'child-card block', onTap: () => nav.go(menuScreen(profile)) },
    avatarImage(profile.avatar),
    el('span', { className: profile.name.length > 10 ? 'child-card__name child-card__name--long' : 'child-card__name' }, profile.name),
  ));
  root.append(
    el('header', { className: 'bar' },
      wordmark(), iconButton('settings', 'Einstellungen', () => nav.go(settingsScreen))),
    el('div', { className: 'stage' }, el('div', { className: 'children' }, ...cards)),
  );
}

function showTrouble(root: HTMLElement): void {
  root.append(el('div', { className: 'stage' },
    el('section', { className: 'message block', role: 'alert' },
      el('h1', {}, 'Hinweis für Eltern'),
      el('p', {}, 'Alphabino kommt gerade nicht an die gespeicherten Daten auf diesem Gerät.'),
      el('p', {}, 'Wenn es auch beim nächsten Versuch nicht klappt: die App ganz schließen und neu öffnen.'),
      // Reloading also clears a connection that hangs.
      button({ className: 'action', onTap: () => location.reload() }, 'Noch einmal versuchen'))));
}

/** First start: parents enter the first child without passing the gate of the settings. */
const firstChildScreen: Screen = (root, nav) => {
  root.append(
    el('header', { className: 'bar' }, wordmark()),
    el('div', { className: 'stage' }, createChildForm({
      onSave: async (child) => {
        await saveProfile(child);
        nav.go(profilesScreen);
      },
    })),
  );
  return () => {};
};
