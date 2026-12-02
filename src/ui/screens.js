// Telas de acesso. A interface final entra na etapa feat/interface.
import { PRESETS } from '../presets.js';
import { el } from './dom.js';
import { recordsView } from './records.js';

const button = (label, onClick) => el('button', { type: 'button', onClick }, label);
const text = (content) => el('p', {}, content);
const alert = (content) => content && el('p', { role: 'alert', class: 'error' }, content);

const screens = {
  login: (state, app) => [
    text('Seus registros ficam numa planilha no seu próprio Google Drive.'),
    alert(state.error),
    button('Entrar com Google', () => app.signIn()),
  ],
  busy: (state) => [el('p', { role: 'status' }, state.message)],
  setup: (state, app) => [
    el('h2', {}, 'Primeiro acesso'),
    text('Escolha um perfil para criar sua planilha. Os parâmetros podem ser ajustados depois.'),
    ...Object.entries(PRESETS).map(([id, preset]) => el('div', { class: 'preset' },
      button(`Criar com o perfil ${preset.label}`, () => app.createSpreadsheet(id)),
      text(preset.description))),
  ],
  ready: (state, app, records) => [
    el('a', { href: state.sheet.url, target: '_blank', rel: 'noopener' }, 'Abrir minha planilha no Google'),
    ...recordsView(records.state, records.controller),
  ],
  reconnect: (state, app) => [
    alert(state.error),
    text('A última operação não foi concluída.'),
    button('Reconectar', () => app.reconnect()),
  ],
  error: (state, app) => [alert(state.error), button('Tentar de novo', () => app.retry())],
  unavailable: (state) => [alert(state.error)],
};

export function render(root, state, app, records) {
  // Redesenhar não pode tirar o foco de quem usa o teclado.
  const focused = document.activeElement?.id;
  root.replaceChildren(el('h1', {}, 'Pontual'), ...screens[state.screen](state, app, records).filter(Boolean));
  if (focused) document.getElementById(focused)?.focus();
}
