import { button, el } from '../dom';
import type { Screen } from '../frame';
import { icon, iconButton } from '../icons';
import { nextExercise, resultOf } from './exercise';

const MAX_DIGITS = 2;

/** Keeps children out of `next`. The way back leads to `from`. */
export const gateScreen = (from: Screen, next: Screen): Screen => (root, nav) => {
  let exercise = nextExercise(undefined, Math.random);
  let input = '';

  const spoken = el('p', { className: 'visually-hidden', ariaLive: 'polite' });
  const written = el('p', { className: 'gate__exercise', ariaHidden: 'true' });
  const typed = el('p', { className: 'visually-hidden', ariaLive: 'polite' });
  const status = el('p', { className: 'gate__status', role: 'status' });

  function showInput(): void {
    const [a, b] = exercise;
    written.replaceChildren(`${a} × ${b} = `, el('span', { className: 'gate__result' }, input || '?'));
    typed.textContent = input && `Eingabe: ${input}`;
  }

  function showExercise(): void {
    spoken.textContent = `Wie viel ist ${exercise[0]} mal ${exercise[1]}?`;
    showInput();
  }

  function check(): void {
    if (input === '') return;
    if (Number(input) === resultOf(exercise)) {
      nav.go(next);
      return;
    }
    input = '';
    exercise = nextExercise(exercise, Math.random);
    status.textContent = 'Nicht ganz. Hier ist eine neue Aufgabe.';
    showExercise();
  }

  function type(digit: string): void {
    if (input.length === MAX_DIGITS) return;
    status.textContent = '';
    input += digit;
    showInput();
  }

  const key = (digit: string) => button({ className: 'key', onTap: () => type(digit) }, digit);
  const remove = button({
    className: 'key key--quiet',
    label: 'Ziffer löschen',
    onTap: () => {
      input = input.slice(0, -1);
      showInput();
    },
  }, icon('backspace'));
  const ok = button({ className: 'key key--main', onTap: check }, 'OK');

  showExercise();
  root.classList.add('gate');
  root.append(
    el('header', { className: 'bar' }, iconButton('back', 'Zurück', () => nav.go(from))),
    el('div', { className: 'stage' },
      el('div', { className: 'gate__content' },
        el('section', { className: 'gate__question' },
          el('h1', {}, 'Nur für Eltern'),
          el('p', {}, 'Löse die Aufgabe, dann geht es zu den Einstellungen.'),
          spoken, written, typed, status),
        el('div', { className: 'keypad' }, ...[...'123456789'].map(key), remove, key('0'), ok))),
  );
  return () => {};
};
