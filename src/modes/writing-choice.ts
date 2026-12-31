import { choiceOf, withChoice } from '../learning/case-mode';
import type { WritingChoice } from '../learning/case-mode';
import { choiceScreen } from '../screens/choice';
import type { ChoiceCard } from '../screens/choice';
import type { Screen } from '../screens/frame';
import { menuScreen } from '../screens/menu';
import { writingNames } from '../screens/writing-names';
import { changeProfile } from '../storage/profiles';
import type { Profile } from '../storage/profiles';

const text = (x: number, letters: string) =>
  `<text x="${x}" y="82" text-anchor="middle" font-size="92" font-weight="700" fill="currentColor">${letters}</text>`;

/** Letters on writing lines, like in the games. */
const onLines = (letters: string): string => `
  <svg viewBox="0 0 200 112">
    <line class="line" x1="8" x2="192" y1="11" y2="11"/>
    <line class="line line--middle" x1="8" x2="192" y1="36" y2="36"/>
    <line class="line line--base" x1="8" x2="192" y1="82.500" y2="82.500"/>
    <line class="line" x1="8" x2="192" y1="104" y2="104"/>
    ${letters}
  </svg>`;

const block = (className: string, x: number, colour: string, ink: string, letter: string): string => `
  <g transform="translate(${x} 0)"><g class="turn-block ${className}">
    <rect x="-37" y="24" width="74" height="74" rx="17" fill="var(--ink)"/>
    <rect x="-37" y="18" width="74" height="74" rx="17" fill="var(--${colour})"/>
    <text y="75" text-anchor="middle" font-size="60" font-weight="700" fill="var(--${ink})">${letter}</text>
  </g></g>`;

/** Two blocks that take turns, now one, now the other. */
const takingTurns = `
  <svg viewBox="0 0 200 112">
    ${block('', 44, 'berry', 'paper', 'A')}${block('turn-block--second', 156, 'sun', 'ink', 'a')}
    <path d="M88 50h21M103 43l7 7-7 7M112 68H91M97 61l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;

const pictures: Record<WritingChoice, string> = {
  upper: onLines(text(100, 'A')),
  lower: onLines(text(100, 'a')),
  both: onLines(text(68, 'A') + text(136, 'a')),
  mixed: takingTurns,
};

const cards: ChoiceCard<WritingChoice>[] = (['upper', 'lower', 'both', 'mixed'] as const)
  .map((value) => ({ value, name: writingNames[value], picture: pictures[value] }));

/**
 * Asks how the letters of a mode called `title` are to be written, before
 * `game` starts with the answer. That is kept as the last choice of the child,
 * for all modes.
 */
export const writingChoiceScreen = (profile: Profile, title: string, game: (profile: Profile) => Screen): Screen => choiceScreen({
  title,
  cards,
  last: choiceOf(profile),
  back: { label: 'Zum Menü', screen: menuScreen(profile) },
  choose(choice) {
    // Playing matters more than this setting, so nobody waits for it.
    changeProfile(profile.id, (newest) => withChoice(newest, choice)).catch((error: unknown) => console.error('Choice not saved', error));
    return game(withChoice(profile, choice));
  },
});
