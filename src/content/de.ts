import type { BuiltInPicture, Content, Letter, LetterSound } from './types';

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
  J: [['Jojo', 'jojo'], ['Jacke', 'jacke']],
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
  V: [['Vogel', 'vogel']],
  W: [['Wal', 'wal'], ['Wolf', 'wolf'], ['Wolke', 'wolke'], ['Wurm', 'wurm']],
  X: [['Xylophon', 'xylophon']],
  Y: [['Yak', 'yak'], ['Yoga', 'yoga']],
  Z: [['Zebra', 'zebra'], ['Zitrone', 'zitrone'], ['Zug', 'zug'], ['Zahn', 'zahn'], ['Zwiebel', 'zwiebel'], ['Zelt', 'zelt']],
};

/** By file name. Names that begin like the word itself make no difference and are left out. */
const otherNames: Record<string, string[]> = {
  ameise: ['Käfer'],
  baer: ['Teddy'], ball: ['Fußball'], biene: ['Wespe', 'Hummel'],
  computer: ['Laptop', 'PC'], cowboy: ['Mann', 'Hut'],
  dino: ['Saurier'], delfin: ['Fisch'], dose: ['Büchse', 'Konserve'],
  ente: ['Vogel'], esel: ['Pferd', 'Pony'],
  frosch: ['Kröte'],
  gorilla: ['Affe'], gitarre: ['E-Gitarre'], gans: ['Ente', 'Schwan', 'Vogel'], gurke: ['Zucchini'],
  hase: ['Kaninchen'], hahn: ['Gockel', 'Vogel'],
  insel: ['Palme', 'Strand', 'Meer'], iglu: ['Schneehaus'],
  jacke: ['Mantel', 'Anorak'],
  katze: ['Mieze'], kuh: ['Rind'], krokodil: ['Alligator'], karotte: ['Möhre', 'Mohrrübe', 'Rübe', 'Wurzel'],
  lama: ['Alpaka', 'Schaf'], lampe: ['Glühbirne', 'Birne'], lolli: ['Bonbon'],
  maus: ['Ratte'], melone: ['Wassermelone'],
  nashorn: ['Rhinozeros'], nest: ['Vogelnest', 'Eier', 'Osternest'], nuss: ['Erdnuss'],
  otter: ['Biber', 'Fischotter', 'Seeotter'], orange: ['Apfelsine', 'Mandarine', 'Clementine'],
  oktopus: ['Krake', 'Tintenfisch'], olive: ['Traube'],
  pinguin: ['Vogel'], papagei: ['Vogel', 'Wellensittich', 'Ara'], pilz: ['Fliegenpilz'],
  ring: ['Diamant'], rose: ['Blume', 'Tulpe'],
  seehund: ['Robbe'], sofa: ['Couch', 'Lampe'],
  tasse: ['Kaffee', 'Kakao', 'Becher'], traktor: ['Bulldog'],
  uhr: ['Wanduhr'], uhu: ['Eule', 'Kauz', 'Vogel'], uboot: ['Boot', 'Schiff'], unterhose: ['Hose', 'Slip', 'Badehose'],
  wal: ['Blauwal', 'Fisch'], wolf: ['Hund'], wurm: ['Schlange', 'Regenwurm'],
  xylophon: ['Glockenspiel', 'Metallophon'],
  yak: ['Kuh', 'Büffel', 'Bulle', 'Ochse', 'Stier', 'Rind'], yoga: ['Mann', 'Frau', 'Kind', 'Buddha'],
  zebra: ['Pferd'], zug: ['Lok', 'Eisenbahn', 'Bahn', 'Dampflok'], zwiebel: ['Knoblauch'],
};

const sounds: Record<Letter, Omit<LetterSound, 'src'>> = {
  A: { sound: 'aaa', name: 'A' },
  B: { sound: 'b', name: 'Be' },
  C: { sound: 'k', name: 'Ce', example: 'Clown' },
  D: { sound: 'd', name: 'De' },
  E: { sound: 'eee', name: 'E' },
  F: { sound: 'fff', name: 'Ef' },
  G: { sound: 'g', name: 'Ge' },
  H: { sound: 'h', name: 'Ha' },
  I: { sound: 'iii', name: 'I' },
  J: { sound: 'j', name: 'Jot', example: 'Jacke' },
  K: { sound: 'k', name: 'Ka' },
  L: { sound: 'lll', name: 'El' },
  M: { sound: 'mmm', name: 'Em' },
  N: { sound: 'nnn', name: 'En' },
  O: { sound: 'ooo', name: 'O' },
  P: { sound: 'p', name: 'Pe' },
  Q: { sound: 'kw', name: 'Ku', example: 'Qualle' },
  R: { sound: 'rrr', name: 'Er' },
  S: { sound: 'sss', name: 'Es', example: 'Sonne' },
  T: { sound: 't', name: 'Te' },
  U: { sound: 'uuu', name: 'U' },
  V: { sound: 'fff', name: 'Vau', example: 'Vogel' },
  W: { sound: 'www', name: 'We' },
  X: { sound: 'ks', name: 'Ix', example: 'Xylophon' },
  Y: { sound: 'j', name: 'Ypsilon', example: 'Yak' },
  Z: { sound: 'ts', name: 'Zet', example: 'Zebra' },
};

const letters = Object.keys(words) as Letter[];
const withFile = (letter: Letter): LetterSound => ({ ...sounds[letter], src: `sounds/de/${letter.toLowerCase()}.mp3` });

const pictures: BuiltInPicture[] = letters.flatMap((letter) =>
  words[letter].map(([word, file]) => ({ id: `de:${file}`, letter, word, src: `pictures/${file}.svg` })),
);

export const de: Content = {
  lang: 'de',
  letters,
  pictures,
  soundGroups: [['F', 'V', 'W'], ['C', 'K', 'Q'], ['J', 'Y']],
  otherNames: Object.fromEntries(Object.entries(otherNames).map(([file, names]) => [`de:${file}`, names])),
  sounds: Object.fromEntries(letters.map((letter) => [letter, withFile(letter)])) as Record<Letter, LetterSound>,
  introOrder: [...'MALOSIETNRUDHBGKFWPZJVCQYX'] as Letter[],
};
