import { MODE_ID as LETTERS } from '../../modes/letters/id';
import { MODE_ID as WRITING } from '../../modes/writing/id';
import type { Exercise } from '../../storage/progress';
import type { IconName } from '../icons';

/** Something to practise that has statistics of its own, and what parents read about them. */
export interface CountedExercise {
  exercise: Exercise;
  name: string;
  /** For whoever cannot see that it stands beside the others. */
  fullName: string;
  icon: IconName;
  /** What the statistics of the child called `name` will tell once there are any. */
  promise(name: string): string;
  /** What is counted as right and wrong, and what the star means. */
  rules(name: string): string;
  /** Why "Beides" is something of its own, and where "Gemischt" is counted. */
  ways: string;
}

const STAR = 'verteilt auf mindestens zwei Tage';
const writingWays = '„Beides“ zählt getrennt: Dann müssen A und a nebeneinander stimmen. „Gemischt“ zählt bei der Form, die verlangt war.';

/** In the order of the menu. */
export const countedExercises: readonly CountedExercise[] = [
  {
    exercise: { modeId: LETTERS },
    name: 'Lernen',
    fullName: 'Buchstaben lernen',
    icon: 'eye',
    promise: (name) => `Hier siehst du später, welche Buchstaben ${name} schon erkennt und welche noch schwerfallen.`,
    rules: () => `Es zählt der erste Versuch. Einen Stern gibt es, wenn die letzten fünf Antworten richtig waren, ${STAR}. `
      + 'Ein Fehler nimmt ihn wieder weg.',
    ways: '„Beides“ zählt getrennt: Sind A und a zusammen zu sehen, weiß man nicht, welche Form erkannt wurde. „Gemischt“ zählt bei der Form, '
      + 'die gerade zu sehen war.',
  },
  {
    exercise: { modeId: WRITING, variant: 'free' },
    name: 'Frei schreiben',
    fullName: 'Buchstaben frei schreiben',
    icon: 'pencil',
    promise: (name) => `Hier siehst du später, welche Buchstaben ${name} schon allein schreibt und welche noch schwerfallen.`,
    rules: (name) => `Falsch heißt: ${name} hat den gestrichelten Buchstaben als Hilfe gebraucht. Einen Stern gibt es, wenn es die letzten fünf Male `
      + `ohne Hilfe geklappt hat, ${STAR}. Braucht ${name} wieder Hilfe, ist er weg.`,
    ways: writingWays,
  },
  {
    exercise: { modeId: WRITING, variant: 'trace' },
    name: 'Nachfahren',
    fullName: 'Buchstaben nachfahren',
    icon: 'trace',
    promise: (name) => `Hier siehst du später, welche Buchstaben ${name} schon sicher nachfährt und welche noch schwerfallen.`,
    rules: () => 'Falsch heißt: Bei „Fertig“ stand etwas anderes da, oder es hat dreimal nicht gepasst. Einen Stern gibt es, wenn die letzten '
      + `fünf Male richtig waren, ${STAR}. Ein Fehler nimmt ihn wieder weg.`,
    ways: writingWays,
  },
];
