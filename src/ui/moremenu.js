// Menu "Mais" das abas do Mês: um botão que abre uma lista com as visões de uso mais raro.
// Padrão "disclosure" (botão com aria-expanded e uma lista de botões), mais simples para teclado e leitor de tela que role="menu".
import { el } from './dom.js';
import { requestFocus } from './tabs.js';

// activeId: a visão aberta, se for uma das do menu (o botão fica marcado como aba ativa).
export function moreMenu({ id, label, items, activeId = null, onSelect }) {
  const button = el('button', {
    type: 'button', id, class: 'more-btn', 'aria-expanded': 'false', 'aria-controls': `${id}-list`, 'aria-current': activeId ? 'true' : null,
  }, `${label} ▾`);
  const list = el('ul', { id: `${id}-list`, class: 'more-list', hidden: true },
    ...items.map((item) => el('li', {}, el('button', {
      type: 'button', id: `${id}-${item.id}`, 'aria-current': item.id === activeId ? 'true' : null,
      onClick: () => {
        close();
        requestFocus(id); // depois de redesenhar, o foco volta ao botão "Mais"
        onSelect(item.id);
      },
    }, item.label))));
  const box = el('div', { class: `more${activeId ? ' is-active' : ''}` }, button, list);

  // Clicar ou tocar fora fecha. Se a tela foi redesenhada com o menu aberto, o ouvinte se desfaz sozinho.
  const outside = (event) => {
    if (!box.isConnected || !box.contains(event.target)) close();
  };
  function close() {
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside);
  }
  button.addEventListener('click', () => {
    if (!list.hidden) return close();
    list.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', outside);
  });
  box.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || list.hidden) return;
    close();
    button.focus();
  });
  // Tab para fora do menu também fecha.
  box.addEventListener('focusout', (event) => {
    if (event.relatedTarget && !box.contains(event.relatedTarget)) close();
  });
  return box;
}
