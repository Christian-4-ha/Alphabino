import { button, el } from '../dom';
import type { Nav, Screen } from '../frame';
import { icon } from '../icons';
import { profilesScreen } from '../profiles';
import { listSections } from './sections';

/** What a page of the settings draws into. */
export interface Page {
  /** The part beside the list of sections; it scrolls by itself. */
  content: HTMLElement;
  /** The whole screen, for dialogs. */
  root: HTMLElement;
  nav: Nav;
  /** Aborted when the page is left. */
  leaving: AbortSignal;
}

/**
 * A page of the settings: the list of sections beside the content that `draw`
 * fills. A section may have several pages, all with its `sectionId`.
 */
export function settingsPage(sectionId: string, draw: (page: Page) => (() => void) | void): Screen {
  // A function declaration, because sections call it while the modules, which import each other, are still loading.
  return (root, nav) => {
    const entries = listSections().map(({ id, name, icon: iconName, screen }) => {
      const entry = button({ className: 'section-entry', onTap: () => nav.go(screen) }, icon(iconName), name);
      if (id === sectionId) entry.setAttribute('aria-current', 'page');
      return entry;
    });
    const content = el('main', { className: 'settings__content' });
    root.classList.add('settings');
    root.append(
      el('div', { className: 'settings__side' },
        // To the profiles, because the child one came from may have been changed or deleted.
        button({ className: 'button button--main', onTap: () => nav.go(profilesScreen) }, icon('check'), 'Fertig'),
        el('h1', {}, 'Einstellungen'),
        el('nav', { ariaLabel: 'Bereiche' }, ...entries)),
      content,
    );
    const leaving = new AbortController();
    const cleanUp = draw({ content, root, nav, leaving: leaving.signal });
    return () => {
      leaving.abort();
      cleanUp?.();
    };
  };
}
