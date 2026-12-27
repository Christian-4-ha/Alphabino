import type { Content, Letter, Picture } from './types';

// [word, file name]; the first entry of a letter is its default picture.
const words: Record<Letter, [string, string][]> = {
  A: [['Affe', 'affe'], ['Ananas', 'ananas'], ['Apfel', 'apfel'], ['Ameise', 'ameise']],
  B: [['Bär', 'baer'], ['Banane', 'banane'], ['Ball', 'ball'], ['Baum', 'baum'], ['Biene', 'biene']],
  C: [['Clown', 'clown'], ['Computer', 'computer'], ['Cowboy', 'cowboy']],
  D: [['Dino', 'dino'], ['Delfin', 'delfin'], ['Drache', 'drache'], ['Dose', 'dose']],
  E: [['Elefant', 'elefant'], ['Ente', 'ente'], ['Esel', 'esel'], ['Erdbeere', 'erdbeere']],
  F: [['Fisch', 'fisch'], ['Frosch', 'frosch'], ['Fuchs', 'fuchs'], ['Feuer', 'feuer'], ['Flugzeug', 'flugzeug']],
  G: [['Giraffe', 'giraffe'], ['Gorilla', 'gorilla'], ['Gitarre', 'gitarre'], ['Gans', 'gans'], ['Gurke', 'gurke']],
  H: [['Hund', 'hund'], ['Hase', 'hase'], ['Haus', 'haus'], ['Hahn', 'hahn'], ['Hammer', 'hammer'], ['Herz', 'herz']],
  I: [['Igel', 'igel'], ['Insel', 'insel'], ['Iglu', 'iglu']],
  J: [['Jojo', 'jojo'], ['Jacke', 'jacke'], ['Jeans', 'jeans']],
  K: [['Katze', 'katze'], ['Kuh', 'kuh'], ['Krokodil', 'krokodil'], ['Käse', 'kaese'], ['Karotte', 'karotte']],
  L: [['Löwe', 'loewe'], ['Lama', 'lama'], ['Lampe', 'lampe'], ['Lolli', 'lolli']],
  M: [['Maus', 'maus'], ['Mond', 'mond'], ['Melone', 'melone'], ['Motorrad', 'motorrad']],
  N: [['Nashorn', 'nashorn'], ['Nase', 'nase'], ['Nest', 'nest'], ['Nuss', 'nuss']],
  O: [['Otter', 'otter'], ['Ohr', 'ohr'], ['Orange', 'orange'], ['Oktopus', 'oktopus'], ['Olive', 'olive']],
  P: [['Pinguin', 'pinguin'], ['Papagei', 'papagei'], ['Pizza', 'pizza'], ['Pilz', 'pilz']],
  Q: [['Qualle', 'qualle']],
  R: [['Rakete', 'rakete'], ['Roboter', 'roboter'], ['Regenbogen', 'regenbogen'], ['Ring', 'ring'], ['Rose', 'rose']],
  S: [['Sonne', 'sonne'], ['Seehund', 'seehund'], ['Salat', 'salat'], ['Sofa', 'sofa']],
  T: [['Tiger', 'tiger'], ['Tomate', 'tomate'], ['Traktor', 'traktor'], ['Tasse', 'tasse'], ['Trommel', 'trommel']],
  U: [['Uhr', 'uhr'], ['Uhu', 'uhu'], ['U-Boot', 'uboot'], ['Unterhose', 'unterhose']],
  V: [['Vogel', 'vogel'], ['Vulkan', 'vulkan'], ['Vase', 'vase']],
  W: [['Wal', 'wal'], ['Wolf', 'wolf'], ['Wolke', 'wolke'], ['Wurm', 'wurm']],
  X: [['Xylophon', 'xylophon']],
  Y: [['Yak', 'yak'], ['Yoga', 'yoga']],
  Z: [['Zebra', 'zebra'], ['Zitrone', 'zitrone'], ['Zug', 'zug'], ['Zahn', 'zahn'], ['Zwiebel', 'zwiebel'], ['Zelt', 'zelt']],
};

const letters = Object.keys(words) as Letter[];

const pictures: Picture[] = letters.flatMap((letter) =>
  words[letter].map(([word, file]) => ({ id: `de:${file}`, letter, word, src: `pictures/${file}.svg` })),
);

export const de: Content = {
  lang: 'de',
  letters,
  pictures,
  soundGroups: [['F', 'V', 'W'], ['C', 'K', 'Q'], ['J', 'Y']],
  introOrder: [...'MALOSIETNRUDHBGKFWPZJVCQYX'] as Letter[],
};
