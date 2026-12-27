import { el } from '../dom';
import { icon } from '../icons';
import { isInstalled } from '../installed';
import { card, hint } from './parts';

/** How parents get the app onto the home screen; nothing once it is there. */
export function installHint(): HTMLElement[] {
  if (isInstalled()) return [];
  return [card('install-title', 'Auf den Home-Bildschirm', [],
    el('p', {}, 'Gerade läuft Alphabino im Browser. Auf dem Home-Bildschirm öffnet es sich wie jede andere App, ohne Adresszeile. '
      + 'So geht es auf iPad und iPhone:'),
    el('ol', { className: 'steps' },
      el('li', {}, 'Öffne diese Seite in Safari und tippe auf ', el('b', { className: 'with-icon' }, icon('share'), 'Teilen'),
        '. In manchen Versionen steckt es hinter „…“.'),
      el('li', {}, 'Wähle „Zum Home-Bildschirm“. Du musst die Liste vielleicht nach oben schieben.'),
      el('li', {}, 'Tippe auf „Hinzufügen“ und öffne Alphabino ab jetzt über das neue Symbol.')),
    hint(el('b', {}, 'Installiere Alphabino zuerst und lege erst dann Kinder und Fotos an.'),
      ' Was du hier im Browser anlegst, erscheint nicht in der installierten App. Ist schon etwas da, nimmst du es mit einer Sicherung mit.'))];
}
