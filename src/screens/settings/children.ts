import { choiceOf } from '../../learning/case-mode';
import { changeProfile, listProfiles, saveProfile } from '../../storage/profiles';
import type { Profile } from '../../storage/profiles';
import { avatarImage } from '../avatar';
import { createChildForm } from '../child-form';
import { button, el } from '../dom';
import type { Screen } from '../frame';
import { icon, iconButton } from '../icons';
import { answerInTime, troubleMessage } from '../trouble';
import { writingNames } from '../writing-names';
import { childScreen } from './child';
import { installHint } from './install-hint';
import { settingsPage } from './page';
import { entry } from './parts';

function summaryOf(child: Profile): string {
  const letters = child.active.length === 1 ? '1 Buchstabe' : `${child.active.length} Buchstaben`;
  return `${letters} · ${writingNames[choiceOf(child)]}`;
}

/** All children, and the way to a new one. */
export const childrenScreen: Screen = settingsPage('children', ({ content, nav }) => {
  answerInTime(listProfiles()).then((children) => {
    const rows = children.map((child) =>
      entry(avatarImage(child.avatar), child.name, [summaryOf(child)], () => nav.go(childScreen(child.id))));
    content.append(
      el('header', { className: 'page-head' },
        el('h2', {}, 'Kinder'),
        button({ className: 'button', onTap: () => nav.go(childFormScreen()) }, icon('plus'), 'Kind hinzufügen')),
      rows.length > 0
        ? el('ul', { className: 'entries', role: 'list' }, ...rows)
        : el('p', { className: 'card' }, 'Noch kein Kind angelegt.'),
      ...installHint(),
    );
  }, () => content.append(troubleMessage()));
});

/** Name and picture of `child`, or of a new one; uses the whole screen, because the keyboard leaves little of it. */
export const childFormScreen = (child?: Profile): Screen => (root, nav) => {
  const before = child ? childScreen(child.id) : childrenScreen;
  const form = createChildForm({
    child,
    onSave: async (saved, photo) => {
      const { name, avatar } = saved;
      await answerInTime<unknown>(child
        ? changeProfile(child.id, (newest) => ({ ...newest, name, avatar }), photo)
        : saveProfile(saved, photo));
      nav.go(before);
    },
  });
  root.append(
    el('header', { className: 'bar bar--titled' },
      iconButton('back', 'Zurück', () => nav.go(before)),
      el('h1', {}, child ? 'Name und Bild ändern' : 'Kind hinzufügen')),
    el('div', { className: 'stage' }, form.element),
  );
  return () => form.leave();
};
