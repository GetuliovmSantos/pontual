// Sub-abas acessíveis (role tablist/tab/tabpanel): setas, Home e End trocam de aba.
import { el } from './dom.js';

let pendingFocus = null;
// Depois de redesenhar a tela, devolve o foco para a aba escolhida pelo teclado.
// Qualquer tela pode pedir que o foco volte a um elemento (por id) depois de redesenhar.
export const requestFocus = (id) => { pendingFocus = id; };

export const takePendingFocus = () => {
  const id = pendingFocus;
  pendingFocus = null;
  return id;
};

const NEXT_KEY = { ArrowRight: 1, ArrowLeft: -1 };

// Em tela estreita a barra de sub-abas rola: mantém a escolhida à vista, sem mexer na rolagem da página.
export function revealActiveTab(root) {
  const tab = root.querySelector('.tabs [aria-selected="true"]');
  if (!tab) return;
  const list = tab.parentElement;
  const inner = tab.getBoundingClientRect();
  const outer = list.getBoundingClientRect();
  if (inner.right > outer.right) list.scrollLeft += inner.right - outer.right;
  else if (inner.left < outer.left) list.scrollLeft -= outer.left - inner.left;
}

// extra: nó ao lado das abas (o menu "Mais"). labelledBy: quem rotula o painel quando a vista ativa não é uma das abas.
export function subTabs({ id, label, tabs, active, onSelect, content, extra = null, labelledBy = null }) {
  const tabId = (tab) => `${id}-tab-${tab}`;
  const panelId = `${id}-panel`;

  function onKeyDown(event, index) {
    let target = null;
    if (event.key in NEXT_KEY) target = (index + NEXT_KEY[event.key] + tabs.length) % tabs.length;
    if (event.key === 'Home') target = 0;
    if (event.key === 'End') target = tabs.length - 1;
    if (target === null) return;
    event.preventDefault();
    pendingFocus = tabId(tabs[target].id);
    // Passear pelas abas com as setas não deve encher o histórico do navegador.
    onSelect(tabs[target].id, { replace: true });
  }

  const list = el('div', { class: 'tabs', role: 'tablist', 'aria-label': label },
    ...tabs.map((tab, index) => el('button', {
      type: 'button',
      role: 'tab',
      id: tabId(tab.id),
      'aria-selected': String(tab.id === active),
      'aria-controls': panelId,
      // Sem aba ativa (a vista é do menu "Mais"), a primeira continua alcançável pelo teclado.
      tabindex: tab.id === active || (index === 0 && !tabs.some((other) => other.id === active)) ? '0' : '-1',
      onClick: () => onSelect(tab.id),
      onKeyDown: (event) => onKeyDown(event, index),
    }, tab.label)));

  const panel = el('div', { role: 'tabpanel', id: panelId, 'aria-labelledby': labelledBy ?? tabId(active), tabindex: '0' }, ...content);
  return [extra ? el('div', { class: 'tabs-row' }, list, extra) : list, panel];
}
