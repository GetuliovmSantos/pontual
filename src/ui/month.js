// Aba Mês: navegador de mês, faixa de resumo e as visões Calendário, Lista, Grade e Conferências.
import { monthDays, monthStats, shiftCompetence } from '../calc.js';
import { SHIFTS, formatDate, formatTime } from '../validate.js';
import { calendarView, dayPanel, defaultDay, scrollToDayPanel } from './calendar.js';
import { checkItems, checksView } from './checks.js';
import { el } from './dom.js';
import { dayLabels, formatHours, formatHoursShort, monthLabel, paidText, shiftLabel } from './format.js';
import { moreMenu } from './moremenu.js';
import { loadingOrFailure } from './notice.js';
import { monthsView } from './months.js';
import { rangeView } from './range.js';
import { reportsView } from './reports.js';
import { summaryStrip } from './summary.js';
import { requestFocus, subTabs } from './tabs.js';

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const button = (label, onClick, props = {}) => el('button', { type: 'button', onClick, ...props }, label);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const dayLabel = (day) => `${WEEKDAYS[day.weekday]} ${formatDate(day.date).slice(0, 5)}`;
// "✓" para o olho, "com vale" para o leitor de tela.
const valeMark = () => el('span', { class: 'vale' }, el('span', { 'aria-hidden': 'true' }, '✓'), el('span', { class: 'sr-only' }, ' com vale'));

// ---------- Lista: uma linha por dia com turno; tocar abre os turnos ali mesmo ----------

function dayRow(day, ctx) {
  const open = ctx.ui.state.listDay === day.date;
  return el('li', {}, el('button', {
    type: 'button',
    id: `list-${day.date}`,
    class: ['day-row', day.date === ctx.today() && 'today'].filter(Boolean).join(' '),
    'aria-expanded': String(open),
    onClick: () => ctx.ui.set({ listDay: open ? null : day.date }),
  },
  el('span', { class: 'when' }, el('strong', {}, dayLabel(day)), ' ',
    el('span', { class: 'soft' }, plural(day.shifts.length, 'turno', 'turnos'))),
  ' ',
  el('span', { class: 'total' }, formatHours(day.paidMinutes), ' ', day.vale ? valeMark() : null),
  ' ',
  el('span', { class: 'what soft' }, dayLabels(day.shifts, ctx.records.state.classes)),
  el('span', { class: 'chevron', 'aria-hidden': 'true' }, open ? '▾' : '▸')),
  open ? dayPanel({ day, ctx, titled: false }) : null);
}

// Soma da semana (domingo a sábado), só com os dias deste mês.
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
    if (index < 0 || day.weekday === 0) weeks.push([day]);
    else weeks[index].push(day);
  }
  const items = weeks.filter((week) => week.some((day) => day.shifts.length))
    .flatMap((week) => [weekHeading(week), ...week.filter((day) => day.shifts.length).map((day) => dayRow(day, ctx))]);
  if (items.length === 0) return [el('p', { class: 'soft' }, 'Nenhum turno neste mês.')];
  return [el('ul', { class: 'day-list' }, ...items)];
}

// ---------- Grade: tabela dos dias com turno, só em tela larga ----------

function gridView(days, ctx) {
  const worked = days.filter((day) => day.shifts.length);
  if (worked.length === 0) return [el('p', { class: 'soft' }, 'Nenhum turno neste mês.')];

  const slot = (r) => el('div', { class: 'slot', title: `${r.activity} · ${paidText(r)}` },
    el('span', { class: 'time' }, `${formatTime(r.start)}–${formatTime(r.end)}`),
    el('span', { class: 'what' }, `${shiftLabel(r, ctx.records.state.classes)} · ${formatHoursShort(r.paid)}`));
  const cell = (records) => (records.length
    ? el('td', {}, ...records.map(slot))
    : el('td', { class: 'none' }, el('span', { 'aria-hidden': 'true' }, '–'), el('span', { class: 'sr-only' }, 'sem turno')));

  // Região com nome e foco: quem usa teclado consegue rolar a tabela para os lados.
  return [el('div', { class: 'grid-wrap', id: 'grid-region', tabindex: '0', role: 'region', 'aria-label': 'Grade do mês' }, el('table', { class: 'grid' },
    el('caption', { class: 'soft' }, 'Dias com turno. Toque em uma linha para ver os detalhes.'),
    el('thead', {}, el('tr', {}, ...['Dia', ...SHIFTS, 'Total'].map((h) => el('th', { scope: 'col' }, h)))),
    // A linha inteira abre e fecha os detalhes; o botão do dia é o caminho do teclado (o clique dele sobe até a linha).
    el('tbody', {}, ...worked.flatMap((day) => {
      const open = ctx.ui.state.gridDay === day.date;
      const row = el('tr', {
        class: ['grid-day', day.weekend && 'weekend', day.date === ctx.today() && 'today'].filter(Boolean).join(' '),
        onClick: () => {
          ctx.ui.set({ gridDay: open ? null : day.date });
          if (!open) scrollToDayPanel();
        },
      },
      el('th', { scope: 'row' }, el('button', {
        type: 'button', id: `grid-${day.date}`, class: 'day-link', 'aria-expanded': String(open), 'aria-label': `Detalhes de ${dayLabel(day)}`,
      }, dayLabel(day), el('span', { class: 'chevron', 'aria-hidden': 'true' }, open ? ' ▾' : ' ▸'))),
      ...SHIFTS.map((name) => cell(day.byShift[name])),
      el('td', { class: 'num' }, formatHoursShort(day.paidMinutes), ' ', day.vale ? valeMark() : null));
      if (!open) return [row];
      return [row, el('tr', { class: 'grid-detail' }, el('td', { colspan: SHIFTS.length + 2 }, dayPanel({ day, ctx, titled: false })))];
    }))))];
}

// ---------- Calendário com o painel do dia ----------

function calendarTab(days, state, ctx) {
  const monthDay = ctx.ui.state.monthDay;
  const selected = days.some((d) => d.date === monthDay) ? monthDay : defaultDay(days, ctx.today());
  const day = days.find((d) => d.date === selected);
  // Em tela larga o painel do dia fica ao lado do calendário.
  return [el('div', { class: 'cal-layout' },
    calendarView({
      days, selected, today: ctx.today(), monthName: monthLabel(state.month).toLowerCase(),
      onSelect: (date, { scroll = false } = {}) => {
        ctx.ui.set({ monthDay: date });
        // Dia sem turno só é marcado: o painel mostra que está vazio, sem puxar a tela.
        if (scroll && days.find((d) => d.date === date)?.shifts.length > 0) scrollToDayPanel();
      },
    }),
    dayPanel({ day, ctx }))];
}

// As visões do mês: "Dias" (calendário, lista ou grade), "Meses", "Relatórios" e, no menu "Mais", Conferências e Consulta.
const DAY_VIEWS = ['calendario', 'lista', 'grade'];
const MORE_VIEWS = ['conferencias', 'consulta'];
const groupOf = (sub) => (DAY_VIEWS.includes(sub) ? 'dias' : MORE_VIEWS.includes(sub) ? 'mais' : sub);

// Escolhe como ver os dias; a grade só é oferecida em tela larga (a rota dela sempre vale).
function dayViewSwitch(ctx) {
  const options = [
    { id: 'calendario', label: 'Calendário' }, { id: 'lista', label: 'Lista' },
    ...(ctx.wide() || ctx.route.sub === 'grade' ? [{ id: 'grade', label: 'Grade' }] : []),
  ];
  return el('fieldset', { class: `seg views${options.length === 2 ? ' two' : ''}` }, el('legend', { class: 'sr-only' }, 'Ver os dias como'),
    ...options.map((option) => el('label', {},
      el('input', {
        type: 'radio', name: 'dayview', id: `dayview-${option.id}`, value: option.id, checked: ctx.route.sub === option.id,
        onClick: () => {
          ctx.ui.quiet({ dayView: option.id });
          requestFocus(`dayview-${option.id}`);
          ctx.navigate('mes', option.id);
        },
      }),
      el('span', {}, option.label))));
}

export function monthView(ctx) {
  const state = ctx.records.state;
  const controller = ctx.records.controller;
  if (!state.loaded) return [loadingOrFailure(ctx)];

  const current = ctx.today().slice(0, 7);
  const days = monthDays(state.records, state.params, state.conversion, state.month);
  const items = checkItems(state);
  const busy = state.status !== 'idle';

  const content = {
    calendario: () => [dayViewSwitch(ctx), ...calendarTab(days, state, ctx)],
    lista: () => [dayViewSwitch(ctx), ...listView(days, ctx)],
    grade: () => [dayViewSwitch(ctx), ...gridView(days, ctx)],
    conferencias: () => checksView(items),
    consulta: () => rangeView(ctx, dayRow),
    meses: () => monthsView(ctx),
    relatorios: () => reportsView(ctx),
  }[ctx.route.sub]();
  // A consulta tem as próprias datas: o navegador de mês e o resumo do mês não se aplicam a ela.
  const byMonth = !['consulta', 'meses'].includes(ctx.route.sub);
  // A folha é de um mês, mas o resumo do mês não ajuda ali.
  // Na Lista e na Grade, o mês vazio já diz "Nenhum turno neste mês": o resumo repetiria a frase.
  const emptyDays = ['lista', 'grade'].includes(ctx.route.sub) && !days.some((day) => day.shifts.length);
  const withStrip = byMonth && ctx.route.sub !== 'relatorios' && !emptyDays;

  const tabs = [
    { id: 'dias', label: 'Dias' },
    { id: 'meses', label: 'Meses' },
    { id: 'relatorios', label: 'Relatórios' },
  ];
  const more = MORE_VIEWS.includes(ctx.route.sub) ? ctx.route.sub : null;
  // Pendência não pode ficar escondida atrás do "Mais": o número aparece no botão.
  const menu = moreMenu({
    id: 'mes-more',
    label: items.length ? `Mais (${items.length})` : 'Mais',
    items: [
      { id: 'conferencias', label: items.length ? `Conferências (${items.length})` : 'Conferências' },
      { id: 'consulta', label: 'Consulta' },
    ],
    activeId: more,
    onSelect: (sub) => ctx.navigate('mes', sub),
  });
  // "Dias" volta para a última forma de ver os dias que a pessoa usou.
  const lastDayView = () => {
    const saved = ctx.ui.state.dayView;
    return saved === 'lista' || (saved === 'grade' && ctx.wide()) ? saved : 'calendario';
  };

  return [
    byMonth && el('div', { class: 'month-nav' },
      button('‹', () => controller.setMonth(shiftCompetence(state.month, -1)), { id: 'month-prev', 'aria-label': 'Mês anterior' }),
      el('strong', {}, monthLabel(state.month)),
      button('›', () => controller.setMonth(shiftCompetence(state.month, 1)), { id: 'month-next', 'aria-label': 'Próximo mês' })),
    // O botão some depois do clique: o foco vai para o navegador de mês.
    !byMonth || state.month === current ? null : button('Voltar para este mês', () => {
      requestFocus('month-prev');
      controller.setMonth(current);
    }, { id: 'month-current' }),
    ...(withStrip ? summaryStrip(state, {
      stats: monthStats(days),
      open: ctx.ui.state.summaryOpen === true,
      onToggle: (open) => ctx.ui.quiet({ summaryOpen: open }),
    }) : []),
    ...subTabs({
      id: 'mes',
      label: 'Visões do mês',
      tabs,
      active: groupOf(ctx.route.sub),
      onSelect: (tab, options) => ctx.navigate('mes', tab === 'dias' ? lastDayView() : tab, options),
      extra: menu,
      labelledBy: more ? 'mes-more' : null,
      content,
    }),
    busy ? el('p', { 'data-announce': true, class: 'soft' }, 'Atualizando…') : null,
  ].filter(Boolean);
}
