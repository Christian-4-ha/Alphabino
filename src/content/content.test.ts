import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { getContent } from './index';

const publicFile = (path: string) => fileURLToPath(new URL(`../../public/${path}`, import.meta.url));
const content = getContent('de');
const alphabet = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

// Spec section 7; the first word of each letter is its default picture.
const table =
  'Affe Ananas Apfel Ameise|Bär Banane Ball Baum Biene|Clown Computer Cowboy|Dino Delfin Drache Dose|' +
  'Elefant Ente Esel Erdbeere|Fisch Frosch Fuchs Feuer Flugzeug|Giraffe Gorilla Gitarre Gans Gurke|' +
  'Hund Hase Haus Hahn Hammer Herz|Igel Insel Iglu|Jojo Jacke|Katze Kuh Krokodil Käse Karotte|' +
  'Löwe Lama Lampe Lolli|Maus Mond Melone Motorrad|Nashorn Nase Nest Nuss|Otter Ohr Orange Oktopus Olive|' +
  'Pinguin Papagei Pizza Pilz|Qualle|Rakete Roboter Regenbogen Ring Rose|Sonne Seehund Salat Sofa|' +
  'Tiger Tomate Traktor Tasse Trommel|Uhr Uhu U-Boot Unterhose|Vogel|Wal Wolf Wolke Wurm|' +
  'Xylophon|Yak Yoga|Zebra Zitrone Zug Zahn Zwiebel Zelt';

describe('German content', () => {
  it('has the 26 letters A to Z', () => {
    expect(content.lang).toBe('de');
    expect(content.letters).toEqual(alphabet);
  });

  it('has at least one picture per letter', () => {
    for (const letter of content.letters) {
      expect(content.pictures.some((p) => p.letter === letter), letter).toBe(true);
    }
  });

  it('lists the pictures of the spec, default picture first', () => {
    const words = content.letters.map((letter) =>
      content.pictures.filter((p) => p.letter === letter).map((p) => p.word).join(' '),
    );
    expect(words).toEqual(table.split('|'));
  });

  it('starts every word with its letter', () => {
    for (const p of content.pictures) expect(p.word[0], p.word).toBe(p.letter);
  });

  it('has no word whose first letter sounds different', () => {
    for (const p of content.pictures) expect(p.word).not.toMatch(/^(sch|st|sp|ch|ei|eu|au|pf)/i);
  });

  it('knows sound and name of every letter', () => {
    expect(Object.keys(content.sounds)).toEqual(alphabet);
    expect(content.sounds.M).toEqual({ sound: 'mmm', name: 'Em', src: 'sounds/de/m.mp3' });
    for (const [letter, { sound, example }] of Object.entries(content.sounds)) {
      expect(sound, letter).toMatch(/^[a-z]{1,3}$/);
      if (example) expect(content.pictures.some((p) => p.letter === letter && p.word === example), letter).toBe(true);
    }
  });

  it('ships one short sound per letter, and no other', () => {
    const files = content.letters.map((letter) => content.sounds[letter].src);
    expect(files).toEqual(content.letters.map((letter) => `sounds/de/${letter.toLowerCase()}.mp3`));
    expect(readdirSync(publicFile('sounds/de')).map((file) => `sounds/de/${file}`).sort()).toEqual(files);
    for (const file of files) {
      const bytes = readFileSync(publicFile(file));
      // The start of an MP3 file: a tag or the first frame.
      expect(bytes.subarray(0, 3).toString('latin1') === 'ID3' || (bytes[0] === 0xff && bytes[1] >= 0xe0), file).toBe(true);
      expect(bytes.length, file).toBeLessThan(40_000);
    }
  });

  it('has unique ids of the form de:word', () => {
    const ids = content.pictures.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^de:[a-z]+$/);
    expect(ids).toContain('de:giraffe');
  });

  it('points every picture to an existing SVG with a relative lowercase ASCII path', () => {
    for (const p of content.pictures) {
      expect(p.src).toMatch(/^pictures\/[a-z]+\.svg$/);
      expect(existsSync(publicFile(p.src)), p.src).toBe(true);
      expect(readFileSync(publicFile(p.src), 'utf8'), p.src).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 128 128"/);
    }
  });

  it('ships no unused picture', () => {
    const used = content.pictures.map((p) => p.src.replace('pictures/', '')).sort();
    expect(readdirSync(publicFile('pictures')).sort()).toEqual(used);
  });

  it('groups letters that can sound alike', () => {
    expect(content.soundGroups).toEqual([['F', 'V', 'W'], ['C', 'K', 'Q'], ['J', 'Y']]);
  });

  it('knows other names of its pictures, none of them for nothing', () => {
    for (const [id, names] of Object.entries(content.otherNames)) {
      const picture = content.pictures.find((p) => p.id === id);
      expect(picture, id).toBeDefined();
      for (const name of names) expect(name[0], `${id}: ${name}`).not.toBe(picture!.letter);
    }
    expect(content.otherNames['de:yak']).toEqual(expect.arrayContaining(['Kuh', 'Büffel']));
    expect(content.otherNames['de:karotte']).toContain('Möhre');
  });

  it('introduces the letters in the planned order', () => {
    expect(content.introOrder.join(' ')).toBe('M A L O S I E T N R U D H B G K F W P Z J V C Q Y X');
  });
});

describe('licences', () => {
  it('ships the licence texts for pictures and font', () => {
    const noto = readFileSync(publicFile('licenses/noto-emoji.txt'), 'utf8');
    expect(noto).toContain('Google');
    expect(noto).toContain('Apache License');
    expect(noto).toContain('TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION');
    const andika = readFileSync(publicFile('licenses/andika.txt'), 'utf8');
    expect(andika).toContain('SIL OPEN FONT LICENSE Version 1.1');
  });

  it('says where the sounds of the letters come from', () => {
    const sounds = readFileSync(publicFile('licenses/letter-sounds.txt'), 'utf8');
    for (const part of ['Thorsten', 'CC0', 'https://github.com/thorstenMueller/Thorsten-Voice', 'Piper']) expect(sounds).toContain(part);
  });
});
