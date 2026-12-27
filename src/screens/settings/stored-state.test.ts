import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { keepStored } from './stored-state';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

const note = () => ({ textContent: '' }) as HTMLElement;
/** A promise that is settled from outside. */
function later<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

it('shows what is stored after a change', async () => {
  const show = vi.fn();
  const state = keepStored('old', async () => 'unused', show);
  const text = note();
  expect(await state.save(text, async () => 'new')).toBe('new');
  expect(show.mock.lastCall).toEqual(['new']);
  expect(state.current).toBe('new');
  expect(text.textContent).toBe('');
});

it('waits for the last of several changes', async () => {
  const show = vi.fn();
  const state = keepStored('old', async () => 'unused', show);
  const [first, second] = [later<string>(), later<string>()];
  const saves = [state.save(note(), () => first.promise), state.save(note(), () => second.promise)];
  first.resolve('one');
  await saves[0];
  expect(show).not.toHaveBeenCalled();
  second.resolve('two');
  await saves[1];
  expect(show.mock.calls).toEqual([['two']]);
});

it('reads again after a failure and says so', async () => {
  const show = vi.fn();
  const state = keepStored('old', async () => 'from elsewhere', show);
  const text = note();
  expect(await state.save(text, () => Promise.reject(new Error('full')))).toBeUndefined();
  await vi.advanceTimersByTimeAsync(0);
  expect(show.mock.lastCall).toEqual(['from elsewhere']);
  expect(text.textContent).toContain('nicht geklappt');
});

it('takes over a change that lands after the time limit, and takes the message back', async () => {
  const show = vi.fn();
  const state = keepStored('old', async () => 'unused', show);
  const text = note();
  const slow = later<string>();
  const saving = state.save(text, () => slow.promise);
  await vi.advanceTimersByTimeAsync(5_000);
  await saving;
  expect(show.mock.lastCall).toEqual(['old']);
  expect(text.textContent).toContain('nicht geklappt');
  slow.resolve('new');
  await vi.advanceTimersByTimeAsync(0);
  expect(show.mock.lastCall).toEqual(['new']);
  expect(text.textContent).toBe('');
});

it('keeps the message of a later failure when an earlier change lands late', async () => {
  const state = keepStored('old', async () => 'new', () => {});
  const text = note();
  const slow = later<string>();
  const saving = state.save(text, () => slow.promise);
  await vi.advanceTimersByTimeAsync(5_000);
  await saving;
  await state.save(text, () => Promise.reject(new Error('full')));
  slow.resolve('new');
  await vi.advanceTimersByTimeAsync(0);
  expect(text.textContent).toContain('nicht geklappt');
});
