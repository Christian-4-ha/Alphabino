import { RECORDING_LIMIT_MS, RecordingError, startRecording } from '../../audio/recorder';
import type { RecordingProblem } from '../../audio/recorder';
import { newMedia } from '../../storage/media';
import type { NewMedia } from '../../storage/media';
import { openDialog } from '../dialog';
import { button, el } from '../dom';
import { icon } from '../icons';
import { answerInTime, SAVE_PROBLEM } from '../trouble';
import type { Page } from './page';

const problems: Record<RecordingProblem, string[]> = {
  insecure: ['Aufnehmen geht nur über eine sichere Verbindung.', 'Öffne Alphabino über eine Adresse, die mit https beginnt.'],
  unsupported: ['Dieser Browser kann nicht aufnehmen.', 'Auf dem iPad und dem iPhone geht es mit Safari.'],
  denied: [
    'Das Mikrofon ist nicht erlaubt.',
    'Auf dem iPad oder iPhone: Öffne die App „Einstellungen“, suche dort nach „Safari“ oder „Alphabino“ und erlaube das Mikrofon. '
    + 'Schließe Alphabino danach ganz und öffne es neu.',
  ],
  'no-microphone': ['Hier ist kein Mikrofon zu finden.'],
  failed: ['Das Aufnehmen hat nicht geklappt.', 'Vielleicht benutzt gerade eine andere App das Mikrofon.'],
  'too-short': ['Das war zu kurz.', 'Tippe erst auf „Stopp“, wenn du fertig gesprochen hast.'],
  empty: ['Es ist nichts angekommen.', 'Bitte sprich noch einmal.'],
  cancelled: ['Die Aufnahme wurde unterbrochen.'],
};

export interface RecordingTask {
  title: string;
  instruction: string;
  /** Called again with the same recording if parents try again after a failure. */
  save(recording: NewMedia): Promise<void>;
}

/**
 * Records and saves in a dialog that starts at once. True when a recording was
 * saved. If parents give up while a save might still get through, the answer
 * waits for the end of it. The microphone is closed whenever the dialog closes,
 * the page is left or the app goes to the background.
 */
export function recordInDialog({ root, nav, leaving }: Page, { title, instruction, save }: RecordingTask): Promise<boolean> {
  return new Promise((resolve) => {
    let isSaved = false;
    const saves: Promise<void>[] = [];
    let microphone = new AbortController();
    let clock: ReturnType<typeof setInterval>;
    let again = () => {};

    const text = el('p', {}, instruction);
    const state = el('p', { className: 'recorder__state', role: 'status' });
    const problem = el('p', { className: 'problem', role: 'alert' });
    const help = el('p', { hidden: true });
    const level = el('span');
    const bar = el('div', { className: 'recorder__bar', role: 'progressbar', ariaLabel: 'Aufnahmezeit', ariaValueMin: '0' }, level);
    bar.ariaValueMax = String(RECORDING_LIMIT_MS / 1000);
    const stop = button({ className: 'recorder__stop', onTap: () => {} }, icon('stop'), 'Stopp');
    const cancel = button({
      className: 'button',
      onTap() {
        // At once: the dialog reports its end a moment later.
        microphone.abort();
        dialog.close();
      },
    }, 'Abbrechen');
    const retry = button({ className: 'button button--main', onTap: () => again() });

    /** Shows only what belongs to the moment. */
    function show(now: 'opening' | 'recording' | 'saving' | 'problem'): void {
      clearInterval(clock);
      state.textContent = { opening: 'Mikrofon wird geöffnet …', recording: 'Jetzt sprechen', saving: 'Wird gespeichert …', problem: '' }[now];
      state.classList.toggle('is-recording', now === 'recording');
      text.hidden = state.hidden = now === 'problem';
      bar.hidden = stop.hidden = now === 'problem';
      stop.disabled = now !== 'recording';
      retry.hidden = now !== 'problem';
      cancel.disabled = now === 'saving';
      help.hidden = true;
      if (now !== 'problem') problem.textContent = '';
    }

    function showProblem([message, advice]: string[], retryText: string, onRetry: () => void): void {
      if (!dialog.open) return;
      show('problem');
      problem.textContent = message;
      help.textContent = advice ?? '';
      help.hidden = advice === undefined;
      retry.textContent = retryText;
      again = onRetry;
      cancel.textContent = retryText === 'Noch einmal' ? 'Schließen' : 'Abbrechen';
      retry.focus();
    }

    function run(startedAt: number): void {
      const passed = Math.min(performance.now() - startedAt, RECORDING_LIMIT_MS);
      level.style.width = `${(passed / RECORDING_LIMIT_MS) * 100}%`;
      bar.ariaValueNow = String(Math.floor(passed / 1000));
    }

    async function record(): Promise<void> {
      microphone = new AbortController();
      nav.speaker.stop();
      cancel.textContent = 'Abbrechen';
      show('opening');
      run(performance.now());
      cancel.focus();
      try {
        const recording = await startRecording({ signal: microphone.signal });
        show('recording');
        const startedAt = performance.now();
        clock = setInterval(() => run(startedAt), 50);
        stop.onclick = () => {
          stop.disabled = true;
          void recording.stop();
        };
        stop.focus();
        const done = newMedia(await recording.result);
        // Given up at the last moment.
        if (dialog.open) await store(done);
      } catch (error) {
        const reason = error instanceof RecordingError ? error.reason : 'failed';
        showProblem(problems[reason], 'Noch einmal', () => void record());
      }
    }

    async function store(recording: NewMedia): Promise<void> {
      show('saving');
      const work = save(recording).then(() => {
        isSaved = true;
        dialog.close();
      });
      saves.push(work);
      try {
        await answerInTime(work);
      } catch {
        showProblem([SAVE_PROBLEM], 'Noch einmal speichern', () => void store(recording));
      }
    }

    const interrupt = () => { if (document.visibilityState === 'hidden') microphone.abort(); };
    const giveUp = () => {
      microphone.abort();
      dialog.close();
    };
    document.addEventListener('visibilitychange', interrupt);
    window.addEventListener('pagehide', giveUp);
    leaving.addEventListener('abort', giveUp);

    function onClose(): void {
      clearInterval(clock);
      microphone.abort();
      document.removeEventListener('visibilitychange', interrupt);
      window.removeEventListener('pagehide', giveUp);
      leaving.removeEventListener('abort', giveUp);
      if (isSaved) resolve(true);
      else void Promise.allSettled(saves).then(() => resolve(isSaved));
    }

    const dialog = openDialog(root, {
      title, className: 'recorder', onClose, mayCancel: () => !cancel.disabled,
    }, text, state, bar, stop, problem, help, el('div', { className: 'dialog__buttons' }, cancel, retry));
    void record();
  });
}
