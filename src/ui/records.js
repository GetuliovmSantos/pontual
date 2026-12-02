// Tela do dia: formulário e lista de turnos.
import { SHIFTS, formatDate, formatTime } from '../validate.js';
import { dayTotals, withPaidMinutes } from '../calc.js';
import { el } from './dom.js';
import { formatHours } from './format.js';
import { summaryView } from './summary.js';

const button = (label, onClick, props = {}) => el('button', { type: 'button', onClick, ...props }, label);
const field = (id, label, control) => el('div', { class: 'field' }, el('label', { for: id }, label), control);
const option = (value, selected, label = value) => el('option', { value, selected: value === selected }, label);
const list = (items, props) => items.length > 0 && el('ul', props, ...items.map((item) => el('li', {}, item)));

function form(state, records) {
  const draft = records.getDraft();
  const input = (id, label, type, name, props = {}) => field(id, label, el('input', {
    id, type, value: draft[name], onInput: (e) => records.change(name, e.target.value), ...props,
  }));

  const shift = el('select', { id: 'f-shift', onChange: (e) => records.change('shift', e.target.value) },
    ...SHIFTS.map((s) => option(s, draft.shift)));

  const names = state.activities.filter((a) => a.active).map((a) => a.name);
  if (draft.activity && !names.includes(draft.activity)) names.push(draft.activity);
  const activity = el('select', { id: 'f-activity', onChange: (e) => records.change('activity', e.target.value) },
    ...names.map((name) => option(name, draft.activity)));

  const start = input('f-start', 'Entrada', 'time', 'start', {
    onInput: (e) => { shift.value = records.change('start', e.target.value).shift; },
  });

  return el('form', {
    novalidate: true,
    onSubmit: (e) => { e.preventDefault(); records.save(); },
  }, el('fieldset', { disabled: state.status !== 'idle' },
    el('legend', {}, state.editingId ? 'Editar turno' : 'Novo turno'),
    input('f-date', 'Data', 'date', 'date'),
    start,
    input('f-end', 'Saída', 'time', 'end'),
    field('f-shift', 'Turno', shift),
    field('f-activity', 'Atividade', activity),
    input('f-note', 'Observação (opcional)', 'text', 'note', { maxlength: 500 }),
    el('button', { type: 'submit', id: 'f-save' }, state.status === 'saving' ? 'Salvando…' : 'Salvar'),
    state.editingId && button('Cancelar edição', () => records.cancel()),
  ));
}

function item(record, state, records) {
  const busy = state.status !== 'idle';
  const label = `${record.shift}, ${formatTime(record.start)} a ${formatTime(record.end)}`;
  const actions = state.confirmingId === record.id
    ? [
      el('span', {}, 'Excluir este turno?'),
      button('Sim, excluir', () => records.remove(record.id), { disabled: busy }),
      button('Não', () => records.askRemove(null), { disabled: busy }),
    ]
    : [
      button('Editar', () => records.edit(record.id), { disabled: busy, 'aria-label': `Editar ${label}` }),
      button('Excluir', () => records.askRemove(record.id), { disabled: busy, 'aria-label': `Excluir ${label}` }),
    ];
  return el('li', { class: 'record' },
    el('strong', {}, label),
    el('div', {}, `${record.activity} · ${record.type || 'sem tipo'} · pagas: ${formatHours(record.paid)}`),
    record.note && el('div', {}, record.note),
    el('div', { class: 'actions' }, ...actions));
}

export function recordsView(state, records) {
  const failure = state.failure && el('div', { class: 'error', role: 'alert' },
    el('p', {}, state.failure.text),
    button(state.failure.reauth ? 'Reconectar e tentar de novo' : 'Tentar de novo', () => records.retry()));

  if (!state.loaded) {
    return [failure || el('p', { role: 'status' }, 'Carregando seus registros…')];
  }

  const day = withPaidMinutes(state.records.filter((r) => r.date === state.date), state.params, state.conversion)
    .sort((a, b) => a.start - b.start);
  const dayTotal = dayTotals(state.records, state.params, state.conversion, state.date);

  return [
    field('f-day', 'Dia exibido', el('input', {
      id: 'f-day', type: 'date', value: state.date, disabled: state.status !== 'idle',
      onChange: (e) => records.setDate(e.target.value),
    })),
    state.problems.length > 0 && el('p', { class: 'warning' },
      `Há linhas na aba Lançamentos que o app não conseguiu ler (linhas ${state.problems.join(', ')}).`),
    !state.activities.some((a) => a.active) && el('p', { class: 'warning' },
      'Nenhuma atividade ativa: cadastre uma na aba Atividades da planilha e recarregue.'),
    form(state, records),
    list(state.errors, { class: 'error', role: 'alert' }),
    failure,
    list(state.warnings, { class: 'warning', role: 'status' }),
    state.message && el('p', { role: 'status' }, state.message),
    state.status === 'removing' && el('p', { role: 'status' }, 'Excluindo…'),
    el('h2', {}, `Turnos de ${formatDate(state.date)}`),
    day.length
      ? el('ul', { class: 'records' }, ...day.map((record) => item(record, state, records)))
      : el('p', {}, 'Nenhum turno neste dia.'),
    day.length > 0 && el('p', {}, `Total do dia: ${formatHours(dayTotal.paidMinutes)} pagas${dayTotal.vale ? ', com vale' : ''}.`),
    ...summaryView(state),
    button('Atualizar da planilha', () => records.load(), { disabled: state.status !== 'idle' }),
  ];
}
