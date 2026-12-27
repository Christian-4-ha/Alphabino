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

it('never shows the word in place of an image, however late that fails', async () => {
  const photo: Picture = { id: 'own:willi', letter: 'W', word: 'Willi', src: 'blob:gone' };
  const images = createImages();
  const ready = images.ready([photo], 500);
  await vi.advanceTimersByTimeAsync(500);
  await ready;
  const image = images.of(photo);
  image.dispatchEvent(new Event('error'));
  expect(images.isBroken(photo)).toBe(true);
  // Browsers draw the alternative text of a broken image.
  expect(image.alt).toBe('');
  expect(image.getAttribute('aria-label')).toBe('Willi');
});
