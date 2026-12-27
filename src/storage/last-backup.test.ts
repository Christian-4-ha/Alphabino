import { afterEach, describe, expect, it, vi } from 'vitest';
import { getLastBackup, setLastBackup } from './last-backup';

afterEach(() => { vi.unstubAllGlobals(); });

function stubStorage(first: string | null = null): void {
  let stored = first;
  vi.stubGlobal('localStorage', { getItem: () => stored, setItem: (_key: string, value: string) => { stored = value; } });
}

describe('the last backup', () => {
  it('is unknown at first, and remembered then', () => {
    stubStorage();
    expect(getLastBackup()).toBeNull();
    const date = new Date('2026-12-27T13:05:00Z');
    setLastBackup(date);
    expect(getLastBackup()).toEqual(date);
  });

  it('is unknown if something else is stored', () => {
    stubStorage('gestern');
    expect(getLastBackup()).toBeNull();
  });

  it('does no harm where nothing can be stored', () => {
    const refuse = () => { throw new DOMException('no', 'SecurityError'); };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
    expect(() => setLastBackup(new Date())).not.toThrow();
    expect(getLastBackup()).toBeNull();
  });
});
