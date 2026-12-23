// Aba Ajustes: planilha, atividades, parâmetros, conversão de aula, aparência e conta.
import { conversionAt, paramsAt } from '../calc.js';
import { PRESETS } from '../presets.js';
import { ACTIVITY_TYPES, PARAM_FIELDS, classNameFor, countNote, findClass, formatParam, paramHistory, unregisteredNotes } from '../settings.js';
import { SHIFTS, formatDate, formatTime, shiftTimes } from '../validate.js';
import { advanceOnComplete } from './autoadvance.js';
import { classGroups } from './classpicker.js';
import { classLabels, typeLabel } from './format.js';
import { el } from './dom.js';
import { loadingOrFailure, notice, validationNotice } from './notice.js';
import { requestFocus, subTabs } from './tabs.js';
import { THEMES } from './theme.js';

const button = (label, onClick, props = {}) => el('button', { type: 'button', onClick, ...props }, label);
const field = (id, label, control, help) => {
  if (help) control.setAttribute('aria-describedby', `${id}-help`);
  return el('div', { class: 'field' }, el('label', { for: id }, label), control, help ? el('span', { class: 'hint', id: `${id}-help` }, help) : null);
};
const check = (id, checked, label, onChange) => el('div', { class: 'check' },
  el('input', { type: 'checkbox', id, checked, onChange: (e) => onChange(e.target.checked) }),
  el('label', { for: id }, label));

// O que foi digitado num parâmetro sobrevive ao redesenho. A chave leva a planilha: não passa de uma conta para outra.
const paramDraftKey = (ctx, key) => `${ctx.state.sheet.id}|${key}`;

// Salvou: o campo volta a mostrar o que está na planilha.
function forgetTyped(ctx, draftKey) {
  const { failure, errors } = ctx.settings.state;
  if (!failure && !errors?.length) ctx.ui.set({ paramInput: { ...ctx.ui.state.paramInput, [draftKey]: undefined } });
}

function retry(ctx) {
  const { state, controller } = ctx.settings;
  const { action, arg } = state.failure;
  if (action === 'saveClass' || action === 'removeClass') {
    const failed = state.failure;
    return controller.retry().then(() => closeAfterRetry(ctx, failed));
  }
  if (action !== 'saveParam') return controller.retry();
  // Vale o que está no campo agora, e não o que foi enviado quando falhou.
  const draftKey = paramDraftKey(ctx, arg.key);
  Object.assign(arg, ctx.ui.state.paramInput?.[draftKey]);
  return controller.retry().then(() => forgetTyped(ctx, draftKey));
}

// Mensagens de validação, de falha e de sucesso das gravações em Ajustes.
function feedback(ctx) {
  const { state, controller } = ctx.settings;
  return [
    state.errors?.length > 0 && validationNotice('Corrija antes de salvar:', state.errors),
    state.failure && notice('error', state.failure.text, el('div', { class: 'row' },
      button(state.failure.reauth ? 'Reconectar e tentar de novo' : 'Tentar de novo', () => retry(ctx), { id: 'set-retry' }))),
    state.message && notice('success', state.message),
    state.status === 'saving' && el('p', { 'data-announce': true, class: 'soft' }, 'Salvando…'),
  ];
}

const loaded = (ctx) => ctx.records.state.loaded;
const waiting = (ctx) => [loadingOrFailure(ctx, 'Carregando seus dados…')];

// ---------- Planilha ----------

function restartPanel(ctx, turnCount) {
  const { app, ui } = ctx;
  const { restartPreset, restartTrash, restartAck } = ui.state;
  return el('div', { class: 'card' },
    el('h3', {}, 'Começar de novo'),
    notice('warning',
      `A planilha atual será arquivada: ela continua no seu Google Drive, mas o Pontual deixa de usá-la.${turnCount === null ? '' : ` Hoje ela tem ${turnCount} turnos.`}`),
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
        requestFocus('rs-open');
        ui.set({ restartOpen: false, restartAck: false });
        app.restart(restartPreset, { trash: restartTrash });
      }, { id: 'rs-confirm', disabled: !restartAck, class: 'btn-danger', 'aria-describedby': restartAck ? null : 'rs-why' }),
      button('Cancelar', () => {
        requestFocus('rs-open');
        ui.set({ restartOpen: false, restartAck: false });
      }, { id: 'rs-cancel' })),
    restartAck ? null : el('p', { class: 'hint', id: 'rs-why' }, 'Marque "Entendi…" para liberar o botão "Arquivar e criar nova".'));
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
    button(others ? 'Atualizar a lista' : 'Buscar outras planilhas', () => app.listSheets(), { id: 'others-search', disabled: busy }),
    busy ? el('p', { 'data-announce': true, class: 'soft' }, 'Buscando…') : null,
    others ? el('div', {},
      el('h4', {}, 'Em uso e disponíveis'),
      el('ul', { class: 'records' }, ...others.active.map((sheet) => el('li', { class: 'record' },
        el('strong', {}, sheetLabel(sheet)),
        sheet.id === state.sheet.id
          ? el('div', {}, el('span', { class: 'vale' }, '✓ em uso'))
          : el('div', { class: 'actions' },
            button('Usar esta', () => app.useSheet(sheet.id), { id: `use-${sheet.id}`, disabled: busy }),
            button('Arquivar', () => app.archiveSheet(sheet.id), { id: `arch-${sheet.id}`, disabled: busy }),
            el('a', { href: sheet.url, target: '_blank', rel: 'noopener', class: 'btn' }, 'Abrir no Google (abre em nova aba)'))))),
      el('h4', {}, 'Arquivadas'),
      others.archived.length === 0
        ? el('p', { class: 'soft' }, 'Nenhuma planilha arquivada.')
        : el('ul', { class: 'records' }, ...others.archived.map((sheet) => el('li', { class: 'record' },
          el('strong', {}, sheetLabel(sheet)),
          el('div', { class: 'actions' },
            button('Restaurar e usar', () => ctx.app.restoreSheet(sheet.id), { id: `restore-${sheet.id}`, disabled: busy }),
            el('a', { href: sheet.url, target: '_blank', rel: 'noopener', class: 'btn' }, 'Abrir no Google (abre em nova aba)')))))) : null);
}

// Reparar, trocar e recomeçar ficam recolhidos: usa-se pouco e assusta quem só quer abrir a planilha.
function sheetTab(ctx) {
  const { state, ui } = ctx;
  const records = ctx.records.state;
  // Sem a planilha lida não há contagem: dizer "0 turnos" seria falso.
  const turnCount = records.loaded ? records.records.length : null;
  return [
    el('div', { class: 'card' },
      el('h3', {}, 'Sua planilha'),
      el('p', {}, 'Seus registros ficam na planilha "Pontual — Registro de Horas", guardada no seu Google Drive.'),
      el('a', { href: state.sheet.url, id: 'sheet-open', target: '_blank', rel: 'noopener', class: 'btn' }, 'Abrir minha planilha no Google (abre em nova aba)')),
    el('details', {
      class: 'advanced', open: ui.state.advancedOpen === true,
      onToggle: (event) => ui.quiet({ advancedOpen: event.target.open }),
    },
    el('summary', { id: 'advanced-summary' }, 'Avançado: outras planilhas, reparar ou começar de novo'),
    othersPanel(ctx),
    el('div', { class: 'card' },
      el('h3', {}, 'Reparar planilha'),
      el('p', {}, 'Se alguém apagou uma aba da planilha, isto recria as abas e os cabeçalhos que faltam. Não apaga nem altera seus lançamentos e parâmetros.'),
      button('Reparar planilha', () => ctx.app.repair(), { id: 'sh-repair' })),
    ui.state.restartOpen
      ? restartPanel(ctx, turnCount)
      : el('div', { class: 'card' },
        el('h3', {}, 'Começar de novo'),
        el('p', {}, 'Escolheu o modelo errado ou quer zerar? A planilha atual é arquivada e o Pontual cria outra. Ela só vai para a lixeira se você pedir.'),
        button('Começar de novo…', () => {
          requestFocus(`rp-${ui.state.restartPreset}`);
          ui.set({ restartOpen: true });
        }, { id: 'rs-open' }))),
  ];
}

// ---------- Atividades ----------

function activitiesTab(ctx) {
  if (!loaded(ctx)) return waiting(ctx);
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
        el('div', { class: 'actions' }, ...(ctx.ui.state.activityOff === activity.name
          ? [
            el('span', { id: `ask-${activity.name}` }, `Desativar "${activity.name}"? Ela sai da lista de Hoje; os turnos lançados não mudam.`),
            button('Sim, desativar', () => {
              requestFocus(`act-${activity.name}`);
              ctx.ui.quiet({ activityOff: null });
              controller.setActivityActive({ name: activity.name, active: false });
            }, { id: `off-yes-${activity.name}`, disabled: busy, class: 'btn-danger' }),
            button('Não', () => { requestFocus(`act-${activity.name}`); ctx.ui.set({ activityOff: null }); },
              { id: `off-no-${activity.name}`, 'aria-describedby': `ask-${activity.name}` }),
          ]
          : [button(activity.active ? 'Desativar' : 'Ativar', () => {
            if (!activity.active) return controller.setActivityActive({ name: activity.name, active: true });
            requestFocus(`off-no-${activity.name}`);
            return ctx.ui.set({ activityOff: activity.name });
          }, { id: `act-${activity.name}`, disabled: busy, 'aria-label': `${activity.active ? 'Desativar' : 'Ativar'} ${activity.name}` })]))))),
    el('form', {
      novalidate: true,
      onSubmit: (event) => {
        event.preventDefault();
        const form = event.target.elements;
        controller.addActivity({ name: form.name.value, type: form.type.value });
      },
    }, el('fieldset', { disabled: busy },
      el('legend', {}, 'Nova atividade'),
      field('a-name', 'Nome', el('input', { id: 'a-name', name: 'name', type: 'text', maxlength: 60, ...(settings.errors?.length ? { 'aria-invalid': 'true', 'aria-describedby': 'f-errors' } : {}) })),
      field('a-type', 'Tipo', el('select', { id: 'a-type', name: 'type' }, ...ACTIVITY_TYPES.map((type) => el('option', { value: type }, typeLabel(type))))),
      el('button', { type: 'submit', id: 'a-add' }, 'Adicionar'))),
    el('p', { class: 'hint' }, 'O nome não pode ser trocado depois, porque os turnos já lançados usam o nome. Para "trocar", desative a atividade e crie outra.'),
  ];
}

// ---------- Turmas ----------

const blankClass = () => ({ original: null, name: '', course: '', unit: '', code: '' });
const sameClass = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
const CLOSED = { classDraft: null, classAsk: null, classRemove: null };

// A gravação repetida deu certo: fecha o formulário, a não ser que ele tenha mudado depois da falha.
function closeAfterRetry(ctx, { action, arg }) {
  const { failure, errors } = ctx.settings.state;
  const draft = ctx.ui.state.classDraft;
  if (failure || errors?.length || !draft) return;
  const changed = action === 'saveClass' && ['course', 'unit', 'code'].some((key) => String(draft[key]).trim() !== String(arg[key] ?? '').trim());
  // O que foi digitado depois fica na tela, agora como edição da turma que acabou de ser gravada.
  if (changed) { ctx.ui.set({ classDraft: { ...draft, original: arg.name || classNameFor(arg), from: null } }); return; }
  requestFocus('cls-new');
  ctx.ui.set(CLOSED);
}

function classesTab(ctx) {
  if (!loaded(ctx)) return waiting(ctx);
  const { controller, state: settings } = ctx.settings;
  const { ui } = ctx;
  const busy = settings.status === 'saving';
  const classes = ctx.records.state.classes;
  const { records } = ctx.records.state;
  // Sem rascunho o formulário fica fechado. Sem nenhuma turma, já abre em branco.
  const draft = ui.state.classDraft ?? (classes.length === 0 ? ui.quiet({ classDraft: blankClass() }).classDraft : null);
  const ask = ui.state.classAsk;
  const removing = ui.state.classRemove;
  const missing = unregisteredNotes(records, classes);
  const open = (next, opener) => {
    requestFocus('t-course');
    ui.set({ ...CLOSED, classDraft: { ...next, opener } });
  };
  const finish = (promise) => promise.then(() => {
    if (ctx.settings.state.failure || ctx.settings.state.errors?.length) return;
    requestFocus('cls-new');
    ui.set(CLOSED);
  });
  const text = (id, key, label) => field(id, label, el('input', {
    id, type: 'text', value: draft[key], maxlength: 80, autocomplete: 'off', onInput: (e) => { draft[key] = e.target.value; },
  }));

  const cancel = () => {
    // O foco volta ao botão que abriu o formulário.
    requestFocus(classes.length === 0 ? 't-course' : draft.opener ?? 'cls-new');
    ui.set(CLOSED);
  };
  const removal = () => {
    const name = draft.original;
    const used = countNote(records, name);
    return el('div', { class: 'actions' }, ...(removing === name
      ? [
        el('span', { id: 'cls-ask' }, `Remover "${name}" do cadastro? Os turnos continuam lançados${used
          ? ', mas as horas deles, inclusive de meses passados, passam para "Sem curso cadastrado" no relatório de sala'
          : ''}.`),
        button('Sim, remover', () => { ui.quiet({ classRemove: null }); finish(controller.removeClass({ name })); },
          { id: 'cls-yes', disabled: busy, class: 'btn-danger' }),
        button('Não', () => { requestFocus('cls-del'); ui.set({ classRemove: null }); }, { id: 'cls-no', 'aria-describedby': 'cls-ask' }),
      ]
      : [button('Remover do cadastro', () => { requestFocus('cls-no'); ui.set({ classRemove: name }); },
        { id: 'cls-del', disabled: busy })]));
  };
  const form = () => el('form', {
    novalidate: true,
    onSubmit: (event) => {
      event.preventDefault();
      // Salvar uma turma antiga, de nome digitado à mão, passa a usar o nome montado.
      const linked = draft.from ? findClass(classes, draft) : null;
      const input = { ...draft, name: linked?.name ?? classNameFor(draft) };
      // Cadastrar um nome solto é para ligar os turnos dele à turma: não há o que perguntar.
      if (input.from) { finish(controller.saveClass({ ...input, renameRecords: true })); return; }
      const renamed = input.original !== null && input.original.trim() !== input.name;
      const count = renamed ? countNote(records, input.original) : 0;
      if (count > 0) { requestFocus('t-ask-yes'); ui.set({ classAsk: { input, count } }); return; }
      finish(controller.saveClass(input));
    },
  }, el('fieldset', { disabled: busy },
    el('legend', {}, draft.original !== null ? `Editando "${draft.original}"` : draft.from ? `Cadastrando "${draft.from}"` : 'Nova turma'),
    draft.from ? el('p', { class: 'hint' }, 'Os turnos com esse nome passam a usar a turma.') : null,
    text('t-course', 'course', 'Curso'),
    text('t-unit', 'unit', 'Unidade curricular'),
    text('t-code', 'code', 'ID da turma (opcional)'),
    el('div', { class: 'row' },
      el('button', { type: 'submit', id: 't-save' }, draft.original === null ? 'Adicionar' : 'Salvar turma'),
      classes.length === 0 && !draft.from ? null : button('Cancelar', cancel, { id: 't-cancel' }))));

  const row = ({ cls }) => {
    const index = classes.indexOf(cls);
    const used = countNote(records, cls.name);
    const { unit, course } = classLabels(cls, classes);
    return el('li', { class: 'record class-row' },
      el('div', {},
        el('strong', {}, unit),
        el('div', { class: 'soft' }, `${course} · ${used} turno${used === 1 ? '' : 's'}`),
        // Nome antigo, digitado à mão: é o que está nos turnos.
        sameClass(cls.name, classNameFor(cls)) ? null : el('div', { class: 'soft' }, `Nos turnos: ${cls.name}`)),
      button('Editar', () => open({ original: cls.name, name: cls.name, course: cls.course, unit: cls.unit, code: cls.code }, `cls-edit-${index}`),
        { id: `cls-edit-${index}`, disabled: busy, 'aria-label': `Editar a turma ${cls.name}` }));
  };
  const group = (title, entries) => (entries.length
    ? [el('h3', { class: 'section-title' }, title), el('ul', { class: 'records' }, ...entries.map(row))]
    : []);
  const { recent, others } = classGroups(classes, records, ctx.today());

  return [
    ...feedback(ctx),
    el('p', { class: 'soft' }, 'Cada aula em sala é ligada a uma turma. O relatório de horas em sala soma por curso e unidade curricular.'),
    draft ? form() : button('Nova turma', () => open(blankClass(), 'cls-new'), { id: 'cls-new', disabled: busy, class: 'btn-primary' }),
    ask && notice('warning', `Trocar também o nome nos ${ask.count} turno${ask.count === 1 ? '' : 's'} que usam "${ask.input.original}"?`,
      el('p', { class: 'hint' }, 'Em "Só no cadastro", os turnos ficam com o nome antigo e saem da linha do curso no relatório de sala.'),
      el('div', { class: 'row' },
        button('Trocar nos turnos', () => finish(controller.saveClass({ ...ask.input, renameRecords: true })), { id: 't-ask-yes', disabled: busy }),
        button('Só no cadastro', () => finish(controller.saveClass({ ...ask.input, renameRecords: false })), { id: 't-ask-no', disabled: busy }),
        button('Cancelar', () => { requestFocus('t-course'); ui.set({ classAsk: null }); }, { id: 't-ask-cancel' }))),
    draft && draft.original !== null ? removal() : null,
    classes.length === 0 ? el('p', {}, 'Nenhuma turma cadastrada.') : null,
    ...group('Recentes', recent),
    ...group('Outras turmas', others),
    missing.length === 0 ? null : el('div', { class: 'card' },
      el('h3', {}, 'Lançadas sem cadastro'),
      el('ul', { class: 'records' }, ...missing.map((item, index) => el('li', { class: 'record' },
        el('strong', {}, item.name),
        el('div', { class: 'soft' }, `${item.count} turno${item.count === 1 ? '' : 's'} de sala`),
        el('div', { class: 'actions' }, button('Cadastrar', () => open({ ...blankClass(), from: item.name }, `cls-add-${index}`),
          { id: `cls-add-${index}`, disabled: busy, 'aria-label': `Cadastrar a turma ${item.name}` })))))),
  ];
}

// ---------- Parâmetros ----------

function paramCard(ctx, fieldDef, rows, today) {
  const { controller, state: settings } = ctx.settings;
  const current = paramsAt(rows, today)[fieldDef.key];
  const history = paramHistory(rows, fieldDef.key);
  const since = history.find((h) => h.date <= today);
  const { ui } = ctx;
  const draftKey = paramDraftKey(ctx, fieldDef.key);
  const typed = ui.state.paramInput?.[draftKey];
  const value = typed?.text ?? formatParam(fieldDef.kind, current);
  const control = fieldDef.kind === 'boolean'
    ? el('select', { id: `p-${fieldDef.key}`, name: 'value' },
      ...['Sim', 'Não'].map((label) => el('option', { value: label, selected: value === label }, label)))
    : el('input', { id: `p-${fieldDef.key}`, name: 'value', type: 'text', inputmode: 'decimal', value });

  // Recolhido numa linha com o valor de hoje; o que está aberto sobrevive ao redesenho.
  const summary = `${fieldDef.label}: ${since ? formatParam(fieldDef.kind, since.value) : 'sem valor'}`;
  const body = el('form', {
    novalidate: true,
    onInput: (event) => {
      const form = event.currentTarget.elements;
      ui.quiet({ paramInput: { ...ui.state.paramInput, [draftKey]: { text: form.value.value, date: form.date.value } } });
    },
    onSubmit: (event) => {
      event.preventDefault();
      const form = event.target.elements;
      controller.saveParam({ key: fieldDef.key, text: form.value.value, date: form.date.value })
        .then(() => forgetTyped(ctx, draftKey));
    },
  }, el('fieldset', { disabled: settings.status === 'saving' },
    el('legend', { class: 'sr-only' }, fieldDef.label),
    el('p', { class: 'soft' }, since ? `Hoje vale ${formatParam(fieldDef.kind, since.value)}, desde ${formatDate(since.date)}.` : 'Ainda sem valor definido (vale zero).'),
    field(`p-${fieldDef.key}`, 'Novo valor', control, fieldDef.help),
    field(`pd-${fieldDef.key}`, 'Começa a valer em', el('input', { id: `pd-${fieldDef.key}`, name: 'date', type: 'date', value: typed?.date ?? `${today.slice(0, 8)}01` }), 'Para valer o mês inteiro, deixe o dia 1.'),
    el('button', { type: 'submit', id: `ps-${fieldDef.key}` }, 'Salvar'),
    history.length > 0 ? el('details', {}, el('summary', { id: `hist-${fieldDef.key}` }, 'Histórico'),
      el('ul', {}, ...history.map((h) => el('li', {}, `${formatDate(h.date)}: ${formatParam(fieldDef.kind, h.value)}`)))) : null));

  return el('details', {
    class: 'param', open: ui.state.openParams?.[fieldDef.key] === true,
    onToggle: (event) => ui.quiet({ openParams: { ...ui.state.openParams, [fieldDef.key]: event.target.open } }),
  }, el('summary', { id: `pt-${fieldDef.key}` }, summary), body);
}

// Os horários preenchidos ao tocar num turno em Hoje.
function shiftTimesCard(ctx) {
  const { ui, settings } = ctx;
  const times = shiftTimes(ctx.records.state.report);
  const ids = SHIFTS.flatMap((shift, i) => [`st-${i}-start`, `st-${i}-end`]);
  const draft = ui.state.shiftDraft ?? {};
  const input = (id, label, value) => {
    const next = ids[ids.indexOf(id) + 1];
    const advance = next ? advanceOnComplete(next) : () => {};
    return field(id, label, el('input', {
      id, type: 'time', value: draft[id] ?? value,
      onInput: (e) => { ui.quiet({ shiftDraft: { ...ui.state.shiftDraft, [id]: e.target.value } }); advance(e); },
    }));
  };
  return el('details', {
    class: 'param', open: ui.state.openParams?.turnos === true,
    onToggle: (event) => ui.quiet({ openParams: { ...ui.state.openParams, turnos: event.target.open } }),
  }, el('summary', { id: 'pt-turnos' }, `Horários dos turnos: ${SHIFTS.map((s) => `${times[s][0]} a ${times[s][1]}`).join(', ')}`),
  el('form', {
    novalidate: true,
    onSubmit: (event) => {
      event.preventDefault();
      requestFocus('st-save');
      const typed = Object.fromEntries(SHIFTS.map((shift, i) => [shift,
        [document.getElementById(`st-${i}-start`).value, document.getElementById(`st-${i}-end`).value]]));
      settings.controller.saveShiftTimes(typed).then(() => {
        if (!settings.state.failure && !settings.state.errors?.length) ui.set({ shiftDraft: null });
      });
    },
  },
  el('fieldset', { disabled: settings.state.status === 'saving' },
    el('legend', { class: 'sr-only' }, 'Horários padrão dos turnos'),
    el('p', { class: 'hint' }, 'Ao tocar num turno em Hoje, estes horários são preenchidos. Deixe um turno em branco para voltar ao padrão.'),
    ...SHIFTS.map((shift, i) => el('div', { class: 'cols two' },
      input(`st-${i}-start`, `${shift}: entrada`, times[shift][0]),
      input(`st-${i}-end`, `${shift}: saída`, times[shift][1]))),
    el('button', { type: 'submit', id: 'st-save' }, 'Salvar horários'))));
}

function paramsTab(ctx) {
  if (!loaded(ctx)) return waiting(ctx);
  const today = ctx.today();
  const rows = ctx.records.state.params;
  return [
    ...feedback(ctx),
    el('p', { class: 'soft' }, 'Ao salvar, o valor novo passa a valer a partir da data escolhida; os dias anteriores continuam com o valor da época.'),
    shiftTimesCard(ctx),
    ...PARAM_FIELDS.map((fieldDef) => paramCard(ctx, fieldDef, rows, today)),
  ];
}

// ---------- Conversão de aula ----------

function conversionTab(ctx) {
  if (!loaded(ctx)) return waiting(ctx);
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
  const night = paramsAt(state.params, today).noiteMinutosHoraAula;

  return [
    ...feedback(ctx),
    el('p', { class: 'soft' }, 'Só vale para atividades de aula em sala. Duração fora da tabela é paga como foi. Durações no formato H:MM.'),
    night > 0 ? el('p', { class: 'hint' }, `No turno Noite vale a hora-aula de ${night} minutos (Ajustes > Parâmetros), no lugar desta tabela.`) : null,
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
      ...draft.map((row, index) => el('div', { class: 'cols conv-row' },
        field(`c-real-${index}`, 'Duração real', el('input', {
          id: `c-real-${index}`, type: 'text', value: row.real, placeholder: '5:20', onInput: (e) => { row.real = e.target.value; },
        })),
        field(`c-paid-${index}`, 'Paga como', el('input', {
          id: `c-paid-${index}`, type: 'text', value: row.paid, placeholder: '6:00', onInput: (e) => { row.paid = e.target.value; },
        })),
        button('✕', () => {
          requestFocus('c-add');
          ui.set({ conversionDraft: draft.filter((_, i) => i !== index) });
        }, { id: `c-remove-${index}`, 'aria-label': `Remover linha ${index + 1}` }))),
      button('Adicionar linha', () => {
        requestFocus(`c-real-${draft.length}`);
        ui.set({ conversionDraft: [...draft, { real: '', paid: '' }] });
      }, { id: 'c-add' }),
      field('c-date', 'Vale a partir de', el('input', {
        id: 'c-date', type: 'date', value: ui.state.conversionDate, onInput: (e) => ui.quiet({ conversionDate: e.target.value }),
      })),
      el('button', { type: 'submit', id: 'c-save' }, 'Salvar tabela'))),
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

// ---------- Conta ----------

const PERMISSIONS_URL = 'https://myaccount.google.com/connections';

function revokePanel(ctx) {
  const { state, app, ui } = ctx;
  const busy = state.accountBusy === true;
  if (!ui.state.revokeOpen) {
    return button('Remover acesso…', () => {
      requestFocus('v-ack');
      ui.set({ revokeOpen: true, revokeAck: false });
    }, { id: 'revoke-open' });
  }
  return el('div', {},
    state.accountError && notice('error', state.accountError),
    check('v-ack', ui.state.revokeAck, 'Entendi que o Pontual vai perder a permissão e que precisarei autorizar de novo para usar.',
      (value) => ui.set({ revokeAck: value })),
    el('div', { class: 'row' },
      button('Remover acesso', () => app.removeAccess(), {
        id: 'revoke-go', disabled: !ui.state.revokeAck || busy, class: 'btn-danger', 'aria-describedby': ui.state.revokeAck ? null : 'revoke-why',
      }),
      button('Cancelar', () => {
        requestFocus('revoke-open');
        app.clearAccountError();
        ui.set({ revokeOpen: false, revokeAck: false });
      }, { id: 'revoke-cancel', disabled: busy })),
    ui.state.revokeAck ? null : el('p', { class: 'hint', id: 'revoke-why' }, 'Marque "Entendi…" para liberar o botão "Remover acesso".'),
    busy ? el('p', { 'data-announce': true, class: 'soft' }, 'Removendo o acesso…') : null);
}

function accountTab(ctx) {
  const { app, ui } = ctx;
  const forget = ui.state.signOutForget === true;
  return [
    el('div', { class: 'card' },
      el('h3', {}, 'Sair deste aparelho'),
      el('p', {}, 'O Pontual esquece o acesso à sua conta nesta aba. Suas horas continuam na planilha do seu Google Drive.'),
      check('so-forget', forget, 'Computador compartilhado: esquecer também a planilha, o tema e o logo da folha neste navegador.',
        (value) => ui.set({ signOutForget: value })),
      ctx.records.controller.hasUnsaved() ? notice('warning', 'Há um turno digitado em Hoje que não foi salvo. Ao sair, ele é descartado.') : null,
      button('Sair', () => {
        if (forget) {
          ctx.theme.forget();
          ctx.logo.forget();
        }
        app.signOut({ forget });
      }, { id: 'so-out', class: 'btn-primary' }),
      el('p', { class: 'hint' }, 'A sua conta Google continua conectada neste navegador. Para sair dela, saia também no Google.')),
    el('div', { class: 'card' },
      el('h3', {}, 'Remover o acesso do Pontual'),
      el('p', {}, 'O Google tira a permissão do Pontual. A planilha continua no seu Drive e não é apagada. Para usar de novo, é só entrar e permitir outra vez.'),
      revokePanel(ctx),
      el('p', {}, el('a', { href: PERMISSIONS_URL, target: '_blank', rel: 'noopener', class: 'btn' }, 'Ver as permissões na sua conta Google (abre em nova aba)'))),
    el('p', {}, el('a', { href: 'privacy.html' }, 'Política de privacidade')),
  ];
}

const TABS = [
  { id: 'planilha', label: 'Planilha', view: sheetTab },
  { id: 'atividades', label: 'Atividades', view: activitiesTab },
  { id: 'turmas', label: 'Turmas', view: classesTab },
  { id: 'parametros', label: 'Parâmetros', view: paramsTab },
  { id: 'conversao', label: 'Conversão', view: conversionTab },
  { id: 'aparencia', label: 'Aparência', view: appearanceTab },
  { id: 'conta', label: 'Conta', view: accountTab },
];

export function settingsView(ctx) {
  return subTabs({
    id: 'ajustes',
    label: 'Ajustes',
    tabs: TABS.map(({ id, label }) => ({ id, label })),
    active: ctx.route.sub,
    onSelect: (sub, options) => ctx.navigate('ajustes', sub, options),
    content: TABS.find((tab) => tab.id === ctx.route.sub).view(ctx),
  });
}
