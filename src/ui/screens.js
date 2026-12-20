// Telas do app. Cada função recebe o contexto (estado, rotas, ações) e devolve elementos.
import { PRESETS } from '../presets.js';
import { announcer } from './announce.js';
import { el } from './dom.js';
import { monthView } from './month.js';
import { bottomNav } from './nav.js';
import { notice } from './notice.js';
import { periodView } from './period.js';
import { todayView } from './records.js';
import { TABS } from './route.js';
import { settingsView } from './settings.js';
import { revealActiveTab, subTabs, takePendingFocus } from './tabs.js';

const button = (label, onClick, props = {}) => el('button', { type: 'button', onClick, ...props }, label);
const text = (content) => el('p', {}, content);
const progress = (content) => el('p', { 'data-announce': true }, content);

// Hoje: o turno de um dia ou um período inteiro.
const hojeView = (ctx) => subTabs({
  id: 'hoje',
  label: 'Lançar',
  tabs: [{ id: 'turno', label: 'Um dia' }, { id: 'periodo', label: 'Vários dias' }],
  active: ctx.route.sub,
  onSelect: (sub, options) => ctx.navigate('hoje', sub, options),
  content: ctx.route.sub === 'periodo' ? periodView(ctx) : todayView(ctx),
});

const TRASH_URL = 'https://drive.google.com/drive/trash';

const promises = () => el('ul', { class: 'promises' },
  el('li', {}, '✓ As horas ficam numa planilha no seu próprio Google Drive.'),
  el('li', {}, '✓ Só você vê, a menos que compartilhe a planilha. Quem faz o Pontual não tem acesso.'),
  el('li', {}, '✓ O Pontual só mexe na planilha que ele mesmo cria. Não lê e-mails, fotos nem outros arquivos.'));

const screens = {
  // Quem já usou este navegador é recebido de volta; as promessas de privacidade ficam a um toque.
  login: ({ state, app, returning }) => {
    const back = returning();
    const privacy = el('a', { href: 'privacy.html' }, 'Política de privacidade');
    return [
      state.notice && notice('success', state.notice),
      back ? el('h2', {}, 'Olá de novo!') : null,
      el('p', { class: 'lead' }, back ? 'Entre com a mesma conta Google para ver as suas horas.' : 'Anote as suas horas de trabalho.'),
      back ? null : promises(),
      state.error && notice('error', state.error),
      button('Entrar com Google', () => app.signIn(), { id: 'btn-login', class: 'btn-primary btn-wide' }),
      back
        ? el('details', { class: 'where' }, el('summary', { id: 'where-summary' }, 'Onde ficam as suas horas'), promises())
        : null,
      back
        ? el('p', { class: 'hint' }, privacy)
        : el('p', { class: 'hint' }, 'O Google vai pedir a sua permissão para o Pontual criar essa planilha. ', privacy, '.'),
    ];
  },

  busy: ({ state }) => [progress(state.message)],

  setup: ({ state, app }) => [
    state.lost
      ? el('div', { class: 'entry-lost' },
        el('h2', {}, 'Não encontramos a sua planilha'),
        text('Se você a apagou por engano, restaure-a na lixeira do Drive e procure de novo. Se entrou com outra conta Google, ela pode estar na outra conta.'),
        el('div', { class: 'row' },
          button('Procurar de novo', () => app.findAgain(), { id: 'btn-find', class: 'btn-primary' }),
          el('a', { href: TRASH_URL, target: '_blank', rel: 'noopener', class: 'btn' }, 'Abrir a lixeira do Drive (abre em nova aba)')),
        el('h3', {}, 'Ou comece uma planilha nova'))
      : el('h2', {}, 'Como você vai usar o Pontual?'),
    text('O Pontual vai criar uma planilha no seu Google Drive para guardar as suas horas. Escolha como começar:'),
    el('div', { class: 'choices' }, ...Object.entries(PRESETS).map(([id, preset]) => el('div', { class: 'card choice' },
      el('h3', {}, preset.label),
      el('p', {}, preset.description),
      button(`Começar: ${preset.short}`, () => app.createSpreadsheet(id), { id: `btn-preset-${id}`, class: id === 'generic' ? 'btn-primary' : null })))),
    el('p', { class: 'hint' }, 'Dá para mudar essas regras depois, em Ajustes.'),
  ],

  ready: (ctx) => {
    const { route } = ctx;
    const view = { hoje: hojeView, mes: monthView, ajustes: settingsView }[route.tab](ctx);
    return [
      // A barra de baixo já mostra a aba: o título fica para o leitor de tela.
      el('section', { class: `page page-${route.tab}` }, el('h2', { class: 'sr-only' }, TABS[route.tab].label), ...view),
      bottomNav(route),
    ];
  },

  reconnect: ({ state, app }) => [
    state.error && notice('error', state.error),
    text('A última operação não foi concluída.'),
    button('Reconectar', () => app.reconnect(), { id: 'btn-reconnect', class: 'btn-primary' }),
  ],

  error: ({ state, app }) => [
    notice('error', state.error, el('div', { class: 'row' },
      button('Tentar de novo', () => app.retry(), { id: 'btn-retry' }),
      button('Sair e entrar de novo', () => app.signOut(), { id: 'btn-error-out' }))),
  ],

  // Sem o login do Google o app não começa: recarregar é a forma de tentar outra vez.
  unavailable: ({ state, reload }) => [notice('error', state.error, state.canReload
    ? el('div', { class: 'row' }, button('Tentar de novo', () => reload(), { id: 'btn-reload' }))
    : null)],
};

// Foco que não pôde voltar ainda (botão desabilitado durante uma gravação, tela de espera).
let held = null;

export function render(root, ctx) {
  // Redesenhar não pode tirar o foco de quem usa o teclado.
  const focused = takePendingFocus() ?? (document.activeElement?.id || held);
  // As telas de entrada ficam numa coluna estreita; as demais usam a largura toda.
  root.dataset.screen = ctx.state.screen;
  root.replaceChildren(el('h1', {}, 'Pontual'), ...screens[ctx.state.screen](ctx).filter(Boolean));
  document.title = ctx.state.screen === 'ready' ? `${TABS[ctx.route.tab].label} · Pontual` : 'Pontual';
  revealActiveTab(root);
  announcer.update([...root.querySelectorAll('.notice-success, .notice-info, .notice-warning, [data-announce]')].map((node) => node.textContent));
  const target = focused ? document.getElementById(focused) : null;
  const wait = target ? target.matches(':disabled') : ctx.state.screen === 'busy';
  held = focused && wait ? focused : null;
  // preventScroll: devolver o foco depois de redesenhar não pode mover a rolagem da página.
  if (target && !wait) target.focus({ preventScroll: true });
  // Erro de preenchimento recém-chegado: leva o foco (e a rolagem) até ele.
  const errors = root.querySelector('[data-fresh]');
  if (errors) {
    held = null;
    errors.focus();
  }
}
