import { afterEach, expect, it, vi } from 'vitest';
import { isInstalled } from './installed';

afterEach(() => { vi.unstubAllGlobals(); });

it.each([
  ['a browser tab', {}, false, false],
  ['a browser tab on iOS', { standalone: false }, false, false],
  ['an app on the home screen of iOS', { standalone: true }, false, true],
  ['an app installed elsewhere', {}, true, true],
])('recognises %s', (_, navigator, matches, expected) => {
  vi.stubGlobal('navigator', navigator);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: matches && query === '(display-mode: standalone)' }));
  expect(isInstalled()).toBe(expected);
});
