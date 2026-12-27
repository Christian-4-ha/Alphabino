import { describe, expect, it } from 'vitest';
import { childrenText, dayText, leftoversText, missingText, momentText, picturesText, recordingsText, sizeText } from './backup-texts';

describe('texts about a backup', () => {
  it.each([
    [[], 'Kein Kind'],
    [['Willi'], '1 Kind: Willi'],
    [['Willi', 'Mia'], '2 Kinder: Willi und Mia'],
    [['Willi', 'Mia', 'Ben', 'Ada'], '4 Kinder: Willi, Mia, Ben und Ada'],
    [['Willi', 'Mia', 'Ben', 'Ada', 'Tom'], '5 Kinder: Willi, Mia, Ben und 2 weitere'],
  ])('name the children: %j', (names, text) => { expect(childrenText(names)).toBe(text); });

  it('count pictures and recordings', () => {
    expect([0, 1, 2].map(picturesText)).toEqual(['Keine eigenen Bilder', '1 eigenes Bild', '2 eigene Bilder']);
    expect([0, 1, 2].map(recordingsText)).toEqual(['Keine Aufnahmen', '1 Aufnahme', '2 Aufnahmen']);
  });

  it('say what is gone', () => {
    expect(missingText(0)).toBe('');
    expect(missingText(1)).toMatch(/^1 Foto oder Aufnahme fehlt /);
    expect(missingText(3)).toMatch(/^3 Fotos oder Aufnahmen fehlen /);
  });

  it('name what is left on a device without children', () => {
    expect(leftoversText(2, 1)).toBe('Eigene Fotos und Aufnahmen auf diesem Gerät werden ersetzt.');
    expect(leftoversText(1, 0)).toBe('Eigene Fotos auf diesem Gerät werden ersetzt.');
    expect(leftoversText(0, 3)).toBe('Aufnahmen auf diesem Gerät werden ersetzt.');
  });

  it('give the size roughly', () => {
    expect([0, 940_000, 1_000_000, 43_400_000].map(sizeText)).toEqual(['unter 1 MB', 'unter 1 MB', '1 MB', '43 MB']);
  });

  it('give the date where the device is', () => {
    const date = new Date(2026, 11, 27, 9, 5);
    expect(dayText(date)).toBe('27. Dezember 2026');
    expect(momentText(date)).toBe('27. Dezember 2026 um 09:05 Uhr');
  });
});
