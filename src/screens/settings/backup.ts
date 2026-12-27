import { backupFileName, exportBackup } from '../../storage/backup';
import { BackupError } from '../../storage/backup-format';
import { getLastBackup, setLastBackup } from '../../storage/last-backup';
import { el } from '../dom';
import type { Screen } from '../frame';
import { icon } from '../icons';
import { pauseTaps } from '../tap-pause';
import { answerInTime } from '../trouble';
import { dayText, missingText, sizeText } from './backup-texts';
import { settingsPage } from './page';
import type { Page } from './page';
import { card, hint, note, textButton } from './parts';
import { confirmRestore, createBackupInput, problemOf, progressBar, WORK_LIMIT_MS } from './restore';

/** A browser may still be reading the file after the download has begun. */
const DOWNLOAD_MS = 60_000;

/** Everything in one file, and back. */
export const backupScreen: Screen = settingsPage('backup', (page) => {
  page.content.append(
    el('header', { className: 'page-head' }, el('h2', {}, 'Sicherung')),
    saving(page),
    restoring(page));
});

const canShare = (file: File): boolean =>
  typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

function download(file: File): void {
  const url = URL.createObjectURL(file);
  el('a', { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_MS);
}

/**
 * Makes the file first and hands it over with a second tap: the device only
 * lets a page share something right after a tap, and a large file takes longer.
 */
function saving({ leaving }: Page): HTMLElement {
  const lastTime = el('p', { className: 'backup-last' });
  const state = el('p', { className: 'backup-state', role: 'status' });
  /** Stays while the file is there, whatever happens to it. */
  const gone = el('p', { className: 'note', role: 'status' });
  const problem = note();
  const bar = progressBar();
  const start = textButton('backup', 'Sicherung erstellen', () => void create(), 'button button--main');
  const save = textButton('backup', 'Datei sichern', () => {}, 'button button--main');
  const instead = textButton('backup', 'Herunterladen', () => {});
  const buttons = el('div', { className: 'button-row' }, start, save, instead);

  function show(now: 'start' | 'working' | 'ready', text = ''): void {
    state.textContent = text;
    problem.textContent = '';
    bar.element.hidden = now !== 'working';
    buttons.hidden = now === 'working';
    start.hidden = now !== 'start';
    save.hidden = now !== 'ready';
    instead.hidden = true;
  }

  function showLastTime(): void {
    const date = getLastBackup();
    lastTime.classList.toggle('is-missing', date === null);
    lastTime.replaceChildren(icon(date ? 'check' : 'info'), el('span', {}, date
      ? `Letzte Sicherung von diesem Gerät: ${dayText(date)}`
      : 'Von diesem Gerät gibt es noch keine Sicherung.'));
  }

  async function create(): Promise<void> {
    show('working', 'Wird vorbereitet …');
    bar.show(0, 0);
    // Changes after this moment are not in it.
    const createdAt = new Date();
    try {
      const { file, missing } = await answerInTime(exportBackup({ createdAt, onProgress: bar.show, signal: leaving }), WORK_LIMIT_MS);
      offer(new File([file], backupFileName(createdAt), { type: file.type }), createdAt);
      gone.textContent = missingText(missing);
    } catch (error) {
      show('start');
      problem.textContent = error instanceof BackupError
        ? problemOf(error)
        : 'Die Sicherung ließ sich nicht erstellen. Bitte noch einmal versuchen.';
      start.focus();
    }
  }

  function offer(file: File, createdAt: Date): void {
    const ready = `Die Datei ist fertig (${sizeText(file.size)}). Jetzt musst du sie nur noch sichern.`;
    function done(text: string): void {
      setLastBackup(createdAt);
      showLastTime();
      show('ready', text);
      // Still there for a second place, but nothing that has to be done.
      save.replaceChildren(icon('backup'), 'Noch einmal sichern');
      save.classList.remove('button--main');
    }
    function load(): void {
      download(file);
      done('Die Datei wird heruntergeladen.');
      save.focus();
    }
    async function share(): Promise<void> {
      problem.textContent = '';
      try {
        // Only the file: iOS would make a second one of a title or text.
        await navigator.share({ files: [file] });
        done('Die Datei ist gesichert.');
      } catch (error) {
        // Cancelled, or tapped twice and already open.
        if (['AbortError', 'InvalidStateError'].includes((error as DOMException).name)) return;
        show('ready', ready);
        problem.textContent = 'Das Sichern hat nicht geklappt. Versuche es noch einmal oder lade die Datei herunter.';
        instead.hidden = false;
      }
    }
    save.onclick = canShare(file) ? () => void share() : load;
    instead.onclick = load;
    show('ready', ready);
    // It appears almost where the first button was.
    pauseTaps(save);
    save.focus();
  }

  show('start');
  showLastTime();
  return card('save-title', 'Sicherung speichern', [],
    el('p', {}, 'Wenn du Alphabino vom Gerät löschst, ist alles weg: Kinder, Lernstände, Fotos und Aufnahmen. '
      + 'Eine Sicherung bewahrt alles in einer Datei auf.'),
    lastTime,
    state, bar.element, gone,
    buttons,
    problem,
    hint('Lege die Datei in „Dateien“ oder iCloud Drive ab. Zum Umziehen schickst du sie per AirDrop an das andere iPad oder iPhone.'),
    hint('Die Datei enthält Fotos und Stimmen. Bewahre sie privat auf.'));
}

function restoring({ root, nav, leaving }: Page): HTMLElement {
  const input = createBackupInput(leaving, (backup) => void confirmRestore(root, nav, backup));
  return card('restore-title', 'Sicherung wiederherstellen', [],
    el('p', {}, 'Hole alles aus einer Datei zurück, zum Beispiel auf einem neuen Gerät. '
      + 'Du siehst zuerst, was darin ist, und entscheidest dann.'),
    el('div', { className: 'button-row' }, input.element),
    input.problem);
}
