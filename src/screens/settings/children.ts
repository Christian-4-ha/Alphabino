import { changeProfile, listProfiles, saveProfile } from '../../storage/profiles';
import type { Profile } from '../../storage/profiles';
import { avatarImage } from '../avatar';
import { createChildForm } from '../child-form';
import { button, el } from '../dom';
import type { Screen } from '../frame';
import { icon, iconButton } from '../icons';
import { answerInTime, troubleMessage } from '../trouble';
import { caseModes } from './case-modes';
import { childScreen } from './child';
import { settingsPage } from './page';

function summaryOf({ active, caseMode }: Profile): string {
  const letters = active.length === 1 ? '1 Buchstabe' : `${active.length} Buchstaben`;
  return `${letters} · ${caseModes.find(({ mode }) => mode === caseMode)!.name}`;
}

/** All children, and the way to a new one. */
export const childrenScreen: Screen = settingsPage('children', ({ content, nav }) => {
  answerInTime(listProfiles()).then((children) => {
    const rows = children.map((child) => el('li', {}, button(
      { className: 'child-row', onTap: () => nav.go(childScreen(child.id)) },
      avatarImage(child.avatar),
      el('span', { className: 'child-row__text' },
        el('span', { className: 'child-row__name' }, child.name),
        el('span', { className: 'child-row__summary' }, summaryOf(child))),
      icon('forward'),
    )));
    content.append(
      el('header', { className: 'page-head' },
        el('h2', {}, 'Kinder'),
        button({ className: 'button', onTap: () => nav.go(childFormScreen()) }, icon('plus'), 'Kind hinzufügen')),
      rows.length > 0
        ? el('ul', { className: 'child-rows', role: 'list' }, ...rows)
        : el('p', { className: 'card' }, 'Noch kein Kind angelegt.'),
    );
  }, () => content.append(troubleMessage()));
});

/** Name and picture of `child`, or of a new one; uses the whole screen, because the keyboard leaves little of it. */
export const childFormScreen = (child?: Profile): Screen => (root, nav) => {
  const before = child ? childScreen(child.id) : childrenScreen;
  root.append(
    el('header', { className: 'bar bar--titled' },
      iconButton('back', 'Zurück', () => nav.go(before)),
      el('h1', {}, child ? 'Name und Bild ändern' : 'Kind hinzufügen')),
    el('div', { className: 'stage' }, createChildForm({
      child,
      onSave: async (saved) => {
        const { name, avatar } = saved;
        await answerInTime<unknown>(child
          ? changeProfile(child.id, (newest) => ({ ...newest, name, avatar }))
          : saveProfile(saved));
        nav.go(before);
      },
    })),
  );
  return () => {};
};
