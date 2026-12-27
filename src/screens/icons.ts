import { button, drawing } from './dom';

const shapes = {
  home: '<path d="M4 11.5 12 4.5l8 7"/><path d="M6.5 10v9h11v-9"/><path d="M10.5 19v-4.5h3V19"/>',
  back: '<path d="M19.5 12h-14"/><path d="M11 6l-6 6 6 6"/>',
  settings:
    '<path d="M4 7h8.5M18.5 7H20M4 17h1.5M11.5 17H20"/><circle cx="15.5" cy="7" r="2.9"/><circle cx="8.5" cy="17" r="2.9"/>',
  swap: '<path d="M4.5 9h14"/><path d="M15 5l4 4-4 4"/><path d="M19.5 16h-14"/><path d="M9 12.500l-4 3.500 4 4"/>',
  speaker:
    '<path d="M4 9.500v5h3.500L12.500 19V5L7.500 9.500z" fill="currentColor"/><path d="M16 9a4.300 4.300 0 0 1 0 6"/><path d="M18.500 6a8.500 8.500 0 0 1 0 12"/>',
  arrow: '<path d="M4 12h15.500"/><path d="M13.500 6l6 6-6 6"/>',
  nextLetter:
    '<rect x="2" y="5.500" width="13" height="13" rx="3.200"/><path d="M5.800 15.200l2.700-6.600 2.700 6.600M6.800 13h3.400" stroke-width="1.900"/><path d="M18.500 8l4 4-4 4"/>',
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
