// Sub-aba Período (em Hoje): formulário, prévia dia a dia e períodos já lançados.
import { advanceOnComplete } from './autoadvance.js';
import { classPicker } from './classpicker.js';
import { SHIFTS, defaultTimes, formatDate, isValidDate, parseTime, shiftTimes } from '../validate.js';
import { WEEKDAY_LABELS, describeSlot, periodBatches, periodTotals } from '../period.js';
import { el } from './dom.js';
import { classLabels } from './format.js';
import { formatHours } from './format.js';
import { loadingOrFailure, notice, validationNotice } from './notice.js';
import { requestFocus } from './tabs.js';

const button = (label, onClick, props = {}) => el('button', { type: 'button', onClick, ...props }, label);
const field = (id, label, control, help) => {
  if (help) control.setAttribute('aria-describedby', `${id}-help`);
  return el('div', { class: 'field' }, el('label', { for: id }, label), control, help ? el('span', { class: 'hint', id: `${id}-help` }, help) : null);
};

// De domingo a sábado, como o calendário.
const WEEK_ORDER = [0, 1, 2, 3, 4, 5, 6];

function newDraft(ctx) {
  const first = ctx.records.state.activities.find((a) => a.active);
  return {
    activity: first?.name ?? '', from: ctx.today(), to: ctx.today(), weekdays: [1, 2, 3, 4, 5],
    slots: [{ shift: SHIFTS[0], start: '', end: '' }], label: '', course: '', unit: '', code: '', adding: null,
  };
}

function feedback(ctx) {
  const { state, controller } = ctx.periods;
  return [
    state.errors?.length > 0 && validationNotice('Corrija antes de continuar:', state.errors),
    state.failure && notice('error', state.failure.text, el('div', { class: 'row' },
      button(state.failure.reauth ? 'Reconectar e tentar de novo' : 'Tentar de novo', () => controller.retry(ctx.ui.state.periodDraft), { id: 'pe-retry' }))),
    state.message && notice('success', state.message),
    state.status === 'working' && el('p', { 'data-announce': true, class: 'soft' }, 'Trabalhando na planilha…'),
  ];
}

function form(ctx, draft) {
  const { ui, periods } = ctx;
  const busy = periods.state.status === 'working';
  const names = ctx.records.state.activities.filter((a) => a.active).map((a) => a.name);
  const failed = periods.state.errors?.length > 0;
  const mark = (bad) => (failed && bad ? { 'aria-invalid': 'true' } : {});
  const badEnd = (slot) => parseTime(slot.end) === null || parseTime(slot.end) <= parseTime(slot.start);

  const isClass = () => ctx.records.state.activities.find((a) => a.name === draft.activity)?.type === 'Sala';
  const turma = classPicker({
    prefix: 'pe', target: draft, nameKey: 'label', classes: ctx.records.state.classes, records: ctx.records.state.records, today: ctx.today(),
    invalid: {
      'pe-turma': mark(!draft.adding && !draft.label),
      'pe-course': mark(Boolean(draft.adding) && !String(draft.course ?? '').trim()),
      'pe-unit': mark(Boolean(draft.adding) && !String(draft.unit ?? '').trim()),
    },
    hidden: !isClass(),
    set: (key, value) => { draft[key] = value; },
  });

  return el('form', { novalidate: true, onSubmit: (event) => { event.preventDefault(); periods.controller.preview(draft); } },
    el('fieldset', { disabled: busy },
      el('legend', {}, 'Novo período'),
      field('pe-activity', 'Atividade', el('select', {
        id: 'pe-activity', onChange: (e) => { draft.activity = e.target.value; turma.hidden = !isClass(); },
      }, ...names.map((name) => el('option', { value: name, selected: name === draft.activity }, name))),
      'Só aparecem as atividades ativas. Para criar uma nova, use Ajustes.'),
      turma,
      el('div', { class: 'cols two' },
        field('pe-from', 'De', el('input', { id: 'pe-from', type: 'date', ...mark(!isValidDate(draft.from)), value: draft.from, onInput: (e) => { draft.from = e.target.value; } })),
        field('pe-to', 'Até', el('input', { id: 'pe-to', type: 'date', ...mark(!isValidDate(draft.to) || draft.to < draft.from), value: draft.to, onInput: (e) => { draft.to = e.target.value; } }))),
      el('fieldset', { class: 'seg days' }, el('legend', {}, 'Dias da semana'),
        ...WEEK_ORDER.map((day) => el('label', {},
          el('input', {
            type: 'checkbox', id: `pe-day-${day}`, checked: draft.weekdays.includes(day),
            onChange: (e) => {
              draft.weekdays = e.target.checked ? [...draft.weekdays, day] : draft.weekdays.filter((d) => d !== day);
            },
          }),
          el('span', {}, WEEKDAY_LABELS[day])))),
      el('fieldset', { class: 'slots' }, el('legend', {}, 'Horários de cada dia'),
        ...draft.slots.map((slot, index) => el('div', { class: 'cols three' },
          field(`pe-shift-${index}`, 'Turno', el('select', {
            id: `pe-shift-${index}`,
            onChange: (e) => {
              slot.shift = e.target.value;
              const times = defaultTimes(slot.shift, slot, shiftTimes(ctx.records.state.report));
              if (!times) return;
              Object.assign(slot, times);
              document.getElementById(`pe-start-${index}`).value = times.start;
              document.getElementById(`pe-end-${index}`).value = times.end;
            },
          }, ...SHIFTS.map((name) => el('option', { value: name, selected: name === slot.shift }, name)))),
          field(`pe-start-${index}`, 'Entrada', el('input', { id: `pe-start-${index}`, type: 'time', ...mark(parseTime(slot.start) === null), value: slot.start, onInput: (e) => { slot.start = e.target.value; advanceOnComplete(`pe-end-${index}`)(e); } })),
          field(`pe-end-${index}`, 'Saída', el('input', { id: `pe-end-${index}`, type: 'time', ...mark(badEnd(slot)), value: slot.end, onInput: (e) => { slot.end = e.target.value; } })),
          draft.slots.length > 1
            ? button('Remover', () => {
              requestFocus('pe-add');
              ui.set({ periodDraft: { ...draft, slots: draft.slots.filter((_, i) => i !== index) } });
            }, { id: `pe-remove-${index}`, 'aria-label': `Remover horário ${index + 1}` })
            : null)),
        button('Adicionar horário', () => {
          requestFocus(`pe-shift-${draft.slots.length}`);
          ui.set({ periodDraft: { ...draft, slots: [...draft.slots, { shift: SHIFTS[1], start: '', end: '' }] } });
        }, { id: 'pe-add' })),
      el('button', { type: 'submit', id: 'pe-preview' }, 'Pré-visualizar')));
}

function dayItem(day, ctx, locked) {
  const { controller } = ctx.periods;
  const label = `${WEEKDAY_LABELS[day.weekday]} ${formatDate(day.date).slice(0, 5)}`;
  return el('li', { class: ['preview-day', !day.selected && 'off'].filter(Boolean).join(' ') },
    el('div', { class: 'check' },
      el('input', { type: 'checkbox', id: `pv-${day.date}`, checked: day.selected, disabled: locked, onChange: (e) => controller.toggleDay(day.date, e.target.checked) }),
      el('label', { for: `pv-${day.date}` }, label)),
    day.holiday ? el('span', { class: 'soft' }, `Feriado nacional: ${day.holiday}.`) : null,
    ...day.items.map((item) => el('div', { class: 'preview-item' },
      item.status === 'novo' ? `✓ ${describeSlot(item.slot)}` : null,
      item.status === 'conflito' ? `⚠ ${describeSlot(item.slot)}. ${item.reason} Será ignorado.` : null,
      item.status === 'ignorado' ? `${describeSlot(item.slot)} (dia desmarcado)` : null)));
}

function previewPanel(ctx) {
  const { state, controller } = ctx.periods;
  const { preview } = state;
  if (!preview) return [];
  const { plan } = preview;
  const records = ctx.records.state;
  const totals = periodTotals(plan.records, records.params, records.conversion, records.records);
  const busy = state.status === 'working';
  // Gravação sem resposta: os dias ficam como foram confirmados (ver toggleDay).
  const locked = state.failure?.action === 'confirm';

  return [el('div', { class: 'card' },
    el('h3', {}, 'Prévia do período'),
    el('p', { 'data-announce': true },
      `Serão criados ${totals.shifts} turnos, somando ${formatHours(totals.paidMinutes)}.${totals.valeDays > 0 ? ` Em ${totals.valeDays} desses dias você terá vale.` : ''}`),
    plan.conflicts > 0 ? notice('warning', plan.conflicts === 1 ? '1 horário já tem turno e será ignorado.' : `${plan.conflicts} horários já têm turno e serão ignorados.`) : null,
    ...plan.warnings.map((text) => notice('warning', text)),
    el('p', { class: 'hint' }, 'Feriados nacionais já vêm desmarcados. Feriados do estado e do município não são conhecidos: desmarque os dias sem aula.'),
    locked ? el('p', { class: 'hint' }, 'Para mudar os dias, primeiro toque em "Tentar de novo" ou em "Descartar prévia".') : null,
    el('ul', { class: 'preview-list' }, ...plan.days.map((day) => dayItem(day, ctx, locked))),
    el('div', { class: 'row' },
      button(`Lançar ${totals.shifts} turnos`, () => {
        requestFocus('pe-preview');
        controller.confirm(undefined, ctx.ui.state.periodDraft);
      }, { id: 'pe-confirm', disabled: busy || totals.shifts === 0, class: 'btn-primary', 'aria-describedby': totals.shifts === 0 ? 'pe-why' : null }),
      button('Descartar prévia', () => {
        requestFocus('pe-preview');
        controller.discardPreview();
      }, { id: 'pe-discard', disabled: busy })),
    totals.shifts === 0 ? el('p', { class: 'hint', id: 'pe-why' }, 'Não há turno para lançar: marque algum dia ou mude o período.') : null)];
}

// A turma do período pelo curso e unidade; sem cadastro, o que está anotado.
function batchNote(classes, note) {
  const cls = classes.find((c) => c.name === note);
  if (!cls) return note;
  const { unit, course } = classLabels(cls, classes);
  return `${unit} · ${course}`;
}

function batchesPanel(ctx) {
  const { state, controller } = ctx.periods;
  const batches = periodBatches(ctx.records.state.records);
  const busy = state.status === 'working';
  const go = (id, action) => () => {
    requestFocus(id);
    action();
  };
  return el('div', { class: 'card' },
    el('h3', { id: 'pe-batches', tabindex: '-1' }, 'Períodos lançados'),
    batches.length === 0
      ? el('p', { class: 'soft' }, 'Nenhum período lançado ainda.')
      : el('ul', { class: 'records' }, ...batches.map((batch) => el('li', { class: 'record' },
        el('strong', {}, `${batch.activity}: ${formatDate(batch.from)} a ${formatDate(batch.to)}`),
        el('div', {}, `${batch.count} turno${batch.count === 1 ? '' : 's'} · ${batch.slots.join(', ')}`),
        batch.note ? el('div', { class: 'soft' }, batchNote(ctx.records.state.classes, batch.note)) : null,
        state.confirmingBatch === batch.id
          ? el('div', { class: 'actions' },
            el('span', {}, `Excluir os ${batch.count} turnos deste período?`),
            // "Não" primeiro: o segundo toque de um toque duplo em "Excluir período" não apaga.
            button('Não', go(`pb-del-${batch.id}`, () => controller.askRemove(null)), { id: `pb-no-${batch.id}`, disabled: busy }),
            button('Sim, excluir', go('pe-batches', () => controller.removeBatch(batch.id)), { id: `pb-yes-${batch.id}`, disabled: busy, class: 'btn-danger' }))
          : el('div', { class: 'actions' },
            button('Excluir período', go(`pb-no-${batch.id}`, () => controller.askRemove(batch.id)), {
              id: `pb-del-${batch.id}`, disabled: busy, 'aria-label': `Excluir o período de ${batch.activity}, ${formatDate(batch.from)} a ${formatDate(batch.to)}`,
            }))))));
}

export function periodView(ctx) {
  if (!ctx.records.state.loaded) return [loadingOrFailure(ctx)];
  if (!ctx.ui.state.periodDraft) ctx.ui.quiet({ periodDraft: newDraft(ctx) });
  const draft = ctx.ui.state.periodDraft;
  const hasActivity = ctx.records.state.activities.some((a) => a.active);

  return [
    ...feedback(ctx),
    el('p', { class: 'soft' }, 'Cria de uma vez os turnos de uma atividade em um período, nos dias da semana e nos horários que você escolher.'),
    hasActivity
      ? form(ctx, draft)
      : notice('warning', 'Nenhuma atividade ativa. Cadastre uma em Ajustes antes de lançar um período.'),
    ...previewPanel(ctx),
    batchesPanel(ctx),
  ];
}
