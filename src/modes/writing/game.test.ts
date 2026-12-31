import { describe, expect, it } from 'vitest';
import { getContent } from '../../content';
import type { Letter, Picture } from '../../content';
import type { CaseMode } from '../../learning/case-mode';
import { seeded } from '../../learning/seeded.testkit';
import type { Library } from '../../storage/library';
import type { Strokes } from '../../writing/check';
import { createWritingGame } from './game';
import type { WritingGame } from './game';
import { modelOf } from './model';

const content = getContent('de');
const byLetter = Object.fromEntries(content.letters.map((l) => [l, content.pictures.filter((p) => p.letter === l)])) as Library['byLetter'];
const library: Library = {
  byLetter, standards: Object.fromEntries(content.letters.map((l) => [l, byLetter[l][0]])) as Library['standards'],
};

const start = (letter: Letter, way: CaseMode, over: Partial<Parameters<typeof createWritingGame>[0]> = {}): WritingGame => createWritingGame({
  content, library, active: [letter], ways: {}, offered: () => [way], today: () => '2026-12-31', random: seeded(1), isBroken: () => false,
  variant: 'free', ...over,
});

const ink = (...forms: string[]): Strokes => modelOf(forms).map(({ points }) => points);
const moved = (strokes: Strokes, dx: number, dy = 0): Strokes => strokes.map((points) => points.map(({ x, y }) => ({ x: x + dx, y: y + dy })));
const right = { letter: 'E', way: 'upper', isRight: true, day: '2026-12-31' };

describe('a task without help', () => {
  it('asks for a letter in the way of writing it was chosen for', () => {
    const game = start('E', 'upper');
    expect(game.task).toMatchObject({ letter: 'E', way: 'upper', forms: ['E'] });
    expect(game.task.model).toHaveLength(4);
    expect([game.isGuided, game.solved]).toEqual([false, false]);
    expect(start('E', 'both').task.forms).toEqual(['E', 'e']);
  });

  it('is solved by itself as soon as the letter is there, and only once', () => {
    const game = start('E', 'upper');
    for (let count = 0; count < 4; count++) expect(game.look(ink('E').slice(0, count)), String(count)).toBeUndefined();
    expect(game.look(ink('E'))).toEqual(right);
    expect(game.solved).toBe(true);
    expect(game.look(ink('E'))).toBeUndefined();
    expect(game.finish(ink('E')).answer).toBeUndefined();
  });

  it('is never wrong by itself, whatever is drawn meanwhile', () => {
    const game = start('E', 'upper');
    for (const other of ['O', 'S', 'm', 'e']) expect(game.look(ink(other))).toBeUndefined();
    expect([game.solved, game.isGuided]).toEqual([false, false]);
    expect(game.look(ink('E'))).toEqual(right);
  });

  it('is solved by "Fertig" as well', () => {
    expect(start('E', 'upper').finish(ink('E'))).toEqual({ reaction: 'right', answer: right });
    expect(start('E', 'both').finish(ink('E', 'e'))).toMatchObject({ reaction: 'right', answer: { way: 'both', isRight: true } });
  });

  it('takes no "Fertig" for an empty field, however often', () => {
    const game = start('E', 'upper');
    for (let i = 0; i < 4; i++) expect(game.finish([])).toEqual({ reaction: 'empty' });
    expect(game.isGuided).toBe(false);
    expect(game.look(ink('E'))).toEqual(right);
  });

  it('shows help after another letter, and counts as wrong once it is traced', () => {
    const game = start('E', 'upper');
    expect(game.finish(ink('O'))).toEqual({ reaction: 'help' });
    expect([game.isGuided, game.solved]).toEqual([true, false]);
    expect(game.look(ink('E').slice(0, 3))).toBeUndefined();
    expect(game.look(ink('E'))).toEqual({ ...right, isRight: false });
  });

  it('forgives something unfinished once', () => {
    const game = start('E', 'upper');
    expect(game.finish(ink('E').slice(0, 3))).toEqual({ reaction: 'unfinished' });
    expect(game.isGuided).toBe(false);
    expect(game.finish(ink('E'))).toEqual({ reaction: 'right', answer: right });

    game.next();
    expect(game.finish(ink('E').slice(0, 3)).reaction).toBe('unfinished');
    expect(game.finish(ink('E').slice(0, 3)).reaction).toBe('help');
    expect(game.look(ink('E'))).toMatchObject({ isRight: false });
  });

  it('forgives the other size once, for the letter is right', () => {
    const game = start('E', 'upper');
    expect(game.finish(ink('e'))).toEqual({ reaction: 'size' });
    expect(game.isGuided).toBe(false);
    expect(game.finish(ink('E').slice(0, 3)).reaction).toBe('unfinished');
    expect(game.look(ink('E'))).toEqual(right);

    game.next();
    expect(game.finish(ink('e')).reaction).toBe('size');
    expect(game.finish(ink('e')).reaction).toBe('help');
    expect(game.look(ink('E'))).toMatchObject({ isRight: false });
  });

  it('knows the beginning of every letter, a little smaller or larger and anywhere', () => {
    for (const letter of content.letters) {
      for (const way of ['upper', 'lower'] as const) {
        const form = way === 'upper' ? letter : letter.toLowerCase();
        const whole = ink(form);
        for (let count = 1; count < whole.length; count++) {
          for (const size of [0.8, 1, 1.2]) {
            const begun = moved(whole.slice(0, count), 0).map((points) => points.map(({ x, y }) => ({ x: x * size + 12, y: y * size - 6 })));
            // An I without bars is one already.
            const expected = form === 'I' ? /right|unfinished/ : /unfinished/;
            expect(start(letter, way).finish(begun).reaction, `${form} ${count} ${size}`).toMatch(expected);
          }
        }
      }
    }
    // Not everything that begins with a line.
    expect(start('B', 'upper').finish(ink('T')).reaction).toBe('help');
    expect(start('I', 'lower').finish(ink('I').slice(0, 1)).reaction).toBe('size');
  });

  it('repeats the hint, and nothing else, for a "Fertig" with the same drawing', () => {
    const game = start('E', 'upper');
    const begun = ink('E').slice(0, 3);
    // Everything the field gives is a list of its own.
    for (let i = 0; i < 4; i++) expect(game.finish([...begun])).toEqual({ reaction: 'unfinished' });
    expect(game.isGuided).toBe(false);
    expect(game.finish([...begun, ink('X')[0]!]).reaction).toBe('help');
    const other = start('E', 'upper');
    other.finish(begun);
    expect(other.look(ink('E'))).toEqual(right);
  });

  it('does not call another letter unfinished, although parts of it would fit', () => {
    for (const [asked, written] of [['B', 'S'], ['O', 'C'], ['E', 'S'], ['A', 'M']] as const) {
      expect(start(asked, 'upper').finish(ink(written)).reaction, `${written} for ${asked}`).toBe('help');
    }
    expect(start('B', 'both').finish(ink('S')).reaction).toBe('help');
    expect(start('B', 'both').finish(ink('b')).reaction).toBe('unfinished');
    // But what is the beginning of the right one is.
    for (const [asked, written] of [['E', 'F'], ['R', 'P'], ['Q', 'O'], ['G', 'C']] as const) {
      expect(start(asked, 'upper').finish(ink(written)).reaction, `${written} for ${asked}`).toBe('unfinished');
    }
  });

  it('wants both letters if both are asked', () => {
    const game = start('E', 'both');
    expect(game.look(ink('E'))).toBeUndefined();
    expect(game.finish(ink('E')).reaction).toBe('unfinished');
    expect(game.finish(ink('O', 's')).reaction).toBe('help');
    expect(game.look(ink('E'))).toBeUndefined();
    expect(game.look(ink('E', 'e'))).toMatchObject({ way: 'both', isRight: false });
  });
});

describe('along the dashes', () => {
  const trace = (letter: Letter, way: CaseMode) => start(letter, way, { variant: 'trace' });

  it('is right in any order and direction, with "Fertig" and without', () => {
    const backwards = [...ink('E')].reverse().map((points) => [...points].reverse());
    const game = trace('E', 'upper');
    expect(game.isGuided).toBe(true);
    expect(game.look(backwards)).toEqual(right);
    expect(trace('E', 'upper').finish(backwards)).toEqual({ reaction: 'right', answer: right });
  });

  it('waits for all dashes, even if the letter could be read before', () => {
    // An I without bars is one as well.
    const game = trace('I', 'upper');
    expect(game.look(ink('I').slice(0, 1))).toBeUndefined();
    expect(game.look(ink('I'))).toMatchObject({ isRight: true });
    // But who says to be done is.
    expect(trace('I', 'upper').finish(ink('I').slice(0, 1))).toMatchObject({ reaction: 'right', answer: { isRight: true } });
  });

  it('counts an unfinished letter for nothing: the hint shows what is missing', () => {
    const game = trace('E', 'upper');
    const begun = ink('E').slice(0, 2);
    expect(game.finish(begun)).toEqual({ reaction: 'unfinished' });
    // Without new ink there is nothing new to say, however often a child taps.
    for (let i = 0; i < 5; i++) expect(game.finish(begun)).toEqual({ reaction: 'unfinished' });
    expect(game.look(ink('E'))).toEqual(right);
  });

  it('is wrong when something else was drawn and called finished', () => {
    const game = trace('E', 'upper');
    expect(game.finish(moved(ink('S'), 30, 20))).toEqual({ reaction: 'again' });
    expect(game.solved).toBe(false);
    expect(game.look(ink('E'))).toEqual({ ...right, isRight: false });
  });

  it('lets nobody get stuck: after the third time the letter is shown and counts as wrong', () => {
    const game = trace('E', 'upper');
    const scrawl = () => moved(ink('S'), 30, 20);
    expect(game.finish(scrawl()).reaction).toBe('again');
    expect(game.finish(ink('E').slice(0, 1)).reaction).toBe('unfinished');
    expect(game.finish(scrawl())).toEqual({ reaction: 'over', answer: { ...right, isRight: false } });
    expect(game.solved).toBe(true);

    const helped = start('E', 'upper');
    expect(helped.finish(ink('O')).reaction).toBe('help');
    expect([scrawl(), scrawl(), scrawl()].map((strokes) => helped.finish(strokes).reaction)).toEqual(['again', 'again', 'over']);
  });
});

describe('the tasks one after the other', () => {
  it('forget misses and hints', () => {
    const game = start('E', 'upper');
    game.finish(ink('e'));
    game.finish(ink('O'));
    game.look(ink('E'));
    game.next();
    expect([game.solved, game.isGuided]).toEqual([false, false]);
    expect(game.finish(ink('e')).reaction).toBe('size');
    expect(game.look(ink('E'))).toEqual(right);
  });

  it('come with other letters in between, for the letters are chosen as in the first mode', () => {
    const active: Letter[] = ['M', 'A', 'L', 'O', 'S'];
    const game = start('M', 'upper', { active });
    const asked = Array.from({ length: 10 }, (_, i) => {
      if (i > 0) game.next();
      expect(game.look(ink(game.task.letter))).toMatchObject({ isRight: true, letter: game.task.letter });
      return game.task.letter;
    });
    asked.forEach((letter, i) => expect(asked.slice(Math.max(0, i - 3), i)).not.toContain(letter));
  });

  it('show the standard picture first and then the others', () => {
    const broken = new Set<string>();
    const game = start('W', 'lower', { isBroken: (p: Picture) => broken.has(p.id) });
    expect(game.shown.word).toBe('Wal');
    game.showAnother();
    expect(game.shown.word).toBe('Wolf');
    broken.add('de:wal');
    game.next();
    expect(game.pictures.map((p) => p.word)).toEqual(['Wolf', 'Wolke', 'Wurm']);
    expect(game.shown.word).toBe('Wolf');
    // Found to be broken only while it is loaded.
    broken.add('de:wolf');
    expect(game.shown.word).toBe('Wolke');
  });
});
