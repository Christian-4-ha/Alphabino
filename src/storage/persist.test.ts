import { afterEach, expect, it, vi } from 'vitest';
import { keepStorage } from './persist';

afterEach(() => { vi.unstubAllGlobals(); });

it('asks the browser to keep the data, unless it does already', async () => {
  const persist = vi.fn(async () => true);
  vi.stubGlobal('navigator', { storage: { persist, persisted: async () => false } });
  await keepStorage();
  expect(persist).toHaveBeenCalledTimes(1);
  vi.stubGlobal('navigator', { storage: { persist, persisted: async () => true } });
  await keepStorage();
  expect(persist).toHaveBeenCalledTimes(1);
});

it.each([
  ['without the feature', {}],
  ['with half of it', { storage: {} }],
  ['when the browser refuses', { storage: { persisted: async () => false, persist: async () => { throw new TypeError('no'); } } }],
])('stays silent %s', async (_, navigator) => {
  vi.stubGlobal('navigator', navigator);
  await expect(keepStorage()).resolves.toBeUndefined();
});
