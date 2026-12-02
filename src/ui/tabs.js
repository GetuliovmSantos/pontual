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

export function subTabs({ id, label, tabs, active, onSelect, content }) {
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
    onSelect(tabs[target].id);
  }

  const list = el('div', { class: 'tabs', role: 'tablist', 'aria-label': label },
    ...tabs.map((tab, index) => el('button', {
      type: 'button',
      role: 'tab',
      id: tabId(tab.id),
      'aria-selected': String(tab.id === active),
      'aria-controls': panelId,
      tabindex: tab.id === active ? '0' : '-1',
      onClick: () => onSelect(tab.id),
      onKeyDown: (event) => onKeyDown(event, index),
    }, tab.label)));

  const panel = el('div', { role: 'tabpanel', id: panelId, 'aria-labelledby': tabId(active), tabindex: '0' }, ...content);
  return [list, panel];
}
