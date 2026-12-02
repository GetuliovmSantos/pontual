// Aba Mês: navegador de mês, resumo e as visões Lista, Grade e Conferências.
import { monthDays, shiftCompetence } from '../calc.js';
import { SHIFTS, formatDate, formatTime } from '../validate.js';
import { checkItems, checksView } from './checks.js';
import { el } from './dom.js';
import { formatHours, paidText } from './format.js';
import { hrefFor } from './route.js';
import { summaryView } from './summary.js';
import { subTabs } from './tabs.js';

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const button = (label, onClick, props = {}) => el('button', { type: 'button', onClick, ...props }, label);

const monthLabel = (competence) => {
  const [year, month] = competence.split('-').map(Number);
  const label = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, 1)));
  return label.charAt(0).toUpperCase() + label.slice(1);
};

const dayLabel = (day) => `${WEEKDAYS[day.weekday]} ${formatDate(day.date).slice(0, 5)}`;
const shiftText = (r) => `${r.shift} ${formatTime(r.start)} a ${formatTime(r.end)} · ${r.activity}${r.note ? ` (${r.note})` : ''} · ${paidText(r)}`;
const valeMark = () => el('span', { class: 'vale' }, '✓ vale');

function dayRow(day, ctx) {
  return el('li', {
    class: ['day', day.weekend && 'weekend', day.date === ctx.today() && 'today'].filter(Boolean).join(' '),
  },
  el('strong', {}, dayLabel(day)),
  day.shifts.length
    ? el('div', { class: 'shifts' }, ...day.shifts.map((r) => el('div', {}, shiftText(r))))
    : el('span', { class: 'none' }, 'Sem turnos'),
  el('div', { class: 'total' },
    day.shifts.length ? el('div', {}, formatHours(day.paidMinutes)) : null,
    day.vale ? valeMark() : null,
    button('Abrir dia', () => ctx.openDay(day.date), { 'aria-label': `Abrir ${dayLabel(day)}` })));
}

// Soma de cada semana (segunda a domingo), só com os dias deste mês.
function weekRow(group) {
  const short = (day) => formatDate(day.date).slice(0, 5);
  const total = group.reduce((sum, day) => sum + day.paidMinutes, 0);
  return el('li', { class: 'week-total' }, `Semana de ${short(group[0])} a ${short(group.at(-1))}: ${formatHours(total)}`);
}

function listView(days, ctx) {
  const items = [];
  let group = [];
  const closeWeek = () => {
    if (group.some((day) => day.shifts.length)) items.push(weekRow(group));
    group = [];
  };
  for (const day of days) {
    items.push(dayRow(day, ctx));
    group.push(day);
    if (day.weekday === 0) closeWeek();
  }
  closeWeek();
  return [el('ul', { class: 'day-list' }, ...items)];
}

function gridView(days, ctx) {
  const cell = (day, name) => el('td', {}, ...day.byShift[name].map((r) => el('div', {},
    `${formatTime(r.start)} a ${formatTime(r.end)} · ${r.activity}${r.note ? ` (${r.note})` : ''} · ${paidText(r)}`)));
  return [el('div', { class: 'grid-wrap' }, el('table', { class: 'grid' },
    el('caption', { class: 'soft' }, 'Turnos de cada dia, por período.'),
    el('thead', {}, el('tr', {}, ...['Dia', ...SHIFTS, 'Total', ...(days.some((d) => d.vale) ? ['Vale'] : []), 'Ações'].map((h) => el('th', { scope: 'col' }, h)))),
    el('tbody', {}, ...days.map((day) => el('tr', {
      class: [day.weekend && 'weekend', day.date === ctx.today() && 'today'].filter(Boolean).join(' '),
    },
    el('th', { scope: 'row' }, dayLabel(day)),
    ...SHIFTS.map((name) => cell(day, name)),
    el('td', { class: 'num' }, day.shifts.length ? formatHours(day.paidMinutes) : ''),
    ...(days.some((d) => d.vale) ? [el('td', {}, day.vale ? valeMark() : '')] : []),
    el('td', {}, button('Abrir', () => ctx.openDay(day.date), { 'aria-label': `Abrir ${dayLabel(day)}` })))))))];
}

export function monthView(ctx) {
  const state = ctx.records.state;
  const controller = ctx.records.controller;
  if (!state.loaded) return [el('p', { role: 'status' }, 'Carregando seus registros…')];

  const current = ctx.today().slice(0, 7);
  const days = monthDays(state.records, state.params, state.conversion, state.month);
  const items = checkItems(state);
  const busy = state.status !== 'idle';

  const content = {
    lista: () => listView(days, ctx),
    grade: () => gridView(days, ctx),
    conferencias: () => checksView(items),
  }[ctx.route.sub]();

  return [
    el('div', { class: 'month-nav' },
      button('‹ Anterior', () => controller.setMonth(shiftCompetence(state.month, -1)), { 'aria-label': 'Mês anterior' }),
      el('strong', { role: 'status' }, monthLabel(state.month)),
      button('Próximo ›', () => controller.setMonth(shiftCompetence(state.month, 1)), { 'aria-label': 'Próximo mês' })),
    state.month === current ? null : button('Voltar para este mês', () => controller.setMonth(current)),
    ...summaryView(state),
    ...subTabs({
      id: 'mes',
      label: 'Visões do mês',
      tabs: [
        { id: 'lista', label: 'Lista' },
        { id: 'grade', label: 'Grade' },
        { id: 'conferencias', label: items.length ? `Conferências (${items.length})` : 'Conferências' },
      ],
      active: ctx.route.sub,
      onSelect: (sub) => ctx.navigate('mes', sub),
      content,
    }),
    busy ? el('p', { role: 'status', class: 'soft' }, 'Atualizando…') : null,
    el('a', { href: hrefFor('hoje') }, 'Lançar um turno'),
  ];
}
