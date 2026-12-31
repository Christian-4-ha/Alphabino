import { describe, expect, it } from 'vitest';
import type { LetterPicture } from '../../storage/pictures';
import { answeredText, audienceText, outcomeText, oldPicturesText, replacedText, standardText } from './audience-texts';

const children = ['Willi', 'Mia', 'Ben'].map((name) => ({ id: name.toLowerCase(), name }));
const two = children.slice(0, 2);
const picture = (audience: LetterPicture['audience'], standardFor: string[], isStandard = false) => ({ audience, standardFor, isStandard });

it('says for whom a picture is', () => {
  expect(audienceText('all', two)).toBe('Alle Kinder');
  expect(audienceText(['willi'], two)).toBe('Nur Willi');
  expect(audienceText(['mia', 'willi'], two)).toBe('Willi und Mia');
  expect(audienceText(['ben', 'mia', 'willi'], children)).toBe('Willi, Mia und Ben');
  expect(audienceText([], two)).toBe('Für kein Kind');
  expect(audienceText(['gone'], two)).toBe('Für kein Kind');
});

describe('for whom a picture is the standard', () => {
  it('is said briefly in the list, where the row says for whom the picture is', () => {
    expect(standardText(picture('all', ['willi', 'mia']), two)).toBe('Standardbild');
    expect(standardText(picture(['willi'], ['willi']), two)).toBe('Standardbild');
    expect(standardText(picture('all', ['willi']), two)).toBe('Standardbild für Willi');
    expect(standardText(picture('all', []), two)).toBe('');
    expect(standardText(picture([], []), two)).toBe('');
    expect(standardText(picture('all', [], true), [])).toBe('Standardbild');
  });

  it('is said completely on the page of the picture', () => {
    expect(standardText(picture('all', ['willi', 'mia']), two, true)).toBe('Standardbild für alle Kinder');
    expect(standardText(picture(['willi', 'mia'], ['willi', 'mia']), two, true)).toBe('Standardbild für Willi und Mia');
    expect(standardText(picture(['willi'], ['willi']), two, true)).toBe('Standardbild für Willi');
    expect(standardText(picture('all', ['willi']), [children[0]], true)).toBe('Standardbild');
  });
});

it('says whose choice a new standard for all children replaces', () => {
  expect(replacedText([], two)).toBe('');
  expect(replacedText(['willi'], two)).toBe('Ersetzt auch das eigene Standardbild von Willi.');
  expect(replacedText(['willi', 'mia'], two)).toBe('Ersetzt auch die eigenen Standardbilder von Willi und Mia.');
});

describe('the question about the old pictures', () => {
  it('counts them', () => {
    expect(oldPicturesText(1)).toBe('Dein eigenes Bild gilt bisher für alle Kinder.');
    expect(oldPicturesText(5)).toBe('Deine 5 eigenen Bilder gelten bisher für alle Kinder.');
  });

  it('says what an answer will do', () => {
    expect(outcomeText([], children, 5)).toBe('Tippe auf ein Kind, wenn sie nicht für alle sind.');
    expect(outcomeText(['willi'], children, 5))
      .toBe('Dann sieht nur noch Willi diese Bilder. Mia und Ben sehen sie nicht mehr, auch nicht als Standardbild.');
    expect(outcomeText(['willi', 'mia'], children, 1))
      .toBe('Dann sehen nur noch Willi und Mia dieses Bild. Ben sieht es nicht mehr, auch nicht als Standardbild.');
    expect(outcomeText(['willi', 'mia'], two, 5))
      .toBe('Dann sehen Willi und Mia diese Bilder weiter, aber kein Kind, das später dazukommt.');
  });

  it('says what was done', () => {
    expect(answeredText('all', two, 5)).toBe('Die Bilder bleiben für alle Kinder.');
    expect(answeredText(['willi'], two, 5)).toBe('Die Bilder sind jetzt nur für Willi.');
    expect(answeredText(['willi', 'mia'], two, 1)).toBe('Das Bild ist jetzt für Willi und Mia.');
  });
});
