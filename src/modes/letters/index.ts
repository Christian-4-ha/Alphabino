import { registerMode } from '../registry';
import { writingChoiceScreen } from '../writing-choice';
import { MODE_ID } from './id';
import { lettersScreen } from './screen';

const block = (x: number, y: number, tilt: number, colour: string, text: string, letter: string) => `
  <g transform="translate(${x} ${y}) rotate(${tilt} 45 45)">
    <rect y="7" width="90" height="90" rx="20" fill="var(--ink)"/>
    <rect width="90" height="90" rx="20" fill="var(--${colour})"/>
    <text x="45" y="67" text-anchor="middle" font-size="66" font-weight="700" fill="var(--${text})">${letter}</text>
  </g>`;

const NAME = 'Buchstaben lernen';

registerMode({
  id: MODE_ID,
  name: NAME,
  icon: `<svg viewBox="0 0 220 204">
    ${block(10, 102, -2, 'sun', 'ink', 'b')}${block(116, 102, 3, 'action', 'paper', 'C')}${block(62, 3, -7, 'berry', 'paper', 'A')}
  </svg>`,
  screen: (profile) => writingChoiceScreen(profile, NAME, lettersScreen),
});
