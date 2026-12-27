import { changeSettings, getSettings } from '../../storage/settings';
import type { Settings } from '../../storage/settings';
import { el } from '../dom';
import type { Screen } from '../frame';
import { icon } from '../icons';
import { answerInTime, troubleMessage } from '../trouble';
import { settingsPage } from './page';
import type { Page } from './page';
import { card, group, hint, note, textButton } from './parts';
import { keepStored } from './stored-state';

const choices: { value: Settings['letterAudio']; name: string; explanation: string }[] = [
  { value: 'sound', name: 'Laut', explanation: 'So wie der Buchstabe im Wort klingt, zum Beispiel „mmm“. Das hilft beim Lesenlernen.' },
  { value: 'name', name: 'Buchstabenname', explanation: 'So wie er im Alphabet heißt, zum Beispiel „Em“.' },
];

/** How letters are spoken, and the voice of the device. */
export const soundScreen: Screen = settingsPage('sound', (page) => {
  const { content } = page;
  content.append(el('header', { className: 'page-head' }, el('h2', {}, 'Ton')));
  answerInTime(getSettings()).then(
    (settings) => content.append(letterAudio(settings), voice(page)),
    () => content.append(troubleMessage()),
  );
});

function letterAudio(first: Settings): HTMLElement {
  const problem = note();
  const radios = choices.map(({ value, name }, i) => {
    const radio = el('input', { type: 'radio', name: 'letter-audio', value, ariaLabel: name });
    radio.setAttribute('aria-describedby', `letter-audio-${i}`);
    radio.onchange = () => void state.save(problem, () => changeSettings((newest) => ({ ...newest, letterAudio: value })));
    return radio;
  });
  const show = (settings: Settings) => { radios.forEach((radio) => { radio.checked = radio.value === settings.letterAudio; }); };
  const state = keepStored(first, getSettings, show);
  show(first);

  return card('letter-audio-title', 'So klingen die Buchstaben', [],
    group('letter-audio-title', 'sound-choices', ...choices.map(({ name, explanation }, i) => el('label', { className: 'case-mode sound-choice' },
      radios[i], el('b', {}, name), el('span', { id: `letter-audio-${i}` }, explanation), icon('check')))),
    hint('Die Laute sind schon dabei. Unter „Buchstaben“ kannst du sie anhören und selbst aufnehmen. Den Namen spricht immer die Stimme des Geräts.'),
    problem);
}

function voice({ nav, leaving }: Page): HTMLElement {
  const status = el('p', { className: 'voice-status', role: 'status' });
  const help = el('div', { className: 'voice-help' },
    el('p', {}, 'So lädst du eine auf dem iPad oder iPhone:'),
    el('ol', { className: 'steps' },
      el('li', {}, 'Öffne die App „Einstellungen“ und dort „Bedienungshilfen“.'),
      el('li', {}, 'Tippe auf „Gesprochene Inhalte“ und dann auf „Stimmen“. In manchen Versionen heißen die Punkte etwas anders.'),
      el('li', {}, 'Wähle „Deutsch“ und lade eine Stimme, zum Beispiel „Anna“.')),
    el('p', {}, 'Danach Alphabino ganz schließen und neu öffnen.'));

  function look(): void {
    const isThere = nav.speaker.hasGermanVoice();
    status.replaceChildren(icon(isThere ? 'check' : 'off'), isThere ? 'Eine deutsche Stimme ist da.' : 'Keine deutsche Stimme gefunden.');
    help.hidden = isThere;
  }
  look();
  // Older versions of Safari have no such events; coming back from the settings of the device counts as well.
  globalThis.speechSynthesis?.addEventListener?.('voiceschanged', look, { signal: leaving });
  document.addEventListener('visibilitychange', look, { signal: leaving });

  return card('voice-title', 'Stimme des Geräts', [],
    el('p', { className: 'card__hint' }, 'Sie spricht die Buchstabennamen und alle Wörter, für die es keine eigene Aufnahme gibt.'),
    status, help,
    el('div', { className: 'button-row' },
      textButton('speaker', 'Stimme ausprobieren', () => void nav.speaker.say('Hallo! Affe, Banane.'))));
}
