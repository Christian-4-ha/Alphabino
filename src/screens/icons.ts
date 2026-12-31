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
  child: '<circle cx="12" cy="8.500" r="4.500"/><path d="M4.500 20c.8-4 3.800-5.500 7.500-5.500s6.700 1.500 7.500 5.500"/>',
  children:
    '<circle cx="8" cy="9" r="3.600"/><path d="M2 19.500c.6-3.400 2.900-4.900 6-4.900s5.400 1.500 6 4.900"/><path d="M15 5.700a3.600 3.600 0 1 1 1.200 6.900M17.500 14.800c2.500.3 4 1.800 4.500 4.700"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pencil: '<path d="M5 19l1-4.500L16 4.500l3.500 3.500L9.500 18z"/><path d="M13.500 7l3.500 3.500"/>',
  trace: '<circle cx="5" cy="18" r="2.800" fill="currentColor"/><path d="M5.300 11.500C6.500 6 9 4.500 12 4.500c5 0 7.500 5 7.500 15.500" stroke-dasharray="3.200 4.300"/>',
  eraser: '<path d="M9 19.500l-5-5a1.500 1.500 0 0 1 0-2.100l7.900-7.900a1.500 1.500 0 0 1 2.100 0l5.500 5.500a1.500 1.500 0 0 1 0 2.100L12 19.500z"/><path d="M8 8.500l7.600 7.600M9 19.500h11"/>',
  trash: '<path d="M4.500 7h15M9.500 7V4.500h5V7"/><path d="M6.500 7l1 12.500h9l1-12.500"/>',
  forward: '<path d="M9.500 5.500l6.500 6.500-6.500 6.500"/>',
  backspace: '<path d="M8.500 5.500H20v13H8.500L3 12z"/><path d="M11.500 9.500l5 5M16.500 9.500l-5 5"/>',
  reset: '<path d="M5.500 9.500A7.300 7.300 0 1 1 5 14"/><path d="M5 4.500v5h5"/>',
  practise: '<path d="M4 18.500l5-5.500 4 3 7-9"/><path d="M15 7h5v5"/>',
  off: '<circle cx="12" cy="12" r="8"/><path d="M6.500 17.500l11-11"/>',
  microphone:
    '<rect x="8.500" y="3" width="7" height="11.500" rx="3.500"/><path d="M5 11.500a7 7 0 0 0 14 0"/><path d="M12 18.500V21.500"/>',
  stop: '<rect x="5.500" y="5.500" width="13" height="13" rx="2.500" fill="currentColor"/>',
  star: '<path d="M12 3.800l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z" fill="currentColor"/>',
  eye: '<path d="M2.500 12c2.500-4.300 5.700-6.300 9.500-6.300s7 2 9.500 6.300c-2.500 4.300-5.700 6.300-9.500 6.300S5 16.300 2.500 12z"/><circle cx="12" cy="12" r="2.600"/>',
  camera: '<path d="M3.500 8.500h4L9.500 5.500h5l2 3h4v11h-17z"/><circle cx="12" cy="13.500" r="3.400"/>',
  text: '<path d="M4.500 19l5.500-14h1l5.500 14M6.500 14.500h8"/><path d="M21.300 13.300v5.700"/><circle cx="18.600" cy="16.200" r="2.700"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500v.1"/>',
  backup: '<path d="M12 4v10.500"/><path d="M7.500 10.500l4.500 4.500 4.500-4.500"/><path d="M4 15.500v4h16v-4"/>',
  share: '<path d="M12 14V3"/><path d="M8 6.500L12 2.800l4 3.700"/><path d="M8.500 10H5.500v10.500h13V10h-3"/>',
  folder: '<path d="M3.500 18.500v-13h6l2 2.500h9v10.500z"/>',
  calendar: '<path d="M4 6h16v13.500H4z"/><path d="M4 10.500h16M8.500 3.500v4M15.500 3.500v4"/>',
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
