import { backupFileName, exportBackup, restoreBackup } from '../../storage/backup';
import { BackupError, readBackup } from '../../storage/backup-format';
import type { Backup, BackupProblem } from '../../storage/backup-format';
import { getLastBackup, setLastBackup } from '../../storage/last-backup';
import { openDialog } from '../dialog';
import { button, el } from '../dom';
import type { Screen } from '../frame';
import { icon } from '../icons';
import type { IconName } from '../icons';
import { profilesScreen } from '../profiles';
import { pauseTaps } from '../tap-pause';
import { answerInTime } from '../trouble';
import { childrenText, dayText, missingText, momentText, picturesText, recordingsText, sizeText } from './backup-texts';
import { settingsPage } from './page';
import type { Page } from './page';
import { card, hint, note, textButton } from './parts';

/** For hundreds of photos on an old iPad; if it takes longer, the storage hangs. */
const WORK_LIMIT_MS = 120_000;
/** A browser may still be reading the file after the download has begun. */
const DOWNLOAD_MS = 60_000;

const problems: Record<BackupProblem, string> = {
  foreign: 'Das ist keine Sicherung von Alphabino. Der Name der richtigen Datei beginnt mit „alphabino-sicherung“.',
  damaged: 'Diese Sicherung ist beschädigt. Nimm eine andere, wenn du noch eine hast.',
  newer: 'Diese Sicherung kommt aus einer neueren Version von Alphabino. Aktualisiere zuerst die App: '
    + 'Öffne sie mit Internetverbindung, warte eine Minute, schließe sie ganz und öffne sie neu.',
  unreadable: 'Die Datei lässt sich nicht öffnen. Liegt sie in iCloud Drive? Dann lade sie zuerst auf dieses Gerät.',
  'no-space': 'Auf diesem Gerät ist zu wenig Platz. Alles ist geblieben, wie es war. Schaffe etwas Platz und versuche es noch einmal.',
  'not-restorable': 'Die Sicherung ist nicht möglich: Etwas in den Daten ließe sich später nicht wiederherstellen, zum Beispiel ein sehr '
    + 'langer Name. Auf diesem Gerät ist noch alles da. Lösche Alphabino nicht.',
  failed: 'Das hat nicht geklappt. Alles ist geblieben, wie es war. Bitte noch einmal versuchen.',
};
/** The file itself may be fine, so parents should not throw it away. */
const CHECK_FAILED = 'Die Datei ließ sich nicht prüfen. Sie kann trotzdem in Ordnung sein. '
  + 'Schließe Alphabino ganz, öffne es neu und versuche es noch einmal.';
const problemOf = (error: unknown): string => problems[error instanceof BackupError ? error.reason : 'failed'];

/** Everything in one file, and back. */
export const backupScreen: Screen = settingsPage('backup', (page) => {
  page.content.append(
    el('header', { className: 'page-head' }, el('h2', {}, 'Sicherung')),
    saving(page),
    restoring(page));
});

function progressBar(): { element: HTMLElement; show(done: number, total: number): void } {
  const level = el('span');
  const element = el('div', { className: 'work-bar', role: 'progressbar', ariaLabel: 'Fortschritt', ariaValueMin: '0', ariaValueMax: '100' }, level);
  function show(done: number, total: number): void {
    const percent = total === 0 ? 0 : Math.round((done / total) * 100);
    level.style.width = `${percent}%`;
    element.ariaValueNow = String(percent);
  }
  show(0, 0);
  return { element, show };
}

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

function restoring(page: Page): HTMLElement {
  const problem = note();
  const text = el('span', {}, 'Datei auswählen');
  // Generous, because iOS greys out files whose type it does not recognise.
  const input = el('input', { type: 'file', accept: '.json,application/json,text/*', ariaLabel: 'Datei auswählen' });

  function setBusy(isBusy: boolean): void {
    input.disabled = isBusy;
    text.textContent = isBusy ? 'Datei wird geprüft …' : 'Datei auswählen';
  }

  async function check(file: File): Promise<void> {
    problem.textContent = '';
    setBusy(true);
    let backup: Backup | undefined;
    let message = '';
    try {
      backup = await readBackup(file);
    } catch (error) {
      message = error instanceof BackupError && error.reason === 'failed' ? CHECK_FAILED : problemOf(error);
    }
    if (page.leaving.aborted) return;
    setBusy(false);
    input.focus();
    problem.textContent = message;
    if (backup) confirmRestore(page, backup);
  }

  input.onchange = () => {
    const file = input.files?.[0];
    if (file) void check(file);
    // Choosing the same file again is a change, too.
    input.value = '';
  };

  return card('restore-title', 'Sicherung wiederherstellen', [],
    el('p', {}, 'Hole alles aus einer Datei zurück, zum Beispiel auf einem neuen Gerät. '
      + 'Du siehst zuerst, was darin ist, und entscheidest dann.'),
    el('div', { className: 'button-row' }, el('label', { className: 'button file-button' }, icon('folder'), text, input)),
    problem);
}

/** Shows what is in `backup`, and replaces everything by it if parents say so. */
function confirmRestore({ root, nav }: Page, backup: Backup): void {
  const line = (name: IconName, text: string) => el('li', {}, icon(name), el('span', {}, text));
  const content = el('ul', { className: 'backup-content', role: 'list' },
    line('calendar', `Erstellt am ${momentText(backup.createdAt)}`),
    line('child', childrenText(backup.profiles.map((p) => p.name))),
    line('camera', picturesText(backup.ownPictures.length)),
    line('microphone', recordingsText(backup.recordings.length)));
  const warning = el('p', { id: 'restore-warning' },
    el('b', {}, 'Alles, was jetzt auf diesem Gerät ist, wird ersetzt.'), ' Das lässt sich nicht rückgängig machen.');
  const state = el('p', { className: 'backup-state', role: 'status' });
  const bar = progressBar();
  const problem = el('p', { className: 'problem', role: 'alert' });
  const cancel = button({ className: 'button', onTap: () => dialog.close() }, 'Abbrechen');
  const go = button({ className: 'button button--destructive', onTap: () => void run() }, 'Alles ersetzen');
  const buttons = el('div', { className: 'dialog__buttons' }, cancel, go);

  function setBusy(isBusy: boolean): void {
    cancel.disabled = go.disabled = isBusy;
    warning.hidden = isBusy;
    state.textContent = isBusy ? 'Wird wiederhergestellt …' : '';
    bar.element.hidden = !isBusy;
  }

  async function run(): Promise<void> {
    problem.textContent = '';
    bar.show(0, 0);
    setBusy(true);
    // Also if it ends after the time limit.
    const work = restoreBackup(backup, bar.show).then(() => {
      dialog.close();
      nav.go(profilesScreen);
    });
    try {
      await answerInTime(work, WORK_LIMIT_MS);
    } catch (error) {
      if (error instanceof BackupError) {
        setBusy(false);
        // Makes room, so that the buttons stay in view on a small screen.
        content.hidden = true;
        problem.textContent = problemOf(error);
        cancel.focus();
        return;
      }
      // Nobody knows how it will end. A new start ends it one way or the other.
      state.textContent = '';
      content.hidden = bar.element.hidden = true;
      problem.textContent = 'Das Gerät antwortet nicht. Starte Alphabino neu und schau nach, welche Kinder da sind.';
      const restart = button({ className: 'button button--main', onTap: () => location.reload() }, 'Neu starten');
      buttons.replaceChildren(restart);
      restart.focus();
    }
  }

  setBusy(false);
  const dialog = openDialog(root, {
    title: 'Diese Sicherung wiederherstellen?', isAlert: true, mayCancel: () => !cancel.disabled,
  }, content, warning, state, bar.element, problem, buttons);
  dialog.setAttribute('aria-describedby', warning.id);
  cancel.focus();
}
