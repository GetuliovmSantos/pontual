// Sub-aba Período (em Hoje): formulário, prévia dia a dia e períodos já lançados.
import { SHIFTS, formatDate } from '../validate.js';
import { WEEKDAY_LABELS, describeSlot, periodBatches, periodTotals } from '../period.js';
import { el } from './dom.js';
import { formatHours } from './format.js';
import { notice } from './notice.js';

const button = (label, onClick, props = {}) => el('button', { type: 'button', onClick, ...props }, label);
const field = (id, label, control, help) => el('div', { class: 'field' },
  el('label', { for: id }, label), control, help ? el('span', { class: 'hint' }, help) : null);

// De segunda a domingo, como a pessoa pensa na semana.
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

function newDraft(ctx) {
  const first = ctx.records.state.activities.find((a) => a.active);
  return {
    activity: first?.name ?? '', from: ctx.today(), to: ctx.today(), weekdays: [1, 2, 3, 4, 5],
    slots: [{ shift: SHIFTS[0], start: '', end: '' }], label: '',
  };
}

function feedback(ctx) {
  const { state, controller } = ctx.periods;
  return [
    state.errors?.length > 0 && notice('error', 'Corrija antes de continuar:', el('ul', {}, ...state.errors.map((text) => el('li', {}, text)))),
    state.failure && notice('error', state.failure.text, el('div', { class: 'row' },
      button(state.failure.reauth ? 'Reconectar e tentar de novo' : 'Tentar de novo', () => controller.retry()))),
    state.message && notice('success', state.message),
    state.status === 'working' && el('p', { role: 'status', class: 'soft' }, 'Trabalhando na planilha…'),
  ];
}

function form(ctx, draft) {
  const { ui, periods } = ctx;
  const busy = periods.state.status === 'working';
  const names = ctx.records.state.activities.filter((a) => a.active).map((a) => a.name);

  return el('form', { novalidate: true, onSubmit: (event) => { event.preventDefault(); periods.controller.preview(draft); } },
    el('fieldset', { disabled: busy },
      el('legend', {}, 'Novo período'),
      field('pe-activity', 'Atividade', el('select', {
        id: 'pe-activity', onChange: (e) => { draft.activity = e.target.value; },
      }, ...names.map((name) => el('option', { value: name, selected: name === draft.activity }, name))),
      'Só aparecem as atividades ativas. Para criar uma nova, use Ajustes.'),
      field('pe-label', 'Turma ou local (opcional)', el('input', {
        id: 'pe-label', type: 'text', value: draft.label ?? '', maxlength: 500, onInput: (e) => { draft.label = e.target.value; },
      }), 'Aparece em cada turno criado, no Mês. Se deixar em branco, vai a referência do período.'),
      el('div', { class: 'row' },
        field('pe-from', 'De', el('input', { id: 'pe-from', type: 'date', value: draft.from, onInput: (e) => { draft.from = e.target.value; } })),
        field('pe-to', 'Até', el('input', { id: 'pe-to', type: 'date', value: draft.to, onInput: (e) => { draft.to = e.target.value; } }))),
      el('fieldset', {}, el('legend', {}, 'Dias da semana'),
        el('div', { class: 'row' }, ...WEEK_ORDER.map((day) => el('div', { class: 'check' },
          el('input', {
            type: 'checkbox', id: `pe-day-${day}`, checked: draft.weekdays.includes(day),
            onChange: (e) => {
              draft.weekdays = e.target.checked ? [...draft.weekdays, day] : draft.weekdays.filter((d) => d !== day);
            },
          }),
          el('label', { for: `pe-day-${day}` }, WEEKDAY_LABELS[day]))))),
      el('fieldset', {}, el('legend', {}, 'Horários de cada dia'),
        ...draft.slots.map((slot, index) => el('div', { class: 'row' },
          field(`pe-shift-${index}`, 'Turno', el('select', {
            id: `pe-shift-${index}`, onChange: (e) => { slot.shift = e.target.value; },
          }, ...SHIFTS.map((name) => el('option', { value: name, selected: name === slot.shift }, name)))),
          field(`pe-start-${index}`, 'Entrada', el('input', { id: `pe-start-${index}`, type: 'time', value: slot.start, onInput: (e) => { slot.start = e.target.value; } })),
          field(`pe-end-${index}`, 'Saída', el('input', { id: `pe-end-${index}`, type: 'time', value: slot.end, onInput: (e) => { slot.end = e.target.value; } })),
          draft.slots.length > 1
            ? button('Remover', () => ui.set({ periodDraft: { ...draft, slots: draft.slots.filter((_, i) => i !== index) } }),
              { 'aria-label': `Remover horário ${index + 1}` })
            : null)),
        button('Adicionar horário', () => ui.set({ periodDraft: { ...draft, slots: [...draft.slots, { shift: SHIFTS[1], start: '', end: '' }] } }))),
      el('button', { type: 'submit' }, 'Pré-visualizar')));
}

function dayItem(day, ctx) {
  const { controller } = ctx.periods;
  const label = `${WEEKDAY_LABELS[day.weekday]} ${formatDate(day.date).slice(0, 5)}`;
  return el('li', { class: ['preview-day', !day.selected && 'off'].filter(Boolean).join(' ') },
    el('div', { class: 'check' },
      el('input', { type: 'checkbox', id: `pv-${day.date}`, checked: day.selected, onChange: (e) => controller.toggleDay(day.date, e.target.checked) }),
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

  return [el('div', { class: 'card' },
    el('h3', {}, 'Prévia do período'),
    el('p', { role: 'status' },
      `Serão criados ${totals.shifts} turnos, somando ${formatHours(totals.paidMinutes)}.${totals.valeDays > 0 ? ` Em ${totals.valeDays} desses dias você terá vale.` : ''}`),
    plan.conflicts > 0 ? notice('warning', `${plan.conflicts} horários já têm turno e serão ignorados.`) : null,
    ...plan.warnings.map((text) => notice('warning', text)),
    el('p', { class: 'hint' }, 'Feriados nacionais já vêm desmarcados. Feriados do estado e do município não são conhecidos: desmarque os dias sem aula.'),
    el('ul', { class: 'preview-list' }, ...plan.days.map((day) => dayItem(day, ctx))),
    el('div', { class: 'row' },
      button(`Lançar ${totals.shifts} turnos`, () => controller.confirm(), { disabled: busy || totals.shifts === 0, class: 'btn-primary' }),
      button('Descartar prévia', () => controller.discardPreview(), { disabled: busy })))];
}

function batchesPanel(ctx) {
  const { state, controller } = ctx.periods;
  const batches = periodBatches(ctx.records.state.records);
  const busy = state.status === 'working';
  return el('div', { class: 'card' },
    el('h3', {}, 'Períodos lançados'),
    batches.length === 0
      ? el('p', { class: 'soft' }, 'Nenhum período lançado ainda.')
      : el('ul', { class: 'records' }, ...batches.map((batch) => el('li', { class: 'record' },
        el('strong', {}, `${batch.activity}: ${formatDate(batch.from)} a ${formatDate(batch.to)}`),
        el('div', {}, `${batch.count} turnos`),
        state.confirmingBatch === batch.id
          ? el('div', { class: 'actions' },
            el('span', {}, `Excluir os ${batch.count} turnos deste período?`),
            button('Sim, excluir', () => controller.removeBatch(batch.id), { disabled: busy, class: 'btn-danger' }),
            button('Não', () => controller.askRemove(null), { disabled: busy }))
          : el('div', { class: 'actions' },
            button('Excluir período', () => controller.askRemove(batch.id), {
              disabled: busy, 'aria-label': `Excluir o período de ${batch.activity}, ${formatDate(batch.from)} a ${formatDate(batch.to)}`,
            }))))));
}

export function periodView(ctx) {
  if (!ctx.records.state.loaded) return [el('p', { role: 'status' }, 'Carregando seus registros…')];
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
