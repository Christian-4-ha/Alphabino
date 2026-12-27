// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Picture } from '../../content';
import { createImages, loadAhead } from './images';

const wal: Picture = { id: 'de:wal', letter: 'W', word: 'Wal', src: 'pictures/wal.svg' };

const photoOf = (n: number): Picture => ({ id: `own:${n}`, letter: 'W', word: `Willi ${n}`, src: { mediaId: `${n}` } });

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

it('reads a photo from the storage when it is needed', async () => {
  const getUrl = vi.fn(async (id: string) => `blob:${id}`);
  const images = createImages(getUrl);
  expect(getUrl).not.toHaveBeenCalled();
  let isReady = false;
  void images.ready([photoOf(1)]).then(() => { isReady = true; });
  await vi.advanceTimersByTimeAsync(0);
  expect(images.of(photoOf(1)).src).toBe('blob:1');
  expect(isReady).toBe(false);
  images.of(photoOf(1)).dispatchEvent(new Event('load'));
  await vi.advanceTimersByTimeAsync(0);
  expect(isReady).toBe(true);
  expect(getUrl).toHaveBeenCalledTimes(1);
});

it('takes a photo that the storage does not give for broken', async () => {
  const images = createImages(() => Promise.reject(new Error('gone')));
  await images.ready([photoOf(1)]);
  expect(images.isBroken(photoOf(1))).toBe(true);
});

it('does not take a built-in picture for broken, because it may come later', async () => {
  const images = createImages();
  images.of(wal).dispatchEvent(new Event('error'));
  expect(images.isBroken(wal)).toBe(false);
});

it('loads photos ahead one after the other, until the game is left', async () => {
  const asked: string[] = [];
  const images = createImages(async (id) => { asked.push(id); return `blob:${id}`; });
  let left = false;
  void loadAhead([photoOf(1), wal, photoOf(2), photoOf(3)], images, () => left);
  await vi.advanceTimersByTimeAsync(0);
  expect(asked).toEqual(['1']);
  images.of(photoOf(1)).dispatchEvent(new Event('load'));
  await vi.advanceTimersByTimeAsync(0);
  expect(asked).toEqual(['1', '2']);
  left = true;
  images.of(photoOf(2)).dispatchEvent(new Event('load'));
  await vi.advanceTimersByTimeAsync(0);
  expect(asked).toEqual(['1', '2']);
});
