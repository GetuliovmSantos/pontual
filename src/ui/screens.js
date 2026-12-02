// Telas do app. Cada função recebe o contexto (estado, rotas, ações) e devolve elementos.
import { PRESETS } from '../presets.js';
import { el } from './dom.js';
import { monthView } from './month.js';
import { bottomNav } from './nav.js';
import { notice } from './notice.js';
import { periodView } from './period.js';
import { todayView } from './records.js';
import { TABS } from './route.js';
import { settingsView } from './settings.js';
import { subTabs, takePendingFocus } from './tabs.js';

const button = (label, onClick, props = {}) => el('button', { type: 'button', onClick, ...props }, label);
const text = (content) => el('p', {}, content);

// Hoje: o turno de um dia ou um período inteiro.
const hojeView = (ctx) => subTabs({
  id: 'hoje',
  label: 'Lançar',
  tabs: [{ id: 'turno', label: 'Um dia' }, { id: 'periodo', label: 'Vários dias' }],
  active: ctx.route.sub,
  onSelect: (sub) => ctx.navigate('hoje', sub),
  content: ctx.route.sub === 'periodo' ? periodView(ctx) : todayView(ctx),
});

const TRASH_URL = 'https://drive.google.com/drive/trash';

const screens = {
  login: ({ state, app }) => [
    text('Seus registros ficam numa planilha no seu próprio Google Drive.'),
    state.error && notice('error', state.error),
    button('Entrar com Google', () => app.signIn(), { class: 'btn-primary' }),
  ],

  busy: ({ state }) => [el('p', { role: 'status' }, state.message)],

  setup: ({ state, app }) => [
    el('h2', {}, 'Primeiro acesso'),
    state.lost && notice('warning',
      'Não encontramos a sua planilha do Pontual. Se você a apagou por engano, restaure-a na lixeira do Drive e procure de novo.',
      el('div', { class: 'row' },
        el('a', { href: TRASH_URL, target: '_blank', rel: 'noopener' }, 'Abrir a lixeira do Drive'),
        button('Procurar de novo', () => app.findAgain()))),
    text('O Pontual vai criar uma planilha no seu Google Drive para guardar as suas horas.'),
    button('Começar a anotar minhas horas', () => app.createSpreadsheet('generic'), { class: 'btn-primary' }),
    el('div', { class: 'card' },
      el('p', {}, el('strong', {}, 'É docente?')),
      text(`${PRESETS.senai.description} Dá para escolher esse modelo agora.`),
      button('Sou docente', () => app.createSpreadsheet('senai'))),
    el('p', { class: 'hint' }, 'Dá para mudar essas regras depois, em Ajustes.'),
  ],

  ready: (ctx) => {
    const { route } = ctx;
    const view = { hoje: hojeView, mes: monthView, ajustes: settingsView }[route.tab](ctx);
    return [
      el('section', { class: `page page-${route.tab}` }, el('h2', {}, TABS[route.tab].label), ...view),
      bottomNav(route),
    ];
  },

  reconnect: ({ state, app }) => [
    state.error && notice('error', state.error),
    text('A última operação não foi concluída.'),
    button('Reconectar', () => app.reconnect(), { class: 'btn-primary' }),
  ],

  error: ({ state, app }) => [
    notice('error', state.error, el('div', { class: 'row' }, button('Tentar de novo', () => app.retry()))),
  ],

  unavailable: ({ state }) => [notice('error', state.error)],
};

export function render(root, ctx) {
  // Redesenhar não pode tirar o foco de quem usa o teclado.
  const focused = takePendingFocus() ?? document.activeElement?.id;
  root.replaceChildren(el('h1', {}, 'Pontual'), ...screens[ctx.state.screen](ctx).filter(Boolean));
  // preventScroll: devolver o foco depois de redesenhar não pode mover a rolagem da página.
  if (focused) document.getElementById(focused)?.focus({ preventScroll: true });
}
