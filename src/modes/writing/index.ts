import type { WritingVariant } from '../../learning/writing-variant';
import { choiceScreen } from '../../screens/choice';
import type { ChoiceCard } from '../../screens/choice';
import type { Screen } from '../../screens/frame';
import { menuScreen } from '../../screens/menu';
import { changeProfile } from '../../storage/profiles';
import type { Profile } from '../../storage/profiles';
import { LINES } from '../../writing/lines';
import { registerMode } from '../registry';
import { writingChoiceScreen } from '../writing-choice';
import { lineOf } from './guide';
import { MODE_ID } from './id';
import { modelOf } from './model';
import { writingScreen } from './screen';

const NAME = 'Buchstaben schreiben';

const linesTo = (end: number): string => Object.entries(LINES)
  .map(([name, y]) => `<line class="line line--${name}" x1="${-end}" x2="${end}" y1="${y}" y2="${y}"/>`).join('');

/** A pencil with its tip at `x`, `y`. */
const pencil = (x: number, y: number, size = 1): string => `
  <g transform="translate(${x} ${y}) rotate(35) scale(${size})" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round">
    <path d="M0 0L-9 -21V-66H9V-21Z" fill="var(--sun)"/>
    <path d="M0 0L-9 -21H9Z" fill="var(--paper)"/>
    <path d="M0 0L-3.500 -8H3.500Z" fill="var(--ink)"/>
    <path d="M-9 -66V-76Q-9 -80 -5 -80H5Q9 -80 9 -76V-66Z" fill="var(--berry)"/>
  </g>`;

const letter = modelOf(['a']);
const written = letter.map((stroke) => lineOf(stroke, 'sample-ink')).join('');

const picture = (content: string): string => `<svg viewBox="-72 -112 144 146">${linesTo(70)}${content}</svg>`;
const pictures: Record<WritingVariant, string> = {
  free: picture(written + pencil(19, -3, 0.85)),
  // The pencil where it all begins.
  trace: picture(letter.map((stroke) => lineOf(stroke, 'dashes is-next')).join('') + pencil(letter[0]!.points[0]!.x, letter[0]!.points[0]!.y, 0.85)),
};

const cards: ChoiceCard<WritingVariant>[] = [
  { value: 'free', name: 'Frei', picture: pictures.free },
  { value: 'trace', name: 'Nachfahren', picture: pictures.trace },
];

/** First how to practise, then which letters, with the last choices of the child marked. */
const variantScreen = (profile: Profile): Screen => choiceScreen({
  title: NAME,
  cards,
  last: profile.writingVariant,
  back: { label: 'Zum Menü', screen: menuScreen(profile) },
  choose(writingVariant) {
    // Playing matters more than this setting, so nobody waits for it.
    changeProfile(profile.id, (newest) => ({ ...newest, writingVariant })).catch((error: unknown) => console.error('Choice not saved', error));
    return writingChoiceScreen({ ...profile, writingVariant }, NAME, (child) => writingScreen(child, writingVariant));
  },
});

registerMode({
  id: MODE_ID,
  name: NAME,
  icon: `<svg viewBox="-110 -107 220 204">
    <g transform="rotate(-3)">
      <rect x="-86" y="-83" width="160" height="164" rx="26" fill="var(--ink)"/>
      <rect x="-86" y="-92" width="160" height="164" rx="26" fill="var(--paper)" stroke="var(--ink)" stroke-width="3"/>
      <g transform="translate(-6 27) scale(1.05)">${linesTo(70)}${written}</g>
    </g>
    ${pencil(23, 24, 1.35)}
  </svg>`,
  screen: variantScreen,
});
