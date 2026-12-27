// Writes the Noto Emoji pictures the app needs as standalone SVG files.
// xylophon, yak, iglu and uboot are not in the set; they are drawn by hand in public/pictures.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const icons = createRequire(import.meta.url)('@iconify-json/noto/icons.json');

// file name -> Noto icon name
const pictures = {
  affe: 'monkey', ananas: 'pineapple', apfel: 'red-apple', ameise: 'ant',
  baer: 'bear', banane: 'banana', ball: 'soccer-ball', baum: 'deciduous-tree', biene: 'honeybee',
  clown: 'clown-face', computer: 'laptop', cowboy: 'cowboy-hat-face',
  dino: 'sauropod', delfin: 'dolphin', drache: 'dragon', dose: 'canned-food',
  elefant: 'elephant', ente: 'duck', esel: 'donkey', erdbeere: 'strawberry',
  fisch: 'fish', frosch: 'frog', fuchs: 'fox', feuer: 'fire', flugzeug: 'airplane',
  giraffe: 'giraffe', gorilla: 'gorilla', gitarre: 'guitar', gans: 'goose', gurke: 'cucumber',
  hund: 'dog', hase: 'rabbit', haus: 'house', hahn: 'rooster', hammer: 'hammer', herz: 'red-heart',
  igel: 'hedgehog', insel: 'desert-island',
  jojo: 'yo-yo', jacke: 'coat', jeans: 'jeans',
  katze: 'cat', kuh: 'cow', krokodil: 'crocodile', kaese: 'cheese-wedge', karotte: 'carrot',
  loewe: 'lion', lama: 'llama', lampe: 'light-bulb', lolli: 'lollipop',
  maus: 'mouse', mond: 'crescent-moon', melone: 'watermelon', motorrad: 'motorcycle',
  nashorn: 'rhinoceros', nase: 'nose', nest: 'nest-with-eggs', nuss: 'chestnut',
  otter: 'otter', ohr: 'ear', orange: 'tangerine', oktopus: 'octopus', olive: 'olive',
  pinguin: 'penguin', papagei: 'parrot', pizza: 'pizza', pilz: 'mushroom',
  qualle: 'jellyfish',
  rakete: 'rocket', roboter: 'robot', regenbogen: 'rainbow', ring: 'ring', rose: 'rose',
  sonne: 'sun', seehund: 'seal', salat: 'green-salad', sofa: 'couch-and-lamp',
  tiger: 'tiger', tomate: 'tomato', traktor: 'tractor', tasse: 'teacup-without-handle', trommel: 'drum',
  uhr: 'alarm-clock', uhu: 'owl', unterhose: 'briefs',
  vogel: 'bird', vulkan: 'volcano', vase: 'amphora',
  wal: 'whale', wolf: 'wolf', wolke: 'cloud', wurm: 'worm',
  yoga: 'person-in-lotus-position',
  zebra: 'zebra', zitrone: 'lemon', zug: 'locomotive', zahn: 'tooth', zwiebel: 'onion', zelt: 'tent',
};

function findIcon(name) {
  const alias = icons.aliases?.[name];
  // Flips and rotations would be lost by copying the body only.
  if (alias && Object.keys(alias).some((key) => key !== 'parent')) throw new Error(`Transformed alias: ${name}`);
  const icon = alias ? findIcon(alias.parent) : icons.icons[name];
  if (!icon) throw new Error(`Unknown icon: ${name}`);
  return icon;
}

const out = new URL('../public/pictures/', import.meta.url);
mkdirSync(out, { recursive: true });

for (const [file, name] of Object.entries(pictures)) {
  const icon = findIcon(name);
  const width = icon.width ?? icons.width ?? 16;
  const height = icon.height ?? icons.height ?? 16;
  const viewBox = `${icon.left ?? 0} ${icon.top ?? 0} ${width} ${height}`;
  writeFileSync(
    new URL(`${file}.svg`, out),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${width}" height="${height}">${icon.body}</svg>\n`,
  );
}

console.log(`${Object.keys(pictures).length} pictures written to public/pictures`);
