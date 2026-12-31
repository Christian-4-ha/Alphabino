import { getContent } from '../../content';
import { withChoice } from '../../learning/case-mode';
import type { Ways } from '../../learning/ways';
import { MODE_ID } from '../../modes/letters/id';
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
import { caseModes } from './case-modes';
import { childPictures } from './child-pictures';
import { childFormScreen, childrenScreen } from './children';
import { withLetter } from './letter-lists';
import { settingsPage } from './page';
import type { Page } from './page';
import { backButton, card, group, hint, note } from './parts';
import { progressOverview } from './progress-overview';
import { keepStored } from './stored-state';

/** Everything to be set for one child. */
export const childScreen = (id: string): Screen => settingsPage('children', (page) => {
  const { content, nav } = page;
  content.append(backButton('Alle Kinder', () => nav.go(childrenScreen)));
  answerInTime(Promise.all([
    listProfiles(), loadWays(id, { modeId: MODE_ID }), loadLetterSettings(getContent('de')),
  ])).then(([children, ways, letters]) => {
    const child = children.find((c) => c.id === id);
    if (child) showChild(page, child, ways, letters);
    else nav.go(childrenScreen);
  }, () => content.append(troubleMessage()));
});

function showChild(page: Page, child: Profile, ways: Ways, letters: LetterSettings[]): void {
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

  const progressPart = progressCard(root, child, ways);
  content.append(
    el('header', { className: 'page-head' },
      avatarImage(child.avatar),
      el('h2', {}, child.name),
      button({ className: 'button', onTap: () => nav.go(childFormScreen(child)) }, icon('pencil'), 'Name und Bild ändern')),
    ...letterSettings(child, progressPart.showStored),
    childPictures(page, child, letters, () => readProfile(child.id)),
    progressPart.card,
    button({ className: 'button button--danger', onTap: () => void remove() }, icon('trash'), 'Kind löschen'),
  );
}

async function readProfile(id: string): Promise<Profile> {
  const profile = (await listProfiles()).find((p) => p.id === id);
  if (!profile) throw new Error(`Unknown profile: ${id}`);
  return profile;
}

/** The way of writing and the active letters. Every change is saved at once; `onStored` hears of what is stored then. */
function letterSettings(child: Profile, onStored: (stored: Profile) => void): HTMLElement[] {
  const { letters } = getContent('de');
  const state = keepStored(child, () => readProfile(child.id), show);
  const save = (problem: HTMLElement, change: (newest: Profile) => Profile) => state.save(problem, () => changeProfile(child.id, change));

  const caseNote = note();
  const radios = caseModes.map(({ mode, name }) => el('input', {
    type: 'radio', name: 'case-mode', value: mode, ariaLabel: name,
    onchange: () => void save(caseNote, (newest) => withChoice(newest, mode)),
  }));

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
    radios.forEach((radio) => { radio.checked = radio.value === stored.caseMode; });
    boxes.forEach((box, i) => { box.checked = stored.active.includes(letters[i]); });
    count.textContent = `${stored.active.length} von ${letters.length}`;
    lastLetterNote.textContent = isRefused && stored.active.length === 1
      ? 'Mindestens ein Buchstabe bleibt aktiv, sonst gibt es nichts zu üben.' : '';
    onStored(stored);
  }

  show(child);
  return [
    card('case-title', 'Schreibweise', [],
      group('case-title', 'case-modes', ...caseModes.map(({ name, example }, i) => el('label', { className: 'case-mode' },
        radios[i], el('span', { className: 'case-mode__example', ariaHidden: 'true' }, example), el('span', {}, name), icon('check')))),
      hint('Im Spiel lässt sich das auch umschalten, mit den Knöpfen „A“ und „a“.'),
      caseNote),
    card('letters-title', 'Aktive Buchstaben', [count, all],
      group('letters-title', 'letter-toggles', ...letters.map((letter, i) => el('label', { className: 'letter-toggle' },
        boxes[i], el('span', { ariaHidden: 'true' }, letter), icon('check')))),
      lettersNote, lastLetterNote),
  ];
}

function progressCard(
  root: HTMLElement, child: Profile, ways: Ways,
): { card: HTMLElement; showStored(stored: Profile): void } {
  const { letters } = getContent('de');
  let current = ways;
  let { active, caseMode } = child;
  const body = el('div', { className: 'progress' });
  const section = card('progress-title', 'Lernstand', [], body);

  async function reset(): Promise<void> {
    const isReset = await askToConfirm(root, {
      title: `Lernstand von ${child.name} zurücksetzen?`,
      text: 'Das Lernen beginnt wieder mit den ersten Buchstaben, bei Groß, Klein und Beides. '
        + 'Auch die Statistik wird gelöscht. Das lässt sich nicht rückgängig machen.',
      confirm: 'Zurücksetzen',
      act: () => deleteProgress(child.id, MODE_ID),
    });
    if (!isReset) return;
    current = {};
    show();
    // The button that had the focus is gone.
    const heading = section.querySelector('h3')!;
    heading.tabIndex = -1;
    heading.focus();
  }

  function show(): void {
    body.replaceChildren(...progressOverview(letters, current[caseMode], active, caseMode));
    if (Object.keys(current).length > 0) body.append(button({ className: 'button button--danger', onTap: () => void reset() }, icon('reset'), 'Lernstand zurücksetzen'));
  }

  return {
    card: section,
    showStored(stored) {
      ({ active, caseMode } = stored);
      show();
    },
  };
}
