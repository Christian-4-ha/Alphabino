import { button, drawing } from './dom';

const shapes = {
  home: '<path d="M4 11.5 12 4.5l8 7"/><path d="M6.5 10v9h11v-9"/><path d="M10.5 19v-4.5h3V19"/>',
  back: '<path d="M19.5 12h-14"/><path d="M11 6l-6 6 6 6"/>',
  settings:
    '<path d="M4 7h8.5M18.5 7H20M4 17h1.5M11.5 17H20"/><circle cx="15.5" cy="7" r="2.9"/><circle cx="8.5" cy="17" r="2.9"/>',
  swap: '<path d="M4.5 9h14"/><path d="M15 5l4 4-4 4"/><path d="M19.5 16h-14"/><path d="M9 12.500l-4 3.500 4 4"/>',
  check: '<path d="M5 12.5l4.700 4.700L19 7.500"/>',
};

export type IconName = keyof typeof shapes;

/** An icon in the colour of the text around it. */
export function icon(name: IconName): SVGElement {
  return drawing(`<svg class="icon" viewBox="0 0 24 24">${shapes[name]}</svg>`);
}

/** Square button without visible text; `label` is its accessible name. */
export function iconButton(name: IconName, label: string, onTap: () => void): HTMLButtonElement {
  return button({ className: 'icon-button', label, onTap }, icon(name));
}
