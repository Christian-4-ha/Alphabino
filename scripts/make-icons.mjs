// Draws the icons of the app into public/icons: the first block of the wordmark in front of the hills.
// Needs the Chromium of Playwright; run it again only after changing the drawing.
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const font = readFileSync(new URL('../node_modules/@fontsource/andika/files/andika-latin-700-normal.woff2', import.meta.url));

// The same as in src/styles.css.
const [sky, hill, hillNear, paper, ink, berry] = ['#ffdcae', '#fbc27e', '#f3a968', '#fffaf1', '#40203f', '#b8324f'];

/**
 * `block` is the width of the block, `corner` the radius of the background,
 * both on a canvas of 100. Without `corner` there is no background.
 */
const icons = [
  { file: 'icon-192.png', size: 192, block: 66, corner: 22 },
  { file: 'icon-512.png', size: 512, block: 66, corner: 22 },
  // Android cuts off anything outside a circle of 80 %.
  { file: 'icon-maskable-512.png', size: 512, block: 56, corner: 0 },
  // iOS rounds the corners itself and turns transparent ones black.
  { file: 'apple-touch-icon.png', size: 180, block: 66, corner: 0 },
  { file: 'favicon.png', size: 64, block: 86 },
];

const drawing = ({ size, block, corner }) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}">
  ${corner === undefined ? '' : `<clipPath id="shape"><rect width="100" height="100" rx="${corner}"/></clipPath>
  <g clip-path="url(#shape)">
    <rect width="100" height="100" fill="${sky}"/>
    <ellipse cx="82" cy="106" rx="72" ry="40" fill="${hill}"/>
    <ellipse cx="8" cy="106" rx="56" ry="30" fill="${hillNear}"/>
  </g>`}
  <g transform="translate(50 47.500) rotate(-7) scale(${block / 100})">
    <rect x="-50" y="-41" width="100" height="100" rx="27" fill="${ink}"/>
    <rect x="-50" y="-50" width="100" height="100" rx="27" fill="${berry}"/>
    <text y="33.500" text-anchor="middle" font-family="Andika" font-weight="700" font-size="94" fill="${paper}">A</text>
  </g>
</svg>`;

const out = new URL('../public/icons/', import.meta.url);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
for (const icon of icons) {
  await page.setViewportSize({ width: icon.size, height: icon.size });
  await page.setContent(`<style>
    @font-face { font-family: Andika; font-weight: 700; src: url(data:font/woff2;base64,${font.toString('base64')}); }
    body { margin: 0; } svg { display: block; }
  </style>${drawing(icon)}`);
  await page.evaluate(() => document.fonts.load('700 10px Andika'));
  // An image without an alpha channel where there is nothing to see through.
  await page.screenshot({ path: new URL(icon.file, out).pathname, omitBackground: icon.corner !== 0 });
}
await browser.close();
console.log(`${icons.length} icons written to public/icons`);
