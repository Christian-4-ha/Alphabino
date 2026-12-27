import { button, el } from './dom';

/** Now and then Safari's database gives no answer at all. */
const ANSWER_LIMIT_MS = 5_000;

export const SAVE_PROBLEM = 'Das Speichern hat nicht geklappt. Bitte noch einmal versuchen.';

/** `answer` of the storage, but rejects if it takes too long. */
export function answerInTime<T>(answer: Promise<T>, limitMs = ANSWER_LIMIT_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The storage does not answer')), limitMs);
    answer.finally(() => clearTimeout(timer)).then(resolve, reject);
  });
}

/** Tells parents that the stored data cannot be read. */
export function troubleMessage(): HTMLElement {
  return el('section', { className: 'message block', role: 'alert' },
    el('h1', {}, 'Hinweis für Eltern'),
    el('p', {}, 'Alphabino kommt gerade nicht an die gespeicherten Daten auf diesem Gerät.'),
    el('p', {}, 'Wenn es auch beim nächsten Versuch nicht klappt: die App ganz schließen und neu öffnen.'),
    // Reloading also clears a connection that hangs.
    button({ className: 'action', onTap: () => location.reload() }, 'Noch einmal versuchen'));
}
