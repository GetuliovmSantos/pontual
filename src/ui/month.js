// Aba Mês: navegador de mês, faixa de resumo e as visões Calendário, Lista, Grade e Conferências.
import { monthDays, monthStats, shiftCompetence } from '../calc.js';
import { SHIFTS, formatDate, formatTime } from '../validate.js';
import { calendarView, dayPanel, defaultDay } from './calendar.js';
import { checkItems, checksView } from './checks.js';
import { el } from './dom.js';
import { formatHours, paidText } from './format.js';
import { hrefFor } from './route.js';
import { summaryStrip } from './summary.js';
import { subTabs } from './tabs.js';

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const button = (label, onClick, props = {}) => el('button', { type: 'button', onClick, ...props }, label);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const monthLabel = (competence) => {
  const [year, month] = competence.split('-').map(Number);
  const label = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, 1)));
  return label.charAt(0).toUpperCase() + label.slice(1);
};

const dayLabel = (day) => `${WEEKDAYS[day.weekday]} ${formatDate(day.date).slice(0, 5)}`;
const shiftText = (r) => `${r.shift} ${formatTime(r.start)} a ${formatTime(r.end)} · ${r.activity}${r.note ? ` (${r.note})` : ''} · ${paidText(r)}`;
const valeMark = () => el('span', { class: 'vale' }, '✓ vale');

// ---------- Lista: só os dias com turno, por semana ----------

const dayCard = (day, ctx) => el('li', {}, el('button', {
  type: 'button',
  class: ['day-card', day.date === ctx.today() && 'today'].filter(Boolean).join(' '),
  onClick: () => ctx.openDay(day.date),
  'aria-label': `Abrir ${dayLabel(day)}`,
},
el('strong', {}, dayLabel(day)),
el('span', { class: 'shifts' }, ...day.shifts.map((r) => el('span', { class: 'shift-line' }, shiftText(r)))),
el('span', { class: 'total' }, formatHours(day.paidMinutes), day.vale ? valeMark() : null)));

// Soma da semana (segunda a domingo), só com os dias deste mês.
function weekHeading(group) {
  const short = (day) => formatDate(day.date).slice(0, 5);
  const total = group.reduce((sum, day) => sum + day.paidMinutes, 0);
  return el('li', { class: 'week-total' },
    el('span', {}, `Semana de ${short(group[0])} a ${short(group.at(-1))}`), el('span', {}, formatHours(total)));
}

function listView(days, ctx) {
  const weeks = [];
  for (const day of days) {
    const index = weeks.length - 1;
    if (index < 0 || day.weekday === 1) weeks.push([day]);
    else weeks[index].push(day);
  }
  const items = [];
  for (const week of weeks) {
    if (!week.some((day) => day.shifts.length)) continue;
    items.push(weekHeading(week));
    let empty = 0;
    const flush = () => {
      if (empty > 0) items.push(el('li', { class: 'empty-run soft' }, plural(empty, 'dia sem turnos', 'dias sem turnos')));
      empty = 0;
    };
    for (const day of week) {
      if (day.shifts.length === 0) empty += 1;
      else { flush(); items.push(dayCard(day, ctx)); }
    }
    flush();
  }
  if (items.length === 0) return [el('p', { class: 'soft' }, 'Nenhum turno neste mês.')];
  return [el('ul', { class: 'day-list' }, ...items)];
}

// ---------- Grade: tabela larga, só em tela larga ----------

function gridView(days, ctx) {
  const cell = (day, name) => el('td', {}, ...day.byShift[name].map((r) => el('div', {},
    `${formatTime(r.start)} a ${formatTime(r.end)} · ${r.activity}${r.note ? ` (${r.note})` : ''} · ${paidText(r)}`)));
  const withVale = days.some((d) => d.vale);
  return [el('div', { class: 'grid-wrap' }, el('table', { class: 'grid' },
    el('caption', { class: 'soft' }, 'Turnos de cada dia, por período.'),
    el('thead', {}, el('tr', {}, ...['Dia', ...SHIFTS, 'Total', ...(withVale ? ['Vale'] : []), 'Ações'].map((h) => el('th', { scope: 'col' }, h)))),
    el('tbody', {}, ...days.map((day) => el('tr', {
      class: [day.weekend && 'weekend', day.date === ctx.today() && 'today'].filter(Boolean).join(' '),
    },
    el('th', { scope: 'row' }, dayLabel(day)),
    ...SHIFTS.map((name) => cell(day, name)),
    el('td', { class: 'num' }, day.shifts.length ? formatHours(day.paidMinutes) : ''),
    ...(withVale ? [el('td', {}, day.vale ? valeMark() : '')] : []),
    el('td', {}, button('Abrir', () => ctx.openDay(day.date), { 'aria-label': `Abrir ${dayLabel(day)}` })))))))];
}

// ---------- Calendário com o painel do dia ----------

function calendarTab(days, state, ctx) {
  const monthDay = ctx.ui.state.monthDay;
  const selected = days.some((d) => d.date === monthDay) ? monthDay : defaultDay(days, ctx.today());
  const day = days.find((d) => d.date === selected);
  return [
    calendarView({
      days, selected, today: ctx.today(), monthName: monthLabel(state.month).toLowerCase(),
      onSelect: (date) => ctx.ui.set({ monthDay: date }),
    }),
    dayPanel({ day, ctx }),
  ];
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
    calendario: () => calendarTab(days, state, ctx),
    lista: () => listView(days, ctx),
    grade: () => gridView(days, ctx),
    conferencias: () => checksView(items),
  }[ctx.route.sub]();

  // A grade é uma tabela larga: só aparece como opção em tela larga (a rota continua válida).
  const tabs = [
    { id: 'calendario', label: 'Calendário' },
    { id: 'lista', label: 'Lista' },
    ...(ctx.wide() || ctx.route.sub === 'grade' ? [{ id: 'grade', label: 'Grade' }] : []),
    { id: 'conferencias', label: items.length ? `Conferências (${items.length})` : 'Conferências' },
  ];

  return [
    el('div', { class: 'month-nav' },
      button('‹ Anterior', () => controller.setMonth(shiftCompetence(state.month, -1)), { 'aria-label': 'Mês anterior' }),
      el('strong', {}, monthLabel(state.month)),
      button('Próximo ›', () => controller.setMonth(shiftCompetence(state.month, 1)), { 'aria-label': 'Próximo mês' })),
    state.month === current ? null : button('Voltar para este mês', () => controller.setMonth(current)),
    ...summaryStrip(state, {
      stats: monthStats(days),
      open: ctx.ui.state.summaryOpen === true,
      onToggle: (open) => ctx.ui.quiet({ summaryOpen: open }),
    }),
    ...subTabs({
      id: 'mes',
      label: 'Visões do mês',
      tabs,
      active: ctx.route.sub,
      onSelect: (sub) => ctx.navigate('mes', sub),
      content,
    }),
    busy ? el('p', { role: 'status', class: 'soft' }, 'Atualizando…') : null,
    el('a', { href: hrefFor('hoje') }, 'Lançar um turno'),
  ];
}
