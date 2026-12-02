// Aba Ajustes: planilha, atividades, parâmetros, conversão de aula e aparência.
import { conversionAt, paramsAt } from '../calc.js';
import { PRESETS } from '../presets.js';
import { ACTIVITY_TYPES, PARAM_FIELDS, formatParam, paramHistory } from '../settings.js';
import { formatDate, formatTime } from '../validate.js';
import { typeLabel } from './format.js';
import { el } from './dom.js';
import { notice } from './notice.js';
import { subTabs } from './tabs.js';
import { THEMES } from './theme.js';

const button = (label, onClick, props = {}) => el('button', { type: 'button', onClick, ...props }, label);
const field = (id, label, control, help) => el('div', { class: 'field' },
  el('label', { for: id }, label), control, help ? el('span', { class: 'hint' }, help) : null);
const check = (id, checked, label, onChange) => el('div', { class: 'check' },
  el('input', { type: 'checkbox', id, checked, onChange: (e) => onChange(e.target.checked) }),
  el('label', { for: id }, label));

// Mensagens de validação, de falha e de sucesso das gravações em Ajustes.
function feedback(ctx) {
  const { state, controller } = ctx.settings;
  return [
    state.errors?.length > 0 && notice('error', 'Corrija antes de salvar:', el('ul', {}, ...state.errors.map((text) => el('li', {}, text)))),
    state.failure && notice('error', state.failure.text, el('div', { class: 'row' },
      button(state.failure.reauth ? 'Reconectar e tentar de novo' : 'Tentar de novo', () => controller.retry()))),
    state.message && notice('success', state.message),
    state.status === 'saving' && el('p', { role: 'status', class: 'soft' }, 'Salvando…'),
  ];
}

const loaded = (ctx) => ctx.records.state.loaded;
const waiting = () => [el('p', { role: 'status' }, 'Carregando seus dados…')];

// ---------- Planilha ----------

function restartPanel(ctx, turnCount) {
  const { app, ui } = ctx;
  const { restartPreset, restartTrash, restartAck } = ui.state;
  return el('div', { class: 'card' },
    el('h3', {}, 'Começar de novo'),
    notice('warning',
      `A planilha atual será arquivada: ela continua no seu Google Drive, mas o Pontual deixa de usá-la. Hoje ela tem ${turnCount} turnos.`),
    el('fieldset', {}, el('legend', {}, 'Modelo da nova planilha'),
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

const sheetLabel = (sheet) => {
  const created = (sheet.createdTime ?? '').slice(0, 10);
  return `${sheet.name ?? 'Planilha'}${created ? ` (criada em ${formatDate(created)})` : ''}`;
};

function othersPanel(ctx) {
  const { state, app } = ctx;
  const others = state.others;
  const busy = state.othersStatus === 'loading';
  return el('div', { class: 'card' },
    el('h3', {}, 'Outras planilhas'),
    el('p', {}, 'Veja se há mais de uma planilha do Pontual no seu Drive (por exemplo, criada em outro aparelho) ou planilhas arquivadas.'),
    state.othersError && notice('error', state.othersError),
    button(others ? 'Atualizar a lista' : 'Buscar outras planilhas', () => app.listSheets(), { disabled: busy }),
    busy ? el('p', { role: 'status', class: 'soft' }, 'Buscando…') : null,
    others ? el('div', {},
      el('h4', {}, 'Em uso e disponíveis'),
      el('ul', { class: 'records' }, ...others.active.map((sheet) => el('li', { class: 'record' },
        el('strong', {}, sheetLabel(sheet)),
        sheet.id === state.sheet.id
          ? el('div', {}, el('span', { class: 'vale' }, '✓ em uso'))
          : el('div', { class: 'actions' },
            button('Usar esta', () => app.useSheet(sheet.id), { disabled: busy }),
            button('Arquivar', () => app.archiveSheet(sheet.id), { disabled: busy }),
            el('a', { href: sheet.url, target: '_blank', rel: 'noopener' }, 'Abrir no Google'))))),
      el('h4', {}, 'Arquivadas'),
      others.archived.length === 0
        ? el('p', { class: 'soft' }, 'Nenhuma planilha arquivada.')
        : el('ul', { class: 'records' }, ...others.archived.map((sheet) => el('li', { class: 'record' },
          el('strong', {}, sheetLabel(sheet)),
          el('div', { class: 'actions' },
            button('Restaurar e usar', () => ctx.app.restoreSheet(sheet.id), { disabled: busy }),
            el('a', { href: sheet.url, target: '_blank', rel: 'noopener' }, 'Abrir no Google')))))) : null);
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
    othersPanel(ctx),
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

// ---------- Atividades ----------

function activitiesTab(ctx) {
  if (!loaded(ctx)) return waiting();
  const { controller, state: settings } = ctx.settings;
  const busy = settings.status === 'saving';
  const activities = ctx.records.state.activities;
  return [
    ...feedback(ctx),
    el('p', { class: 'soft' }, 'Aula em sala usa a conversão de aula e o planejamento. Outra atividade conta pelo tempo trabalhado.'),
    activities.length === 0 ? el('p', {}, 'Nenhuma atividade cadastrada.') : el('ul', { class: 'records' },
      ...activities.map((activity) => el('li', { class: 'record' },
        el('strong', {}, activity.name),
        el('div', {}, `${typeLabel(activity.type)} · ${activity.active ? 'ativa' : 'inativa'}`),
        el('div', { class: 'actions' },
          button(activity.active ? 'Desativar' : 'Ativar',
            () => controller.setActivityActive({ name: activity.name, active: !activity.active }),
            { disabled: busy, 'aria-label': `${activity.active ? 'Desativar' : 'Ativar'} ${activity.name}` }))))),
    el('form', {
      novalidate: true,
      onSubmit: (event) => {
        event.preventDefault();
        const form = event.target.elements;
        controller.addActivity({ name: form.name.value, type: form.type.value });
      },
    }, el('fieldset', { disabled: busy },
      el('legend', {}, 'Nova atividade'),
      field('a-name', 'Nome', el('input', { id: 'a-name', name: 'name', type: 'text', maxlength: 60 })),
      field('a-type', 'Tipo', el('select', { id: 'a-type', name: 'type' }, ...ACTIVITY_TYPES.map((type) => el('option', { value: type }, typeLabel(type))))),
      el('button', { type: 'submit' }, 'Adicionar'))),
    el('p', { class: 'hint' }, 'O nome não pode ser trocado depois, porque os turnos já lançados usam o nome. Para "trocar", desative a atividade e crie outra.'),
  ];
}

// ---------- Parâmetros ----------

function paramCard(ctx, fieldDef, rows, today) {
  const { controller, state: settings } = ctx.settings;
  const current = paramsAt(rows, today)[fieldDef.key];
  const history = paramHistory(rows, fieldDef.key);
  const since = history.find((h) => h.date <= today);
  const control = fieldDef.kind === 'boolean'
    ? el('select', { id: `p-${fieldDef.key}`, name: 'value' },
      ...['Sim', 'Não'].map((label) => el('option', { value: label, selected: formatParam('boolean', current) === label }, label)))
    : el('input', { id: `p-${fieldDef.key}`, name: 'value', type: 'text', inputmode: 'decimal', value: formatParam(fieldDef.kind, current) });

  return el('form', {
    novalidate: true,
    onSubmit: (event) => {
      event.preventDefault();
      const form = event.target.elements;
      controller.saveParam({ key: fieldDef.key, text: form.value.value, date: form.date.value });
    },
  }, el('fieldset', { disabled: settings.status === 'saving' },
    el('legend', {}, fieldDef.label),
    el('p', { class: 'soft' }, since ? `Hoje vale ${formatParam(fieldDef.kind, since.value)}, desde ${formatDate(since.date)}.` : 'Ainda sem valor definido (vale zero).'),
    field(`p-${fieldDef.key}`, 'Novo valor', control, fieldDef.help),
    field(`pd-${fieldDef.key}`, 'Começa a valer em', el('input', { id: `pd-${fieldDef.key}`, name: 'date', type: 'date', value: `${today.slice(0, 8)}01` }), 'Para valer o mês inteiro, deixe o dia 1.'),
    el('button', { type: 'submit' }, 'Salvar'),
    history.length > 0 ? el('details', {}, el('summary', {}, 'Histórico'),
      el('ul', {}, ...history.map((h) => el('li', {}, `${formatDate(h.date)}: ${formatParam(fieldDef.kind, h.value)}`)))) : null));
}

function paramsTab(ctx) {
  if (!loaded(ctx)) return waiting();
  const today = ctx.today();
  const rows = ctx.records.state.params;
  return [
    ...feedback(ctx),
    el('p', { class: 'soft' }, 'Ao salvar, o valor novo passa a valer a partir da data escolhida; os meses anteriores continuam com o valor da época.'),
    ...PARAM_FIELDS.map((fieldDef) => paramCard(ctx, fieldDef, rows, today)),
  ];
}

// ---------- Conversão de aula ----------

function conversionTab(ctx) {
  if (!loaded(ctx)) return waiting();
  const { ui } = ctx;
  const { controller, state: settings } = ctx.settings;
  const today = ctx.today();
  const state = ctx.records.state;
  // O rascunho nasce da tabela que vale hoje e fica no estado da tela, para não se perder ao digitar.
  if (!ui.state.conversionDraft) {
    const pairs = [...conversionAt(state.conversion, today)].map(([real, paid]) => ({ real: formatTime(real), paid: formatTime(paid) }));
    ui.quiet({ conversionDraft: pairs.length ? pairs : [{ real: '', paid: '' }], conversionDate: today });
  }
  const draft = ui.state.conversionDraft;
  const busy = settings.status === 'saving';

  return [
    ...feedback(ctx),
    el('p', { class: 'soft' }, 'Só vale para atividades do tipo Sala. Duração fora da tabela é paga como foi. Durações no formato H:MM.'),
    el('form', {
      novalidate: true,
      onSubmit: (event) => {
        event.preventDefault();
        controller.saveConversion({ date: ui.state.conversionDate, pairs: draft }).then(() => {
          if (!ctx.settings.state.errors?.length && !ctx.settings.state.failure) ui.set({ conversionDraft: null });
        });
      },
    }, el('fieldset', { disabled: busy },
      el('legend', {}, 'Tabela de conversão'),
      ...draft.map((row, index) => el('div', { class: 'row' },
        field(`c-real-${index}`, 'Duração real', el('input', {
          id: `c-real-${index}`, type: 'text', value: row.real, placeholder: '5:20', onInput: (e) => { row.real = e.target.value; },
        })),
        field(`c-paid-${index}`, 'Paga como', el('input', {
          id: `c-paid-${index}`, type: 'text', value: row.paid, placeholder: '6:00', onInput: (e) => { row.paid = e.target.value; },
        })),
        button('Remover', () => ui.set({ conversionDraft: draft.filter((_, i) => i !== index) }),
          { 'aria-label': `Remover linha ${index + 1}` }))),
      button('Adicionar linha', () => ui.set({ conversionDraft: [...draft, { real: '', paid: '' }] })),
      field('c-date', 'Vale a partir de', el('input', {
        id: 'c-date', type: 'date', value: ui.state.conversionDate, onInput: (e) => ui.quiet({ conversionDate: e.target.value }),
      })),
      el('button', { type: 'submit' }, 'Salvar tabela'))),
    el('p', { class: 'hint' }, 'A tabela nova vale a partir da data escolhida. As tabelas antigas continuam na planilha, para os meses anteriores.'),
  ];
}

// ---------- Aparência ----------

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

const TABS = [
  { id: 'planilha', label: 'Planilha', view: sheetTab },
  { id: 'atividades', label: 'Atividades', view: activitiesTab },
  { id: 'parametros', label: 'Parâmetros', view: paramsTab },
  { id: 'conversao', label: 'Conversão', view: conversionTab },
  { id: 'aparencia', label: 'Aparência', view: appearanceTab },
];

export function settingsView(ctx) {
  return subTabs({
    id: 'ajustes',
    label: 'Ajustes',
    tabs: TABS.map(({ id, label }) => ({ id, label })),
    active: ctx.route.sub,
    onSelect: (sub) => ctx.navigate('ajustes', sub),
    content: TABS.find((tab) => tab.id === ctx.route.sub).view(ctx),
  });
}
