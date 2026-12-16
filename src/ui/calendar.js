// Calendário do mês (domingo a sábado) com o painel do dia escolhido logo abaixo.
import { addDays, monthCalendar } from '../calc.js';
import { formatDate, formatTime } from '../validate.js';
import { el } from './dom.js';
import { formatHours, formatHoursShort } from './format.js';
import { shiftBody, shiftHeading } from './shiftinfo.js';
import { requestFocus } from './tabs.js';

const WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const WEEKDAYS_LONG = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const WEEKDAYS_ABBR = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

const button = (label, onClick, props = {}) => el('button', { type: 'button', onClick, ...props }, label);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const calId = (date) => `cal-${date}`;

// Leva o painel do dia à vista se ele estiver fora da tela. "nearest": em tela larga, com o painel ao lado, não rola.
export function scrollToDayPanel(doc = document) {
  const panel = doc.querySelector('.day-panel');
  if (!panel?.scrollIntoView) return;
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  panel.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
}

// Dia que o painel mostra quando a pessoa ainda não escolheu: hoje, o primeiro dia com turno ou o dia 1.
export function defaultDay(days, today) {
  return (days.find((d) => d.date === today) ?? days.find((d) => d.shifts.length > 0) ?? days[0]).date;
}

// Nome falado do dia: "segunda, 07/12, 8 h 20 min, com vale, 1 turno".
function dayName(day) {
  const parts = [`${WEEKDAYS_LONG[day.weekday]}, ${formatDate(day.date).slice(0, 5)}`];
  if (day.shifts.length === 0) parts.push('sem turnos');
  else parts.push(formatHours(day.paidMinutes), ...(day.vale ? ['com vale'] : []), plural(day.shifts.length, 'turno', 'turnos'));
  return parts.join(', ');
}

// Setas movem o dia (±1 e ±7); Home e End vão ao começo e ao fim da semana. Só dentro do mês exibido.
function targetDate(date, key, days) {
  const index = days.findIndex((d) => d.date === date);
  const { weekday } = days[index];
  const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekday, End: 6 - weekday };
  if (!(key in offsets)) return null;
  const next = addDays(date, offsets[key]);
  const first = days[0].date;
  const last = days.at(-1).date;
  // Home e End nunca saem do mês: param no primeiro ou no último dia dele.
  if (key === 'Home' || key === 'End') return next < first ? first : next > last ? last : next;
  return next >= first && next <= last ? next : null;
}

export function calendarView({ days, selected, today, monthName, onSelect }) {
  const weeks = monthCalendar(days);

  const cell = (day) => {
    if (!day) return el('td', { class: 'cal-empty', 'aria-hidden': 'true' });
    const isSelected = day.date === selected;
    const classes = ['cal-day', day.weekend && 'weekend', day.date === today && 'today', day.shifts.length && 'worked'];
    return el('td', {}, el('button', {
      type: 'button',
      id: calId(day.date),
      class: classes.filter(Boolean).join(' '),
      'aria-pressed': String(isSelected),
      'aria-label': dayName(day),
      ...(day.date === today ? { 'aria-current': 'date' } : {}),
      tabindex: isSelected ? '0' : '-1',
      onClick: () => onSelect(day.date, { scroll: true }),
      onKeyDown: (event) => {
        const next = targetDate(day.date, event.key, days);
        if (!next) return;
        event.preventDefault();
        requestFocus(calId(next));
        onSelect(next);
      },
    },
    el('span', { class: 'num', 'aria-hidden': 'true' }, String(Number(day.date.slice(8)))),
    el('span', { class: 'hrs', 'aria-hidden': 'true' }, day.shifts.length ? formatHoursShort(day.paidMinutes) : ''),
    el('span', { class: 'vale-mark', 'aria-hidden': 'true' }, day.vale ? '✓' : '')));
  };

  return el('div', { class: 'cal-wrap' }, el('table', { class: 'cal' },
    el('caption', { class: 'sr-only' }, `Calendário de ${monthName}. Setas mudam o dia.`),
    el('thead', {}, el('tr', {},
      ...WEEKDAYS_SHORT.map((name) => el('th', { scope: 'col' }, name)),
      el('th', { scope: 'col', class: 'week-col' }, 'Sem.'))),
    el('tbody', {}, ...weeks.map((week) => el('tr', {},
      ...week.cells.map(cell),
      el('td', {
        class: 'week-sum',
        'aria-label': week.shifts ? `Total da semana: ${formatHours(week.paidMinutes)}` : 'Semana sem turnos',
      }, week.shifts ? formatHoursShort(week.paidMinutes) : ''))))));
}

// Detalhe do dia escolhido, com os atalhos para editar um turno ou lançar outro nesse dia.
// titled: false quando o painel abre dentro de uma linha que já diz qual é o dia (Lista).
export function dayPanel({ day, ctx, titled = true }) {
  const title = `${WEEKDAYS_ABBR[day.weekday]}, ${formatDate(day.date)}`;
  const worked = day.shifts.reduce((sum, r) => sum + (r.end - r.start), 0);
  const total = Math.round(day.paidMinutes) === worked
    ? formatHours(day.paidMinutes)
    : `${formatHours(day.paidMinutes)} (${formatHours(worked)} trabalhadas)`;

  return el('section', { class: 'day-panel', ...(titled ? { 'aria-labelledby': 'day-panel-title' } : { 'aria-label': title }) },
    titled ? el('h3', { id: 'day-panel-title' }, title) : null,
    day.shifts.length === 0
      ? el('p', { class: 'soft' }, 'Sem turnos neste dia.')
      : el('p', {}, `Total do dia: ${total}`, day.vale ? el('span', { class: 'vale' }, ' ✓ vale') : null),
    day.shifts.length === 0 ? null : el('ul', { class: 'records' }, ...day.shifts.map((r) => {
      const when = `${formatTime(r.start)} a ${formatTime(r.end)}`;
      return el('li', { class: 'record' },
        el('strong', {}, shiftHeading({ ...r, when })),
        ...shiftBody(r, ctx.records.state.classes ?? []),
        el('div', { class: 'actions' },
          button('Editar', () => ctx.editRecord(r.id, day.date), { id: `edit-day-${r.id}`, 'aria-label': `Editar ${r.shift}, ${when}` })));
    })),
    button('+ Lançar neste dia', () => ctx.openDay(day.date), { id: `add-day-${day.date}`, class: 'btn-primary btn-wide' }));
}
