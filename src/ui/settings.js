// Aba Ajustes: a planilha (abrir, reparar, começar de novo) e a aparência.
import { PRESETS } from '../presets.js';
import { el } from './dom.js';
import { notice } from './notice.js';
import { subTabs } from './tabs.js';
import { THEMES } from './theme.js';

const button = (label, onClick, props = {}) => el('button', { type: 'button', onClick, ...props }, label);
const check = (id, checked, label, onChange) => el('div', { class: 'check' },
  el('input', { type: 'checkbox', id, checked, onChange: (e) => onChange(e.target.checked) }),
  el('label', { for: id }, label));

function restartPanel(ctx, turnCount) {
  const { app, ui } = ctx;
  const { restartPreset, restartTrash, restartAck } = ui.state;
  return el('div', { class: 'card' },
    el('h3', {}, 'Começar de novo'),
    notice('warning',
      `A planilha atual será arquivada: ela continua no seu Google Drive, mas o Pontual deixa de usá-la. Hoje ela tem ${turnCount} turnos.`),
    el('fieldset', {}, el('legend', {}, 'Perfil da nova planilha'),
      ...Object.entries(PRESETS).map(([id, preset]) => el('div', { class: 'check' },
        el('input', {
          type: 'radio', name: 'restart-preset', id: `rp-${id}`, value: id, checked: restartPreset === id,
          onChange: () => ui.set({ restartPreset: id }),
        }),
        el('label', { for: `rp-${id}` }, `${preset.label}: ${preset.description}`)))),
    check('r-trash', restartTrash, 'Também mover a planilha antiga para a lixeira do Drive (dá para restaurar por 30 dias).',
      (value) => ui.set({ restartTrash: value })),
    check('r-ack', restartAck, 'Entendi que o Pontual passará a usar uma planilha nova e vazia.',
      (value) => ui.set({ restartAck: value })),
    el('div', { class: 'row' },
      button('Arquivar e criar nova', () => {
        ui.set({ restartOpen: false, restartAck: false });
        app.restart(restartPreset, { trash: restartTrash });
      }, { disabled: !restartAck, class: 'btn-danger' }),
      button('Cancelar', () => ui.set({ restartOpen: false, restartAck: false }))));
}

function sheetTab(ctx) {
  const { state, ui } = ctx;
  const records = ctx.records.state;
  const turnCount = records.loaded ? records.records.length : 0;
  return [
    el('div', { class: 'card' },
      el('h3', {}, 'Sua planilha'),
      el('p', {}, 'Seus registros ficam na planilha "Pontual — Registro de Horas", no seu Google Drive.'),
      el('a', { href: state.sheet.url, target: '_blank', rel: 'noopener' }, 'Abrir minha planilha no Google')),
    el('div', { class: 'card' },
      el('h3', {}, 'Reparar planilha'),
      el('p', {}, 'Se alguém apagou uma aba da planilha, isto recria as abas e os cabeçalhos que faltam. Não apaga nem altera seus lançamentos e parâmetros.'),
      button('Reparar planilha', () => ctx.app.repair())),
    ui.state.restartOpen
      ? restartPanel(ctx, turnCount)
      : el('div', { class: 'card' },
        el('h3', {}, 'Começar de novo'),
        el('p', {}, 'Criou com o perfil errado ou quer zerar? A planilha atual é arquivada (nunca apagada) e o Pontual cria outra.'),
        button('Começar de novo…', () => ui.set({ restartOpen: true }))),
  ];
}

function appearanceTab(ctx) {
  const current = ctx.theme.get();
  return [el('fieldset', {}, el('legend', {}, 'Tema'),
    ...THEMES.map(([id, label]) => el('div', { class: 'check' },
      el('input', {
        type: 'radio', name: 'theme', id: `theme-${id}`, value: id, checked: current === id,
        onChange: () => ctx.theme.set(id),
      }),
      el('label', { for: `theme-${id}` }, label))),
    el('p', { class: 'hint' }, '"Automático" segue o claro ou escuro do seu aparelho. A escolha fica só neste navegador.'))];
}

export function settingsView(ctx) {
  return subTabs({
    id: 'ajustes',
    label: 'Ajustes',
    tabs: [{ id: 'planilha', label: 'Planilha' }, { id: 'aparencia', label: 'Aparência' }],
    active: ctx.route.sub,
    onSelect: (sub) => ctx.navigate('ajustes', sub),
    content: ctx.route.sub === 'aparencia' ? appearanceTab(ctx) : sheetTab(ctx),
  });
}
