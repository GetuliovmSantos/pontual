// Navegação principal, na base da tela.
import { TABS, hrefFor } from './route.js';
import { el } from './dom.js';

export function bottomNav(route) {
  return el('nav', { class: 'bottom-nav', 'aria-label': 'Principal' },
    ...Object.entries(TABS).map(([id, { label }]) => el('a', {
      href: hrefFor(id),
      id: `nav-${id}`,
      ...(id === route.tab ? { 'aria-current': 'page' } : {}),
    }, label)));
}
