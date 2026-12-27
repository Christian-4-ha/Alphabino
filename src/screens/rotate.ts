import { drawing, el } from './dom';

const picture = `
<svg viewBox="0 0 200 200">
  <g fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
    <path d="M100 18a82 82 0 0 1 82 82"/><path d="M167 86l15 15 13-17"/>
    <path d="M100 182a82 82 0 0 1-82-82"/><path d="M33 114L18 99 5 116"/>
  </g>
  <g class="rotate-notice__device">
    <rect x="62" y="37" width="76" height="126" rx="13" fill="var(--paper)" stroke="var(--ink)" stroke-width="7"/>
    <circle cx="100" cy="151" r="3.500" fill="var(--ink)"/>
    <circle cx="100" cy="93" r="21" fill="var(--sun)"/>
    <path d="M91 91v-3M109 91v-3M90 99q10 9 20 0" fill="none" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/>
  </g>
</svg>`;

/**
 * Covers the app while the window is higher than wide; the style sheet decides
 * when. A keyboard only takes height away, so it cannot bring the picture up.
 */
export function createRotateNotice(): HTMLElement {
  return el('div', { className: 'rotate-notice', role: 'img', ariaLabel: 'Bitte das Gerät quer halten' }, drawing(picture));
}
