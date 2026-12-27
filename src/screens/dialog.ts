import { button, el } from './dom';
import { pauseTaps } from './tap-pause';
import { answerInTime } from './trouble';

export interface DialogOptions {
  title: string;
  /** Stands in one line with the title. */
  beside?: Node[];
  className?: string;
  /** For a warning that needs an answer. */
  isAlert?: boolean;
  /** False while Escape must not close it. */
  mayCancel?(): boolean;
  onClose?(): void;
}

/** Opens a dialog inside of `host`, the root of the screen, over everything else. It removes itself when it is closed. */
export function openDialog(
  host: HTMLElement,
  { title, beside = [], className = '', isAlert = false, mayCancel = () => true, onClose = () => {} }: DialogOptions,
  ...children: Node[]
): HTMLDialogElement {
  const heading = el('h2', { id: 'dialog-title' }, title);
  const dialog = el('dialog', {
    className: `dialog ${className}`,
    oncancel: (event) => { if (!mayCancel()) event.preventDefault(); },
    onclose: () => {
      dialog.remove();
      onClose();
    },
  }, beside.length > 0 ? el('header', { className: 'card__head' }, heading, ...beside) : heading, ...children);
  if (isAlert) dialog.setAttribute('role', 'alertdialog');
  dialog.setAttribute('aria-labelledby', heading.id);
  host.append(dialog);
  dialog.showModal();
  pauseTaps(dialog);
  return dialog;
}

export interface Confirmation {
  /** The question, for example "Willi löschen?". */
  title: string;
  /** What will happen. */
  text: string;
  /** Label of the button that does it, a verb. */
  confirm: string;
  /** Runs while the dialog is still open; if it fails, the dialog says so and stays. May run again after that. */
  act(): Promise<void>;
}

/**
 * Asks before something that cannot be undone, in a dialog inside of `host`,
 * the root of the screen. True when `act` is done, false when parents changed
 * their mind. If they do so after a failure while `act` might still get
 * through, the answer waits for the end of it.
 */
export function askToConfirm(host: HTMLElement, { title, text, confirm, act }: Confirmation): Promise<boolean> {
  return new Promise((resolve) => {
    let isDone = false;
    const attempts: Promise<void>[] = [];
    const problem = el('p', { className: 'problem', role: 'alert' });
    const cancel = button({ className: 'button', onTap: () => dialog.close() }, 'Abbrechen');
    const go = button({ className: 'button button--destructive', onTap: () => void run() }, confirm);

    async function run(): Promise<void> {
      problem.textContent = '';
      cancel.disabled = go.disabled = true;
      const attempt = act().then(() => {
        isDone = true;
        dialog.close();
      });
      attempts.push(attempt);
      try {
        await answerInTime(attempt);
      } catch {
        problem.textContent = 'Das hat nicht geklappt. Bitte noch einmal versuchen.';
        cancel.disabled = go.disabled = false;
        go.focus();
      }
    }

    const dialog = openDialog(host, {
      title,
      isAlert: true,
      mayCancel: () => !go.disabled,
      onClose() {
        if (isDone) resolve(true);
        else void Promise.allSettled(attempts).then(() => resolve(isDone));
      },
    },
    el('p', { id: 'dialog-text' }, text),
    problem,
    el('div', { className: 'dialog__buttons' }, cancel, go));
    dialog.setAttribute('aria-describedby', 'dialog-text');
    cancel.focus();
  });
}
