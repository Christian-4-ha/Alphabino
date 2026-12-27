import { drawing } from '../../screens/dom';
import { patiently } from './patience';

/*
 * The card is drawn in hundredths of the font size, the base line being at 0.
 * Everything has a fixed size and place, so that the letters can be compared:
 * a small c is lower than a capital C, and a g hangs below the line.
 */
const FONT_SIZE = 100;
/** Room for the widest pair, W and w. */
const WIDTH = 206;
const TOP = -90;
const HEIGHT = 125;
/** From the edge of the card to the ends of the lines. */
const LINE_INSET = 5;
/** Between the two forms of a letter. */
const GAP = 15;
/** Where Andika Bold ends: tall letters, small ones and those that hang below. Capitals stay a little under the first. */
const LINES = { ascender: -78, middle: -50.4, base: 0.6, descender: 23.5 };
/** Another font is better than no letter. */
const FONT_LIMIT_MS = 2_000;

/**
 * The small l of Andika is a plain stroke, easily taken for a capital I. In
 * German schools it has a foot, which none of the font files brings along.
 * This is the l of Andika Bold standing on the foot of its t, in the units of
 * the font: 2048 to the font size, counted upwards.
 */
const SMALL_L = {
  path: 'M460 1600V462Q460 349 473 294Q486 239 514 222.500Q542 206 587 206Q659 206 780 281V57Q709 12 643 -6.500'
    + 'Q577 -25 523 -25Q429 -25 351 0.500Q273 26 226.500 90.500Q180 155 180 270V1130Q180 1423 160 1600Z',
  left: 160,
  right: 780,
  scale: FONT_SIZE / 2048,
};

/** Resolves when letters can be measured, or after a while with whatever font is there; never rejects. */
export function letterFontReady(): Promise<void> {
  return patiently(document.fonts.load(`700 ${FONT_SIZE}px Andika`), FONT_LIMIT_MS);
}

interface Glyph {
  /** Of the ink, without the space around it. */
  width: number;
  /** SVG source with the ink beginning at `x`. */
  drawAt(x: number): string;
}

function glyphOf(letter: string, context: CanvasRenderingContext2D): Glyph {
  if (letter === 'l') {
    const { path, left, right, scale } = SMALL_L;
    return {
      width: (right - left) * scale,
      drawAt: (x) => `<path class="glyph" data-letter="l" transform="translate(${x - left * scale} 0) scale(${scale} ${-scale})" d="${path}"/>`,
    };
  }
  const ink = context.measureText(letter);
  return {
    width: ink.actualBoundingBoxLeft + ink.actualBoundingBoxRight,
    drawAt: (x) => `<text class="glyph" x="${x + ink.actualBoundingBoxLeft}" font-size="${FONT_SIZE}" font-weight="700">${letter}</text>`,
  };
}

/** One or two forms of a letter side by side on writing lines as in primary school. */
export function drawLetter(forms: string[]): SVGElement {
  const context = document.createElement('canvas').getContext('2d')!;
  context.font = `700 ${FONT_SIZE}px Andika`;
  const glyphs = forms.map((form) => glyphOf(form, context));
  let x = -(glyphs.reduce((sum, { width }) => sum + width, 0) + GAP * (glyphs.length - 1)) / 2;
  const letters = glyphs.map(({ width, drawAt }) => {
    const drawn = drawAt(x);
    x += width + GAP;
    return drawn;
  });
  const end = WIDTH / 2 - LINE_INSET;
  const lines = Object.entries(LINES).map(([name, y]) => `<line class="line line--${name}" x1="${-end}" x2="${end}" y1="${y}" y2="${y}"/>`);
  return drawing(`
    <svg viewBox="${-WIDTH / 2} ${TOP} ${WIDTH} ${HEIGHT}">
      ${lines.join('')}
      <g class="glyphs" fill="currentColor">${letters.join('')}</g>
    </svg>`);
}
