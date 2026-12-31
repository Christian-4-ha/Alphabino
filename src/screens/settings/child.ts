import { getContent } from '../../content';
import { choiceOf } from '../../learning/case-mode';
import type { Ways } from '../../learning/ways';
import { loadLetterSettings } from '../../storage/pictures';
import type { LetterSettings } from '../../storage/pictures';
import { changeProfile, deleteProfile, listProfiles } from '../../storage/profiles';
import type { Profile } from '../../storage/profiles';
import { deleteProgress, loadWays } from '../../storage/progress';
import { avatarImage } from '../avatar';
import { askToConfirm } from '../dialog';
import { button, el } from '../dom';
import type { Screen } from '../frame';
import { icon } from '../icons';
import { answerInTime, troubleMessage } from '../trouble';
import { childPictures } from './child-pictures';
import { childFormScreen, childrenScreen } from './children';
import { countedExercises } from './exercises';
import { withLetter } from './letter-lists';
import { letterStatistics } from './letter-statistics';
import { settingsPage } from './page';
import type { Page } from './page';
import { backButton, card, group, note } from './parts';
import { keepStored } from './stored-state';

/** Everything to be set for one child. */
export const childScreen = (id: string): Screen => settingsPage('children', (page) => {
  const { content, nav } = page;
  content.append(backButton('Alle Kinder', () => nav.go(childrenScreen)));
  answerInTime(Promise.all([
    listProfiles(), Promise.all(countedExercises.map(({ exercise }) => loadWays(id, exercise))), loadLetterSettings(getContent('de')),
  ])).then(([children, progress, letters]) => {
    const child = children.find((c) => c.id === id);
    if (child) showChild(page, child, progress, letters);
    else nav.go(childrenScreen);
  }, () => content.append(troubleMessage()));
});

function showChild(page: Page, child: Profile, progress: Ways[], letters: LetterSettings[]): void {
  const { content, root, nav } = page;
  async function remove(): Promise<void> {
    const hasPictures = letters.some(({ pictures }) => pictures.some((p) => p.audience !== 'all' && p.audience.includes(child.id)));
    const kept = hasPictures ? ` Die eigenen Bilder für ${child.name} bleiben unter „Buchstaben“ erhalten.` : '';
    const isDeleted = await askToConfirm(root, {
      title: `${child.name} löschen?`,
      text: `Auch Lernstand und Statistik von ${child.name} gehen verloren. Das lässt sich nicht rückgängig machen.${kept}`,
      confirm: 'Löschen',
      act: () => deleteProfile(child.id),
    });
    if (isDeleted) nav.go(childrenScreen);
  }

  const statistics = statisticsCard(root, child, progress);
  content.append(
    el('header', { className: 'page-head' },
      avatarImage(child.avatar),
      el('h2', {}, child.name),
      button({ className: 'button', onTap: () => nav.go(childFormScreen(child)) }, icon('pencil'), 'Name und Bild ändern')),
    statistics.card,
    activeLetters(child, statistics.showStored),
    childPictures(page, child, letters, () => readProfile(child.id)),
    button({ className: 'button button--danger', onTap: () => void remove() }, icon('trash'), 'Kind löschen'),
  );
}

async function readProfile(id: string): Promise<Profile> {
  const profile = (await listProfiles()).find((p) => p.id === id);
  if (!profile) throw new Error(`Unknown profile: ${id}`);
  return profile;
}

/** The letters to be learnt. Every change is saved at once; `onStored` hears of what is stored then. */
function activeLetters(child: Profile, onStored: (stored: Profile) => void): HTMLElement {
  const { letters } = getContent('de');
  const state = keepStored(child, () => readProfile(child.id), show);
  const save = (problem: HTMLElement, change: (newest: Profile) => Profile) => state.save(problem, () => changeProfile(child.id, change));

  const lettersNote = note();
  const lastLetterNote = note();
  /** The latest change of the letters tried to switch off the last one. */
  let isRefused = false;
  const boxes = letters.map((letter) => {
    const box = el('input', { type: 'checkbox', value: letter, ariaLabel: letter });
    box.onchange = () => {
      const isOn = box.checked;
      lastLetterNote.textContent = '';
      void save(lettersNote, (newest) => {
        const active = withLetter(newest.active, letter, isOn, letters);
        isRefused = !isOn && active.includes(letter);
        return { ...newest, active };
      });
    };
    return box;
  });
  const count = el('span', { className: 'card__count' });
  const all = button(
    { className: 'button', onTap: () => void save(lettersNote, (newest) => ({ ...newest, active: [...letters] })) }, 'Alle',
  );

  /** The controls show what is stored. */
  function show(stored: Profile): void {
    boxes.forEach((box, i) => { box.checked = stored.active.includes(letters[i]); });
    count.textContent = `${stored.active.length} von ${letters.length}`;
    lastLetterNote.textContent = isRefused && stored.active.length === 1
      ? 'Mindestens ein Buchstabe bleibt aktiv, sonst gibt es nichts zu üben.' : '';
    onStored(stored);
  }

  show(child);
  return card('letters-title', 'Aktive Buchstaben', [count, all],
    group('letters-title', 'letter-toggles', ...letters.map((letter, i) => el('label', { className: 'letter-toggle' },
      boxes[i], el('span', { ariaHidden: 'true' }, letter), icon('check')))),
    lettersNote, lastLetterNote);
}

/** What the child has answered in all exercises. The one place where parents see where it stands. */
function statisticsCard(
  root: HTMLElement, child: Profile, progress: Ways[],
): { card: HTMLElement; showStored(stored: Profile): void } {
  let current = progress;
  let { active } = child;
  const statistics = letterStatistics(child.name, getContent('de').letters, countedExercises, { progress, active, choice: choiceOf(child) });
  const resetButton = button({ className: 'button button--danger', onTap: () => void reset() }, icon('reset'), 'Lernstand zurücksetzen');
  resetButton.hidden = progress.every((ways) => Object.keys(ways).length === 0);
  const section = card('statistics-title', 'Statistik', [], statistics.element, resetButton);

  async function reset(): Promise<void> {
    const isReset = await askToConfirm(root, {
      title: `Ganzen Lernstand von ${child.name} zurücksetzen?`,
      text: 'Buchstaben lernen, frei schreiben und nachfahren: Alles beginnt wieder von vorn, bei Groß, Klein und Beides. '
        + 'Auch die ganze Statistik wird gelöscht. Das lässt sich nicht rückgängig machen. Bilder und Aufnahmen bleiben.',
      confirm: 'Alles zurücksetzen',
      act: () => deleteProgress(child.id),
    });
    if (!isReset) return;
    current = current.map(() => ({}));
    statistics.show(current, active);
    // The button that had the focus is gone.
    resetButton.hidden = true;
    const heading = section.querySelector('h3')!;
    heading.tabIndex = -1;
    heading.focus();
  }

  return {
    card: section,
    showStored(stored) {
      ({ active } = stored);
      statistics.show(current, active);
    },
  };
}
