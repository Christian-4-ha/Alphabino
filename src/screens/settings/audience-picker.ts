import type { Audience } from '../../storage/audience';
import type { Profile } from '../../storage/profiles';
import { avatarImage } from '../avatar';
import { el } from '../dom';
import { icon } from '../icons';

export interface AudiencePicker {
  element: HTMLElement;
  /** Without an audience nothing is chosen. */
  show(audience: Audience | undefined): void;
  focus(): void;
}

/**
 * One large box per child, and one for all children if `hasAll`. `onToggle`
 * hears of every tap and decides what is chosen then; `labelId` is the heading.
 */
export function audiencePicker(
  { children, hasAll = true, labelId, onToggle }:
  { children: Profile[]; hasAll?: boolean; labelId: string; onToggle(who: string, isOn: boolean): void },
): AudiencePicker {
  function choice(who: string, name: string, image: Element): { box: HTMLInputElement; who: string; label: HTMLElement } {
    const box = el('input', { type: 'checkbox', ariaLabel: name, onchange: () => onToggle(who, box.checked) });
    return { box, who, label: el('label', { className: 'who-choice' }, box, image, el('span', {}, name), icon('check')) };
  }
  const choices = [
    ...children.map((child) => choice(child.id, child.name, avatarImage(child.avatar))),
    ...(hasAll ? [choice('all', 'Alle Kinder', icon('children'))] : []),
  ];
  const element = el('fieldset', { className: 'who-choices' }, ...choices.map((c) => c.label));
  element.setAttribute('aria-labelledby', labelId);
  return {
    element,
    show(audience) {
      for (const { box, who } of choices) box.checked = who === 'all' ? audience === 'all' : audience !== 'all' && !!audience?.includes(who);
    },
    focus: () => choices[0].box.focus(),
  };
}
