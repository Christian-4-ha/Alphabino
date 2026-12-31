import { button, el } from '../dom';
import type { Screen } from '../frame';
import { settingsPage } from './page';
import { backButton, card, textButton } from './parts';

/** From package.json, put in by vite.config.ts. */
declare const __APP_VERSION__: string;

const licences = [
  { title: 'Lizenz der Bilder', file: 'noto-emoji.txt' },
  { title: 'Lizenz der Schrift', file: 'andika.txt' },
  { title: 'Herkunft der Laute', file: 'letter-sounds.txt' },
];

export const aboutScreen: Screen = settingsPage('about', ({ content, nav }) => {
  content.append(
    el('header', { className: 'page-head' }, el('h2', {}, 'Über die App')),
    card('what-title', 'Alphabino', [],
      el('p', {}, 'Mit Alphabino lernen Kinder Buchstaben, bevor sie lesen können: Sie sehen einen Buchstaben, hören auf Wunsch '
        + 'seinen Laut und suchen das Bild, das damit anfängt. Oder sie sehen ein Bild und schreiben den Buchstaben mit dem Finger. '
        + 'Was noch schwerfällt, kommt öfter dran.'),
      // "2.0" like people call it, "2.0.1" after a repair.
      el('p', { className: 'card__hint' }, `Version ${__APP_VERSION__.replace(/\.0$/, '')}`)),
    card('privacy-title', 'Deine Daten', [],
      el('p', {}, 'Fotos, Aufnahmen, Namen und Lernstände bleiben auf diesem Gerät. Alphabino schickt nichts davon ins Internet.')),
    card('licences-title', 'Bilder, Schrift und Laute', [],
      el('p', {}, 'Die meisten Bilder sind Noto Emoji von Google (Apache License 2.0). Die Schrift heißt Andika, ist von SIL '
        + 'International und für Leseanfänger gemacht (SIL Open Font License).'),
      el('p', {}, 'Die mitgelieferten Laute sind künstlich erzeugt: mit der freien Stimme „Thorsten“ von Thorsten Müller (CC0) und '
        + 'der Sprachsynthese Piper.'),
      el('div', { className: 'button-row' },
        ...licences.map(({ title, file }) => textButton('info', title, () => nav.go(licenceScreen(title, file)))))),
  );
});

/** The original text of a licence, which comes with the app. */
const licenceScreen = (title: string, file: string): Screen => settingsPage('about', ({ content, nav, leaving }) => {
  const body = el('div', { className: 'card' });
  content.append(
    backButton('Über die App', () => nav.go(aboutScreen)),
    el('header', { className: 'page-head' }, el('h2', {}, title)),
    body,
  );

  async function load(): Promise<void> {
    body.replaceChildren(el('p', { role: 'status' }, 'Wird geladen …'));
    try {
      const response = await fetch(`licenses/${file}`, { signal: leaving });
      if (!response.ok) throw new Error(String(response.status));
      body.replaceChildren(el('pre', { className: 'licence', lang: 'en' }, await response.text()));
    } catch {
      body.replaceChildren(
        el('p', { className: 'note', role: 'alert' }, 'Der Text lässt sich gerade nicht laden.'),
        el('div', { className: 'button-row' }, button({ className: 'button', onTap: () => void load() }, 'Noch einmal versuchen')));
    }
  }
  void load();
});
