import { describe, expect, it } from 'vitest';
import { fromBase64, toBase64 } from './base64';

const pattern = (length: number) => Uint8Array.from({ length }, (_, i) => (i * 31 + (i >> 8)) & 255);

describe('base64', () => {
  it.each([0, 1, 2, 3, 4, 255, 24_575, 24_576, 24_577, 49_152, 400_001])('goes both ways with %i bytes', (length) => {
    const content = pattern(length);
    const text = toBase64(content.buffer).join('');
    expect(text === Buffer.from(content).toString('base64')).toBe(true);
    expect(Buffer.from(fromBase64(text)).equals(content)).toBe(true);
  });

  it('is not overwhelmed by a large file', () => {
    const content = pattern(20_000_000);
    expect(Buffer.from(fromBase64(toBase64(content.buffer).join(''))).equals(content)).toBe(true);
  });

  it.each([
    ['a missing end', 'QUJ'], ['other characters', 'QU*D'], ['spaces', 'QU D'], ['an end in the middle', 'QQ==QUJD'],
    ['too long an end', 'Q==='], ['text beyond ASCII', 'QUJ€'], ['an end between two portions', `${'A'.repeat(32_766)}==QUJD`],
  ])('refuses %s', (_name, text) => {
    expect(() => fromBase64(text)).toThrow();
  });
});
