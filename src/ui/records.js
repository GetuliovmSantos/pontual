// Aba Hoje: formulário do turno e turnos do dia.
import { dayTotals, weekTotals, withPaidMinutes } from '../calc.js';
import { SHIFTS, formatDate, formatTime, isValidDate, parseTime } from '../validate.js';
import { announcer } from './announce.js';
import { advanceOnComplete } from './autoadvance.js';
import { classPicker } from './classpicker.js';
import { el } from './dom.js';
import { formatHours, typeLabel } from './format.js';
import { shiftBody, shiftHeading } from './shiftinfo.js';
import { hrefFor } from './route.js';
import { loadingOrFailure, notice, validationNotice } from './notice.js';
import { requestFocus } from './tabs.js';

const button = (label, onClick, props = {}) => el('button', { type: 'button', onClick, ...props }, label);
const field = (id, label, control) => el('div', { class: 'field' }, el('label', { for: id }, label), control);
const option = (value, selected) => el('option', { value, selected: value === selected }, value);

function shiftChoice(draft, controller, dismiss) {
  return el('fieldset', { class: 'seg' }, el('legend', {}, 'Turno'),
    ...SHIFTS.map((name, index) => el('label', {},
      el('input', {
        type: 'radio', id: `f-shift-${index}`, name: 'shift', value: name, checked: draft.shift === name,
        // "click", e não "change": tocar no turno já marcado também preenche o horário.
        onClick: () => {
          dismiss();
          const { start, end } = controller.pickShift(name);
          document.getElementById('f-start').value = start;
          document.getElementById('f-end').value = end;
        },
      }),
      el('span', {}, name))));
}

// Com erro na tela, marca os campos que dá para apontar com certeza.
function invalidFields(state, draft) {
  if (state.errors.length === 0) return {};
  const start = parseTime(draft.start);
  const end = parseTime(draft.end);
  const wrong = {
    'f-date': !isValidDate(draft.date),
    'f-start': start === null,
    'f-end': end === null || (start !== null && end <= start),
    'f-activity': !draft.activity,
    'f-turma': !draft.adding && (!draft.note || /^Período \d/.test(draft.note)),
    'f-course': Boolean(draft.adding) && !String(draft.course ?? '').trim(),
    'f-unit': Boolean(draft.adding) && !String(draft.unit ?? '').trim(),
  };
  return Object.fromEntries(Object.entries(wrong).filter(([, bad]) => bad)
    .map(([id]) => [id, { 'aria-invalid': 'true', 'aria-describedby': 'f-errors' }]));
}

function form(state, controller, today) {
  const draft = controller.getDraft();
  const invalid = invalidFields(state, draft);
  const noLast = state.records.length === 0;
  // O aviso de "salvo" some quando a pessoa começa outro lançamento.
  const dismiss = () => { if (controller.dismissMessage()) document.querySelectorAll('.page .notice-success, .page .notice-info').forEach((node) => node.remove()); };
  const text = (id, label, type, name, props = {}) => field(id, label, el('input', {
    id, type, value: draft[name], onInput: (e) => { dismiss(); controller.change(name, e.target.value); }, ...invalid[id], ...props,
  }));
  const pending = controller.confirmFor();

  const names = state.activities.filter((a) => a.active).map((a) => a.name);
  if (draft.activity && !names.includes(draft.activity)) names.push(draft.activity);

  // Ao digitar a entrada, o turno sugerido é marcado sem redesenhar a tela.
  const toEnd = advanceOnComplete('f-end');
  const start = text('f-start', 'Entrada', 'time', 'start', {
    onInput: (e) => {
      dismiss();
      const { shift } = controller.change('start', e.target.value);
      document.querySelectorAll('input[name="shift"]').forEach((radio) => { radio.checked = radio.value === shift; });
      toEnd(e);
    },
  });
  const toActivity = advanceOnComplete('f-activity');

  // Aparece e some ao trocar a atividade, sem redesenhar a tela.
  const turma = classPicker({
    prefix: 'f', target: draft, nameKey: 'note', classes: state.classes, records: state.records, today, invalid, hidden: !controller.isClass(),
    set: (key, value) => { dismiss(); controller.change(key, value); },
  });

  return el('form', { novalidate: true, onSubmit: (e) => { e.preventDefault(); controller.save(); } },
    el('fieldset', { disabled: state.status !== 'idle' },
      el('legend', {}, state.editingId ? 'Editar turno' : 'Novo turno'),
      field('f-date', 'Data', el('input', {
        id: 'f-date', type: 'date', value: draft.date, onChange: (e) => controller.changeDate(e.target.value), ...invalid['f-date'],
      })),
      shiftChoice(draft, controller, dismiss),
      start,
      text('f-end', 'Saída', 'time', 'end', { onInput: (e) => { dismiss(); controller.change('end', e.target.value); toActivity(e); } }),
      field('f-activity', 'Atividade', el('select', {
        id: 'f-activity', onChange: (e) => { controller.change('activity', e.target.value); turma.hidden = !controller.isClass(); }, ...invalid['f-activity'],
      }, ...names.map((name) => option(name, draft.activity)))),
      turma,
      el('div', { class: 'row' },
        el('button', { type: 'submit', id: 'f-save' }, state.status === 'saving' ? 'Salvando…' : pending ? 'Confirmar e salvar' : 'Salvar'),
        // O mesmo id nos dois: depois de cancelar, o foco fica no botão que entra no lugar.
        state.editingId
          ? button('Cancelar edição', () => controller.cancel(), { id: 'f-second' })
          : button('Repetir último turno', () => controller.repeatLast(), {
            id: 'f-second', disabled: noLast, 'aria-describedby': noLast ? 'f-second-why' : null,
          }),
        !state.editingId && !controller.isToday()
          ? button('Voltar para hoje', () => { requestFocus('day-title'); controller.goToday(); }, { id: 'f-today', disabled: state.status !== 'idle' })
          : null),
      !state.editingId && noLast ? el('p', { class: 'hint', id: 'f-second-why' }, '"Repetir último turno" funciona depois do primeiro lançamento.') : null));
}

function item(record, state, controller) {
  const busy = state.status !== 'idle';
  const label = `${record.shift}, ${formatTime(record.start)} a ${formatTime(record.end)}`;
  // Os botões trocam de lugar: o foco acompanha o que entra.
  const go = (id, action) => () => {
    requestFocus(id);
    action();
  };
  const question = `ask-${record.id}`;
  const actions = state.confirmingId === record.id
    ? [
      el('span', { id: question }, `Excluir o registro de ${formatTime(record.start)} a ${formatTime(record.end)} (${record.activity})?`),
      button('Sim, excluir', go('day-title', () => controller.remove(record.id)), { id: `yes-${record.id}`, disabled: busy, class: 'btn-danger' }),
      button('Não', go(`del-${record.id}`, () => controller.askRemove(null)), { id: `no-${record.id}`, disabled: busy, 'aria-describedby': question }),
    ]
    : [
      button('Editar', () => controller.edit(record.id), { id: `edit-${record.id}`, disabled: busy, 'aria-label': `Editar ${label}` }),
      button('Excluir', go(`no-${record.id}`, () => controller.askRemove(record.id)), { id: `del-${record.id}`, disabled: busy, 'aria-label': `Excluir ${label}` }),
    ];
  return el('li', { class: 'record' },
    el('strong', {}, shiftHeading({ ...record, when: `${formatTime(record.start)} a ${formatTime(record.end)}` })),
    // O tipo (aula em sala ou outra atividade) só importa para quem tem atividades de aula e turno sem turma.
    ...shiftBody(record, state.classes ?? [], state.activities.some((a) => a.type === 'Sala') ? typeLabel(record.type) : null),
    el('div', { class: 'actions' }, ...actions));
}

// "8 h" quando contam como foram trabalhadas; "6 h (5 h 20 min trabalhadas)" quando diferem.
const countedText = (counted, worked) => (Math.round(counted) === worked ? formatHours(counted) : `${formatHours(counted)} (${formatHours(worked)} trabalhadas)`);

export function todayView(ctx) {
  const state = ctx.records.state;
  const controller = ctx.records.controller;

  if (!state.loaded) return [loadingOrFailure(ctx)];

  const day = withPaidMinutes(state.records.filter((r) => r.date === state.date), state.params, state.conversion)
    .sort((a, b) => a.start - b.start);
  const total = dayTotals(state.records, state.params, state.conversion, state.date);
  const week = weekTotals(state.records, state.params, state.conversion, state.date);

  return [
    state.problems.length > 0
      && notice('warning', `Há linhas na aba Lançamentos que o app não consegue ler (linhas ${state.problems.join(', ')}). Veja as Conferências.`),
    !state.activities.some((a) => a.active)
      && notice('warning', 'Nenhuma atividade ativa. Cadastre uma em Ajustes > Atividades e volte aqui.'),
    // O total de hoje e da semana ficam acima do formulário: de relance, sem rolar.
    el('p', { class: 'today-line' },
      el('strong', {}, state.date === ctx.today() ? 'Hoje' : formatDate(state.date).slice(0, 5)), `: ${formatHours(total.paidMinutes)} · `,
      el('strong', {}, 'Semana'), `: ${formatHours(week.paidMinutes)}`),
    form(state, controller, ctx.today()),
    controller.confirmFor() && notice('warning', 'Confira antes de salvar:', el('ul', {}, ...controller.confirmFor().items.map((text) => el('li', {}, text))),
      el('p', { class: 'hint' }, 'Se estiver certo, toque em "Confirmar e salvar". Para corrigir, mude o campo.')),
    state.errors.length > 0 && validationNotice('Corrija antes de salvar:', state.errors),
    state.failure
      && notice('error', state.failure.text, el('div', { class: 'row' },
        button(state.failure.reauth ? 'Reconectar e tentar de novo' : 'Tentar de novo', () => controller.retry(), { id: 'rec-retry' }))),
    ...state.warnings.map((text) => notice('warning', text)),
    state.message && notice(state.message === state.infoMessage ? 'info' : 'success', state.message, state.undo
      ? el('div', { class: 'row' }, button('Desfazer', () => { requestFocus('day-title'); controller.undoRemove(); }, { id: 'rec-undo', disabled: state.status !== 'idle' }))
      : null),
    state.classPending && notice('warning', `A turma "${state.classPending.name}" não foi cadastrada (o turno está salvo). ${state.classPending.error}`,
      el('div', { class: 'row' },
        button('Tentar cadastrar de novo', () => { requestFocus('day-title'); controller.retryClass(); }, { id: 'rec-class-retry', disabled: state.status !== 'idle' }),
        button('Agora não', () => { requestFocus('day-title'); controller.skipClass(); }, { id: 'rec-class-skip' }))),
    state.renameAsk && notice('warning', `Trocar também o nome nos outros ${state.renameAsk.count} turno${state.renameAsk.count === 1 ? '' : 's'} que tinham "${state.renameAsk.from}"?`,
      el('div', { class: 'row' },
        button('Trocar nos outros turnos', () => { requestFocus('day-title'); controller.renameNotes(); }, { id: 'rec-rename-yes', disabled: state.status !== 'idle' }),
        button('Só neste turno', () => { requestFocus('day-title'); controller.dismissRename(); }, { id: 'rec-rename-no' }))),
    state.status === 'removing' && el('p', { 'data-announce': true }, 'Excluindo…'),
    el('h3', { class: 'section-title', id: 'day-title', tabindex: '-1' }, `Turnos de ${formatDate(state.date)}`),
    day.length
      ? el('ul', { class: 'records' }, ...day.map((record) => item(record, state, controller)))
      : el('p', {}, 'Nenhum turno neste dia.'),
    day.length > 0 && el('p', {}, `Total do dia: ${countedText(total.paidMinutes, day.reduce((sum, r) => sum + (r.end - r.start), 0))}${total.vale ? ', com vale' : ''}.`),
    week.shifts > 0 && el('p', {}, `Semana de ${formatDate(week.from).slice(0, 5)} a ${formatDate(week.to).slice(0, 5)}: ${countedText(week.paidMinutes, week.workedMinutes)}.`),
    el('div', { class: 'row' },
      button('Atualizar da planilha', () => controller.load().then((ok) => { if (ok) announcer.say('Atualizado.'); }),
        { id: 'rec-reload', disabled: state.status !== 'idle' }),
      el('a', { href: hrefFor('mes'), id: 'see-month', class: 'btn' }, 'Ver o mês')),
  ];
}
