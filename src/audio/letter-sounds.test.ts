import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getContent } from '../content';
import { createLetterSounds } from './letter-sounds';

const { sounds } = getContent('de');
const bytes = Uint8Array.of(1, 2, 3);
let load: ReturnType<typeof vi.fn<(src: string) => Promise<Response>>>;

beforeEach(() => { load = vi.fn(async () => new Response(bytes)); });

describe('the bundled sounds', () => {
  it('are fetched completely and handed out as an address of their own', async () => {
    const url = await createLetterSounds(sounds, load).urlOf('S');
    expect(load).toHaveBeenCalledExactlyOnceWith('sounds/de/s.mp3');
    expect(url).toMatch(/^blob:/);
    const blob = await (await fetch(url)).blob();
    expect(blob.type).toBe('audio/mpeg');
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(bytes);
  });

  it('are fetched once, also when asked for while they are on the way', async () => {
    const letterSounds = createLetterSounds(sounds, load);
    letterSounds.loadAhead();
    const [a, b] = await Promise.all([letterSounds.urlOf('S'), letterSounds.urlOf('S')]);
    expect(a).toBe(b);
    letterSounds.loadAhead();
    expect(load).toHaveBeenCalledTimes(26);
  });

  it.each([
    ['the network fails', () => Promise.reject(new TypeError('offline'))],
    ['the server has no such file', async () => new Response('not found', { status: 404 })],
  ])('are asked for again after %s', async (_, fail) => {
    load.mockImplementationOnce(fail);
    const letterSounds = createLetterSounds(sounds, load);
    await expect(letterSounds.urlOf('S')).rejects.toThrow();
    await expect(letterSounds.urlOf('S')).resolves.toMatch(/^blob:/);
  });

  it('that cannot be loaded ahead disturb nobody', async () => {
    load.mockRejectedValue(new TypeError('offline'));
    createLetterSounds(sounds, load).loadAhead();
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(26));
  });
});
