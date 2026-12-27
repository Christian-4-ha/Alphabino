import { drawing } from '../../screens/dom';
import { patiently } from './patience';

/** The drawing is 100 units of font size; a single letter always gets the same size, so that c and C differ. */
const FONT_SIZE = 100;
const SMALLEST = 98;
const MARGIN = 9;
/** The two forms of a letter stand closer than words, which leaves them more size. */
const WORD_SPACING = -14;
/** Another font is better than no letter. */
const FONT_LIMIT_MS = 2_000;

/** Resolves when letters can be measured, or after a while with whatever font is there; never rejects. */
export function letterFontReady(): Promise<void> {
  return patiently(document.fonts.load(`700 ${FONT_SIZE}px Andika`), FONT_LIMIT_MS);
}

/** `text` as a drawing that fills its box as far as its ink allows, with the ink in the middle. */
export function drawLetter(text: string): SVGElement {
  const context = document.createElement('canvas').getContext('2d')!;
  context.font = `700 ${FONT_SIZE}px Andika`;
  const ink = context.measureText(text);
  const right = ink.actualBoundingBoxRight + (text.includes(' ') ? WORD_SPACING : 0);
  const centre = {
    x: (right - ink.actualBoundingBoxLeft) / 2,
    y: (ink.actualBoundingBoxDescent - ink.actualBoundingBoxAscent) / 2,
  };
  const width = Math.max(SMALLEST, ink.actualBoundingBoxLeft + right + 2 * MARGIN);
  const height = Math.max(SMALLEST, ink.actualBoundingBoxAscent + ink.actualBoundingBoxDescent + 2 * MARGIN);
  return drawing(`
    <svg viewBox="${centre.x - width / 2} ${centre.y - height / 2} ${width} ${height}">
      <text font-size="${FONT_SIZE}" font-weight="700" word-spacing="${WORD_SPACING}" fill="currentColor">${text}</text>
    </svg>`);
}
