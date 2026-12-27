import { button, el } from './dom';
import { pauseTaps } from './tap-pause';
import { answerInTime } from './trouble';

export interface Confirmation {
  /** The question, for example "Willi löschen?". */
  title: string;
  /** What will happen. */
  text: string;
  /** Label of the button that does it, a verb. */
  confirm: string;
  /** Runs while the dialog is still open; if it fails, the dialog says so and stays. */
  act(): Promise<void>;
}

/**
 * Asks before something that cannot be undone, in a dialog inside of `host`,
 * the root of the screen. True when `act` is done, false when parents changed
 * their mind.
 */
export function askToConfirm(host: HTMLElement, { title, text, confirm, act }: Confirmation): Promise<boolean> {
  return new Promise((resolve) => {
    let isDone = false;
    const problem = el('p', { className: 'problem', role: 'alert' });
    const cancel = button({ className: 'button', onTap: () => dialog.close() }, 'Abbrechen');
    const go = button({ className: 'button button--destructive', onTap: () => void run() }, confirm);

    async function run(): Promise<void> {
      problem.textContent = '';
      cancel.disabled = go.disabled = true;
      try {
        await answerInTime(act());
        isDone = true;
        dialog.close();
      } catch {
        problem.textContent = 'Das hat nicht geklappt. Bitte noch einmal versuchen.';
        cancel.disabled = go.disabled = false;
        go.focus();
      }
    }

    const dialog = el('dialog', {
      className: 'dialog',
      oncancel: (event) => { if (go.disabled) event.preventDefault(); },
      onclose: () => {
        dialog.remove();
        resolve(isDone);
      },
    },
    el('h2', { id: 'dialog-title' }, title),
    el('p', { id: 'dialog-text' }, text),
    problem,
    el('div', { className: 'dialog__buttons' }, cancel, go));
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-labelledby', 'dialog-title');
    dialog.setAttribute('aria-describedby', 'dialog-text');

    host.append(dialog);
    dialog.showModal();
    pauseTaps(dialog);
    cancel.focus();
  });
}
