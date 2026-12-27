import { countStored, restoreBackup } from '../../storage/backup';
import { BackupError, readBackup } from '../../storage/backup-format';
import type { Backup, BackupProblem } from '../../storage/backup-format';
import { openDialog } from '../dialog';
import { button, el } from '../dom';
import type { Nav } from '../frame';
import { icon } from '../icons';
import type { IconName } from '../icons';
import { profilesScreen } from '../profiles';
import { answerInTime } from '../trouble';
import { childrenText, leftoversText, momentText, picturesText, recordingsText } from './backup-texts';
import { note } from './parts';

/** For hundreds of photos on an old iPad; if it takes longer, the storage hangs. */
export const WORK_LIMIT_MS = 120_000;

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
export const problemOf = (error: unknown): string => problems[error instanceof BackupError ? error.reason : 'failed'];

export function progressBar(): { element: HTMLElement; show(done: number, total: number): void } {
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

/** The button that takes a file and checks it. `onBackup` gets what is in a good one, unless `leaving` was aborted before. */
export function createBackupInput(leaving: AbortSignal, onBackup: (backup: Backup) => void): { element: HTMLElement; problem: HTMLElement } {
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
    if (leaving.aborted) return;
    setBusy(false);
    input.focus();
    problem.textContent = message;
    if (backup) onBackup(backup);
  }

  input.onchange = () => {
    const file = input.files?.[0];
    if (file) void check(file);
    // Choosing the same file again is a change, too.
    input.value = '';
  };

  return { element: el('label', { className: 'button file-button' }, icon('folder'), text, input), problem };
}

/** Restoring for a device without children, whose parents have no way into the settings yet. Aborting `leaving` ends it. */
export function openRestore(root: HTMLElement, nav: Nav, leaving: AbortSignal): void {
  const closed = new AbortController();
  leaving.addEventListener('abort', () => closed.abort(), { signal: closed.signal });
  const input = createBackupInput(closed.signal, (backup) => {
    dialog.close();
    void confirmRestore(root, nav, backup);
  });
  input.element.classList.add('button--main');
  const dialog = openDialog(root, { title: 'Sicherung wiederherstellen', onClose: () => closed.abort() },
    el('p', {}, 'Wähle die Datei aus. Ihr Name beginnt mit „alphabino-sicherung“. Du siehst zuerst, was darin ist.'),
    input.problem,
    el('div', { className: 'dialog__buttons' },
      button({ className: 'button', onTap: () => dialog.close() }, 'Abbrechen'), input.element));
}

/**
 * Shows in a dialog inside of `root` what is in `backup`, and replaces
 * everything by it if parents say so. Warns only if there is something to lose.
 */
export async function confirmRestore(root: HTMLElement, nav: Nav, backup: Backup): Promise<void> {
  const stored = await answerInTime(countStored()).catch(() => undefined);
  if (!root.isConnected) return;
  const isEmpty = stored !== undefined && Object.values(stored).every((count) => count === 0);
  // In doubt everything.
  const loss = stored?.profiles === 0
    ? leftoversText(stored.ownPictures, stored.recordings)
    : 'Alles, was jetzt auf diesem Gerät ist, wird ersetzt.';
  const line = (name: IconName, text: string) => el('li', {}, icon(name), el('span', {}, text));
  const content = el('ul', { className: 'backup-content', role: 'list' },
    line('calendar', `Erstellt am ${momentText(backup.createdAt)}`),
    line('child', childrenText(backup.profiles.map((p) => p.name))),
    line('camera', picturesText(backup.ownPictures.length)),
    line('microphone', recordingsText(backup.recordings.length)));
  const warning = el('p', { id: 'restore-warning' }, ...(isEmpty
    ? ['Auf diesem Gerät gibt es keine Kinder, Fotos oder Aufnahmen. Es geht also nichts verloren.']
    : [el('b', {}, loss), ' Das lässt sich nicht rückgängig machen.']));
  const state = el('p', { className: 'backup-state', role: 'status' });
  const bar = progressBar();
  const problem = el('p', { className: 'problem', role: 'alert' });
  const cancel = button({ className: 'button', onTap: () => dialog.close() }, 'Abbrechen');
  const go = button(
    { className: `button ${isEmpty ? 'button--main' : 'button--destructive'}`, onTap: () => void run() },
    isEmpty ? 'Wiederherstellen' : 'Alles ersetzen',
  );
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
