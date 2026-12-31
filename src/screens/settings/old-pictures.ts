import { getContent } from '../../content';
import type { Audience } from '../../storage/audience';
import { assignUndecided } from '../../storage/pictures';
import type { LetterPicture } from '../../storage/pictures';
import type { Profile } from '../../storage/profiles';
import { el } from '../dom';
import { answerInTime, SAVE_PROBLEM } from '../trouble';
import { audiencePicker } from './audience-picker';
import { answeredText, outcomeText, oldPicturesText } from './audience-texts';
import { card, hint, note, textButton, thumb } from './parts';

/** One line on every screen; the text says how many there are. */
const THUMBS_SHOWN = 6;

/**
 * Asks once for whom the own `pictures` from before there was a choice are,
 * all of them together. `onAnswer` gets what to tell parents when it is stored,
 * or nothing if an earlier answer counts that seemed to have failed.
 */
export function oldPicturesCard(pictures: LetterPicture[], children: Profile[], onAnswer: (text?: string) => void): HTMLElement {
  const count = pictures.length;
  let chosen: string[] = [];
  const problem = note();
  const outcome = el('p', { className: 'old-pictures__outcome', role: 'status' });
  const picker = audiencePicker({
    children,
    hasAll: false,
    labelId: 'old-pictures-title',
    onToggle(id, isOn) {
      chosen = isOn ? [...chosen, id] : chosen.filter((other) => other !== id);
      problem.textContent = '';
      show();
    },
  });
  const assign = textButton('check', 'Zuordnen', () => {
    if (chosen.length > 0) return void answer(chosen);
    problem.textContent = 'Tippe zuerst auf ein Kind.';
    picker.focus();
  }, 'button button--main');
  const keep = textButton('children', 'Für alle lassen', () => void answer('all'));

  function show(): void {
    picker.show(chosen);
    outcome.textContent = outcomeText(chosen, children, count);
  }

  async function answer(audience: Audience): Promise<void> {
    problem.textContent = '';
    assign.disabled = keep.disabled = true;
    try {
      const changed = await answerInTime(assignUndecided(audience, getContent('de')));
      onAnswer(changed > 0 ? answeredText(audience, children, changed) : undefined);
    } catch {
      problem.textContent = SAVE_PROBLEM;
      assign.disabled = keep.disabled = false;
    }
  }

  show();
  return card('old-pictures-title', count === 1 ? 'Für wen ist dein Bild?' : 'Für wen sind deine Bilder?', [],
    el('p', {}, oldPicturesText(count)),
    el('div', { className: 'old-pictures__thumbs' }, ...pictures.slice(0, THUMBS_SHOWN).map((p) => thumb(p.image))),
    picker.element,
    outcome,
    problem,
    el('div', { className: 'button-row' }, assign, keep),
    hint('Danach kannst du das bei jedem Bild einzeln ändern. Tippe dafür auf seinen Buchstaben.'));
}
