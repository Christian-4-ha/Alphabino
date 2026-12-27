import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { answerInTime } from './trouble';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('passes the answer on and leaves no timer behind', async () => {
  expect(await answerInTime(Promise.resolve('data'))).toBe('data');
  expect(vi.getTimerCount()).toBe(0);
});

it('passes a failure on and leaves no timer behind', async () => {
  await expect(answerInTime(Promise.reject(new Error('broken')))).rejects.toThrow('broken');
  expect(vi.getTimerCount()).toBe(0);
});

it('gives up on a storage that never answers', async () => {
  const answer = expect(answerInTime(new Promise(() => {}))).rejects.toThrow('does not answer');
  await vi.advanceTimersByTimeAsync(5_000);
  await answer;
});
