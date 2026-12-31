import { describe, expect, it } from 'vitest';
import { getContent } from '../../content';
import type { Letter, Picture } from '../../content';
import { emptyProgress } from '../../learning/progress';
import type { CaseMode } from '../../learning/case-mode';
import type { Ways } from '../../learning/ways';
import { seeded } from '../../learning/seeded.testkit';
import type { Library } from '../../storage/library';
import { createGame } from './game';

const content = getContent('de');

function libraryWith(own: Picture[] = []): Library {
  const all = [...own, ...content.pictures];
  const byLetter = Object.fromEntries(
    content.letters.map((l) => [l, all.filter((p) => p.letter === l)]),
  ) as Library['byLetter'];
  const standards = Object.fromEntries(content.letters.map((l) => [l, byLetter[l][0]])) as Library['standards'];
  return { standards, byLetter };
}

const start = (over: {
  active?: Letter[]; ways?: Ways; offered?: () => CaseMode[]; library?: Library; isBroken?: (p: Picture) => boolean; today?: () => string;
} = {}) => createGame({
  content, library: libraryWith(), active: content.letters, ways: {}, offered: () => ['both'],
  today: () => '2026-12-31', random: seeded(1), isBroken: () => false, ...over,
});

const right = (game: ReturnType<typeof start>) => game.task.options.find((p) => p.id === game.task.correctId)!;
const wrong = (game: ReturnType<typeof start>) => game.task.options.find((p) => p.id !== game.task.correctId)!;

describe('createGame', () => {
  it('starts without progress in the usual order, own pictures first', () => {
    const willi: Picture = { id: 'own:1', letter: 'W', word: 'Opa Willi', src: 'blob:1' };
    const game = start({ library: libraryWith([willi]) });
    expect(['W', 'M', 'A', 'L', 'O', 'S', 'I', 'E', 'T', 'N']).toContain(game.task.letter);
    expect(game.course.order.slice(0, 4)).toEqual(['W', 'M', 'A', 'L']);
    expect(game.course.active).toEqual(content.letters);
  });

  it('counts a right first try once, however often it is tapped', () => {
    const game = start({ active: ['W'] });
    expect(game.choose(right(game), 'both')).toEqual({ way: 'both', letter: 'W', isRight: true, day: '2026-12-31' });
    expect(game.solved).toBe(true);
    expect(game.choose(right(game), 'both')).toBeUndefined();
    expect(game.choose(wrong(game), 'both')).toBeUndefined();
  });

  it('counts nothing on a miss, and the later right answer as a miss', () => {
    const game = start({ active: ['W'] });
    expect(game.choose(wrong(game), 'both')).toBeUndefined();
    expect(game.choose(wrong(game), 'both')).toBeUndefined();
    expect(game.solved).toBe(false);
    expect(game.choose(right(game), 'both')).toMatchObject({ letter: 'W', isRight: false });
  });

  it('counts for the way of writing to be seen at the first try, which decides whether it is right', () => {
    const game = start({ offered: () => ['upper'] });
    expect(game.way).toBe('upper');
    expect(game.choose(right(game), 'both')).toMatchObject({ way: 'both', isRight: true });
    game.next();
    game.choose(wrong(game), 'upper');
    game.choose(wrong(game), 'both');
    expect(game.choose(right(game), 'lower')).toMatchObject({ way: 'upper', isRight: false });
  });

  it('counts on the day on which the task was finished', () => {
    let today = '2026-12-31';
    const game = start({ today: () => today });
    game.choose(wrong(game), 'both');
    today = '2027-01-01';
    expect(game.choose(right(game), 'both')).toMatchObject({ day: '2027-01-01' });
  });

  it('forgets the misses of one task in the next', () => {
    const game = start({ active: ['W', 'M'] });
    const first = game.task.letter;
    game.choose(wrong(game), 'both');
    game.choose(right(game), 'both');
    game.next();
    expect(game.solved).toBe(false);
    expect(game.task.letter).not.toBe(first);
    expect(game.choose(right(game), 'both')).toMatchObject({ isRight: true });
  });

  it('chooses each task in a way of writing that is offered then, by what was learnt in it', () => {
    let offered: CaseMode[] = ['upper'];
    const known = (letters: Letter[]) => ({ states: {}, introduced: letters, taskCount: 0, missesInRow: 0, recent: [] });
    const active: Letter[] = ['M', 'A', 'L', 'O'];
    const game = start({ active, offered: () => offered, ways: { upper: known(active), lower: known(active), both: known(active) } });
    const asked = Array.from({ length: 8 }, (_, i) => {
      if (i === 4) offered = ['lower'];
      if (i > 0) game.next();
      game.choose(right(game), game.way);
      return `${game.task.letter} ${game.way}`;
    });
    expect(asked.map((a) => a.slice(2))).toEqual([...Array(4).fill('upper'), ...Array(4).fill('lower')]);
    // Four letters leave two others in between, also across the change.
    asked.forEach((a, i) => expect(asked.slice(Math.max(0, i - 2), i).map((b) => b[0])).not.toContain(a[0]));
  });

  it('goes round all pictures of the letter from the standard one', () => {
    const game = start({ active: ['W'] });
    game.choose(right(game), 'both');
    expect(game.pictures.map((p) => p.word)).toEqual(['Wal', 'Wolf', 'Wolke', 'Wurm']);
    expect(game.shown.word).toBe('Wal');
    const words = [1, 2, 3, 4, 5].map(() => {
      game.showAnother();
      return game.shown.word;
    });
    expect(words).toEqual(['Wolf', 'Wolke', 'Wurm', 'Wal', 'Wolf']);
    game.next();
    expect(game.shown.word).toBe('Wal');
  });

  it('replaces a photo that turns out to be broken, for the same letter', () => {
    const own = content.letters.map((l): Picture => ({ id: `own:${l}`, letter: l, word: `${l}x`, src: 'blob:1' }));
    const broken = new Set<string>();
    const game = start({ library: libraryWith(own), isBroken: (p) => broken.has(p.id) });
    const { letter, options } = game.task;
    options.forEach((p) => broken.add(p.id));
    game.replaceBroken();
    expect(game.task.letter).toBe(letter);
    expect(game.task.correctId).toBe(content.pictures.find((p) => p.letter === letter)!.id);
    expect(game.task.options).toHaveLength(4);
    for (const option of game.task.options) expect(broken).not.toContain(option.id);
    expect(game.shown.id).toBe(game.task.correctId);
  });

  it('leaves broken photos out behind the arrow, but never a letter without a picture', () => {
    const photo = (n: number): Picture => ({ id: `own:${n}`, letter: 'W', word: `Willi ${n}`, src: 'blob:1' });
    const library = libraryWith();
    library.byLetter.W = [photo(1), photo(2), photo(3)];
    const broken = new Set(['own:2']);
    const game = start({ active: ['W'], library, isBroken: (p) => broken.has(p.id) });
    expect(game.pictures.map((p) => p.id)).toEqual(['own:1', 'own:3']);
    game.choose(right(game), 'both');
    game.showAnother();
    expect(game.shown.id).toBe('own:3');
    game.showAnother();
    expect(game.shown.id).toBe('own:1');
    broken.add('own:1').add('own:3');
    game.next();
    expect(right(game).id).toBe('de:wal');
  });

  it('goes on when the active letters have changed since', () => {
    const game = start({ ways: { both: emptyProgress(content.introOrder, ['M', 'A', 'L']) }, active: ['X', 'Y'] });
    expect(['X', 'Y']).toContain(game.task.letter);
  });
});
