// Aba Hoje: formulário do turno e turnos do dia.
import { dayTotals, weekTotals, withPaidMinutes } from '../calc.js';
import { SHIFTS, formatDate, formatTime } from '../validate.js';
import { el } from './dom.js';
import { formatHours, paidText, typeLabel } from './format.js';
import { hrefFor } from './route.js';
import { notice } from './notice.js';

const button = (label, onClick, props = {}) => el('button', { type: 'button', onClick, ...props }, label);
const field = (id, label, control) => el('div', { class: 'field' }, el('label', { for: id }, label), control);
const option = (value, selected) => el('option', { value, selected: value === selected }, value);

function shiftChoice(draft, controller) {
  return el('fieldset', { class: 'seg' }, el('legend', {}, 'Turno'),
    ...SHIFTS.map((name) => el('label', {},
      el('input', {
        type: 'radio', name: 'shift', value: name, checked: draft.shift === name,
        onChange: () => controller.change('shift', name),
      }),
      el('span', {}, name))));
}

function form(state, controller) {
  const draft = controller.getDraft();
  const text = (id, label, type, name, props = {}) => field(id, label, el('input', {
    id, type, value: draft[name], onInput: (e) => controller.change(name, e.target.value), ...props,
  }));

  const names = state.activities.filter((a) => a.active).map((a) => a.name);
  if (draft.activity && !names.includes(draft.activity)) names.push(draft.activity);

  // Ao digitar a entrada, o turno sugerido é marcado sem redesenhar a tela.
  const start = text('f-start', 'Entrada', 'time', 'start', {
    onInput: (e) => {
      const { shift } = controller.change('start', e.target.value);
      document.querySelectorAll('input[name="shift"]').forEach((radio) => { radio.checked = radio.value === shift; });
    },
  });

  return el('form', { novalidate: true, onSubmit: (e) => { e.preventDefault(); controller.save(); } },
    el('fieldset', { disabled: state.status !== 'idle' },
      el('legend', {}, state.editingId ? 'Editar turno' : 'Novo turno'),
      field('f-date', 'Data', el('input', {
        id: 'f-date', type: 'date', value: draft.date, onChange: (e) => controller.changeDate(e.target.value),
      })),
      start,
      text('f-end', 'Saída', 'time', 'end'),
      shiftChoice(draft, controller),
      field('f-activity', 'Atividade', el('select', {
        id: 'f-activity', onChange: (e) => controller.change('activity', e.target.value),
      }, ...names.map((name) => option(name, draft.activity)))),
      text('f-note', 'Turma ou local (opcional)', 'text', 'note', { maxlength: 500 }),
      el('div', { class: 'row' },
        el('button', { type: 'submit', id: 'f-save' }, state.status === 'saving' ? 'Salvando…' : 'Salvar'),
        state.editingId
          ? button('Cancelar edição', () => controller.cancel())
          : button('Repetir último turno', () => controller.repeatLast(), { disabled: state.records.length === 0 }))));
}

function item(record, state, controller) {
  const busy = state.status !== 'idle';
  const label = `${record.shift}, ${formatTime(record.start)} a ${formatTime(record.end)}`;
  const actions = state.confirmingId === record.id
    ? [
      el('span', {}, `Excluir o registro de ${formatTime(record.start)} a ${formatTime(record.end)} (${record.activity})?`),
      button('Sim, excluir', () => controller.remove(record.id), { disabled: busy, class: 'btn-danger' }),
      button('Não', () => controller.askRemove(null), { disabled: busy }),
    ]
    : [
      button('Editar', () => controller.edit(record.id), { disabled: busy, 'aria-label': `Editar ${label}` }),
      button('Excluir', () => controller.askRemove(record.id), { disabled: busy, 'aria-label': `Excluir ${label}` }),
    ];
  return el('li', { class: 'record' },
    el('strong', {}, label),
    // O tipo (aula em sala ou outra atividade) só importa para quem tem atividades de aula.
    el('div', {}, [record.activity, state.activities.some((a) => a.type === 'Sala') ? typeLabel(record.type) : null, paidText(record)].filter(Boolean).join(' · ')),
    record.note && el('div', { class: 'soft' }, record.note),
    el('div', { class: 'actions' }, ...actions));
}

// "8 h" quando contam como foram trabalhadas; "6 h (5 h 20 min trabalhadas)" quando diferem.
const countedText = (counted, worked) => (Math.round(counted) === worked ? formatHours(counted) : `${formatHours(counted)} (${formatHours(worked)} trabalhadas)`);

export function todayView(ctx) {
  const state = ctx.records.state;
  const controller = ctx.records.controller;

  if (!state.loaded) {
    return [state.failure
      ? notice('error', state.failure.text, el('div', { class: 'row' },
        button(state.failure.reauth ? 'Reconectar e tentar de novo' : 'Tentar de novo', () => controller.retry())))
      : el('p', { role: 'status' }, 'Carregando seus registros…')];
  }

  const day = withPaidMinutes(state.records.filter((r) => r.date === state.date), state.params, state.conversion)
    .sort((a, b) => a.start - b.start);
  const total = dayTotals(state.records, state.params, state.conversion, state.date);
  const week = weekTotals(state.records, state.params, state.conversion, state.date);

  return [
    state.problems.length > 0
      && notice('warning', `Há linhas na aba Lançamentos que o app não consegue ler (linhas ${state.problems.join(', ')}). Veja as Conferências.`),
    !state.activities.some((a) => a.active)
      && notice('warning', 'Nenhuma atividade ativa. Cadastre uma em Ajustes > Atividades e volte aqui.'),
    form(state, controller),
    state.errors.length > 0
      && notice('error', 'Corrija antes de salvar:', el('ul', {}, ...state.errors.map((text) => el('li', {}, text)))),
    state.failure
      && notice('error', state.failure.text, el('div', { class: 'row' },
        button(state.failure.reauth ? 'Reconectar e tentar de novo' : 'Tentar de novo', () => controller.retry()))),
    ...state.warnings.map((text) => notice('warning', text)),
    state.message && notice('success', state.message),
    state.status === 'removing' && el('p', { role: 'status' }, 'Excluindo…'),
    el('h2', {}, `Turnos de ${formatDate(state.date)}`),
    day.length
      ? el('ul', { class: 'records' }, ...day.map((record) => item(record, state, controller)))
      : el('p', {}, 'Nenhum turno neste dia.'),
    day.length > 0 && el('p', {}, `Total do dia: ${countedText(total.paidMinutes, day.reduce((sum, r) => sum + (r.end - r.start), 0))}${total.vale ? ', com vale' : ''}.`),
    week.shifts > 0 && el('p', {}, `Semana de ${formatDate(week.from).slice(0, 5)} a ${formatDate(week.to).slice(0, 5)}: ${countedText(week.paidMinutes, week.workedMinutes)}.`),
    el('div', { class: 'row' },
      button('Atualizar da planilha', () => controller.load(), { disabled: state.status !== 'idle' }),
      el('a', { href: hrefFor('mes') }, 'Ver o mês')),
  ];
}
