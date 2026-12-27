// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Picture } from '../../content';
import { createImages } from './images';

const wal: Picture = { id: 'de:wal', letter: 'W', word: 'Wal', src: 'pictures/wal.svg' };

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('leaves no timer behind once the images are ready', async () => {
  const images = createImages();
  const ready = images.ready([wal]);
  images.of(wal).dispatchEvent(new Event('load'));
  await ready;
  expect(vi.getTimerCount()).toBe(0);
});

it('waits no longer than asked', async () => {
  let isReady = false;
  void createImages().ready([wal], 500).then(() => { isReady = true; });
  await vi.advanceTimersByTimeAsync(499);
  expect(isReady).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(isReady).toBe(true);
});
