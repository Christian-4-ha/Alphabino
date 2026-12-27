export class Base64Error extends Error {}

/** Divisible by three and by four, so that portions of bytes and of text both end where a group ends. */
const PORTION = 24_576;
const INNER = /^[A-Za-z0-9+/]*$/;
const LAST = /^[A-Za-z0-9+/]*={0,2}$/;

/** In portions, because a function takes a limited number of arguments. Joined, they are the Base64 text of all `bytes`. */
export function toBase64(bytes: ArrayBuffer): string[] {
  const portions: string[] = [];
  for (let at = 0; at < bytes.byteLength; at += PORTION) {
    const part = new Uint8Array(bytes, at, Math.min(PORTION, bytes.byteLength - at));
    portions.push(btoa(String.fromCharCode(...part)));
  }
  return portions;
}

/** Throws a `Base64Error` if `text` is not complete and correct Base64. */
export function fromBase64(text: string): ArrayBuffer {
  if (text.length % 4 !== 0) throw new Base64Error('Incomplete Base64');
  const padding = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  const bytes = new Uint8Array((text.length / 4) * 3 - padding);
  let end = 0;
  for (let at = 0; at < text.length; at += PORTION) {
    const portion = text.slice(at, at + PORTION);
    // `atob` alone would overlook spaces and an end in the middle.
    if (!(at + PORTION < text.length ? INNER : LAST).test(portion)) throw new Base64Error('Not Base64');
    const decoded = atob(portion);
    for (let i = 0; i < decoded.length; i++) bytes[end++] = decoded.charCodeAt(i);
  }
  return bytes.buffer;
}
