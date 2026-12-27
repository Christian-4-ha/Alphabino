import { afterEach, expect, it, vi } from 'vitest';
import { isInstalled, isIosTab } from './installed';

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

const iPhone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) Safari', maxTouchPoints: 5 };
// Safari on an iPad says that it is a Mac.
const iPad = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', maxTouchPoints: 5 };

it.each([
  ['an iPhone', iPhone, true],
  ['an iPad', iPad, true],
  ['an old iPad', { ...iPhone, userAgent: 'Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X)' }, true],
  ['the installed app', { ...iPad, standalone: true }, false],
  ['a Mac', { ...iPad, maxTouchPoints: 0 }, false],
  ['an Android phone', { userAgent: 'Mozilla/5.0 (Linux; Android 16) Chrome', maxTouchPoints: 5 }, false],
])('offers the home screen in a tab: %s', (_, navigator, expected) => {
  vi.stubGlobal('navigator', navigator);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  expect(isIosTab()).toBe(expected);
});
