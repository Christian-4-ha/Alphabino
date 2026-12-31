import { el } from '../../screens/dom';
import { createBoard } from './board';
import { createImages } from '../images';

/** Used where nothing can be measured. */
const SQUARE = 1;

/**
 * Width divided by height of the pictures in the game, on this device and with
 * the screen as it is. Lays out an invisible board beside `root` for a moment,
 * so that it cannot differ from the real one.
 */
export function measurePictureShape(root: HTMLElement): number {
  const nothing = () => {};
  const board = createBoard(createImages(), {
    onLetter: nothing, onForm: nothing, onPick: nothing, onFound: nothing, onListen: nothing, onMore: nothing, onNext: nothing,
  });
  const bar = el('header', { className: 'bar' }, el('span', { className: 'icon-button' }));
  const box = el('div', { className: 'pick block' });
  board.element.querySelector('.picks')!.append(box);
  const screen = el('div', { className: 'screen letters is-measured' }, bar, board.element);
  root.parentElement?.append(screen);
  const { clientWidth, clientHeight } = box;
  screen.remove();
  return clientWidth > 0 && clientHeight > 0 ? clientWidth / clientHeight : SQUARE;
}
