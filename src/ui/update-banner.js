// Aviso de versão nova. Fica fora da área redesenhada, para não apagar o que a pessoa está digitando.
import { el } from './dom.js';
import { notice } from './notice.js';

export const UPDATE_TEXT = 'Há uma versão nova do Pontual. Ao atualizar, será preciso entrar de novo.';

export function createUpdateBanner({ container, isBusy, apply, say }) {
  let button = null;
  let failure = null;
  let working = false;

  // Não recarrega no meio de uma gravação.
  function refresh() {
    if (!button) return;
    button.disabled = working || isBusy();
    button.textContent = working ? 'Atualizando…' : 'Atualizar';
  }

  async function onClick() {
    if (working || isBusy()) return;
    working = true;
    failure?.remove();
    refresh();
    try {
      await apply();
    } catch {
      working = false;
      failure = notice('error', 'Não deu para baixar a versão nova. Confira a internet e tente de novo.');
      container.append(failure);
      refresh();
    }
  }

  return {
    refresh,
    show() {
      if (button) return;
      button = el('button', { type: 'button', id: 'btn-update', class: 'btn-primary', onClick });
      container.append(notice('warning', UPDATE_TEXT, el('div', { class: 'row' }, button)));
      refresh();
      say(UPDATE_TEXT);
    },
  };
}
