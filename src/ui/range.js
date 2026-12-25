// Mês > Consulta: horas e valor aproximado entre duas datas quaisquer. Só lê o que já foi carregado.
import { addDays, monthDays, rangeTotals, shiftCompetence, weekOf, withPaidMinutes } from '../calc.js';
import { MAX_DAYS } from '../period.js';
import { formatDate, isValidDate } from '../validate.js';
import { el } from './dom.js';
import { formatHours, formatMoney, shiftLabel } from './format.js';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const monthName = (competence, style) => new Intl.DateTimeFormat('pt-BR', { month: style, timeZone: 'UTC' })
  .format(new Date(`${competence}-01T00:00:00Z`)).replace('.', '');

export function rangeError(from, to) {
  if (!isValidDate(from) || !isValidDate(to)) return 'Escolha as duas datas.';
  if (to < from) return 'A data final é anterior à inicial.';
  if (to > addDays(from, MAX_DAYS - 1)) return `Escolha no máximo ${MAX_DAYS} dias.`;
  return null;
}

const lastDayOf = (competence) => addDays(`${shiftCompetence(competence, 1)}-01`, -1);

// Atalhos: a semana e o mês de hoje; as quinzenas do mês que estava sendo visto.
export function rangePresets(today, month) {
  const current = today.slice(0, 7);
  const short = monthName(month, 'short');
  return [
    { id: 'week', label: 'Esta semana', ...weekOf(today) },
    { id: 'month', label: 'Este mês', from: `${current}-01`, to: lastDayOf(current) },
    { id: 'first', label: `1ª quinzena de ${short}`, from: `${month}-01`, to: `${month}-15` },
    { id: 'second', label: `2ª quinzena de ${short}`, from: `${month}-16`, to: lastDayOf(month) },
  ];
}

// Tudo o que a tela mostra. filter: nome de turma ou atividade ('' = todas).
export function rangeReport({ records, params, conversion }, from, to, filter = '') {
  const inRange = records.filter((r) => r.date >= from && r.date <= to);
  // "Redes" e "redes" são a mesma coisa; vale o texto do primeiro turno do intervalo.
  const keyOf = (text) => text.trim().toLowerCase();
  const spelling = new Map();
  for (const r of [...inRange].sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)) {
    if (!spelling.has(keyOf(shiftLabel(r)))) spelling.set(keyOf(shiftLabel(r)), shiftLabel(r).trim());
  }
  const labelOf = (r) => spelling.get(keyOf(shiftLabel(r)));
  const labels = [...spelling.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const chosen = spelling.get(keyOf(filter)) ?? '';
  const shown = chosen ? inRange.filter((r) => labelOf(r) === chosen) : inRange;
  const totals = rangeTotals(shown, params, conversion, from, to);

  const groups = new Map();
  for (const r of withPaidMinutes(shown, params, conversion)) {
    const group = groups.get(labelOf(r)) ?? { label: labelOf(r), shifts: 0, minutes: 0 };
    group.shifts += 1;
    group.minutes += r.paid;
    groups.set(group.label, group);
  }

  const months = [...new Set(shown.map((r) => r.date.slice(0, 7)))].sort().map((competence) => ({
    competence,
    // Com filtro não há marca de vale: ele vale para o dia inteiro, não para uma turma.
    days: monthDays(shown, params, conversion, competence).filter((day) => day.shifts.length)
      .map((day) => (chosen ? { ...day, vale: false } : day)),
  }));

  return { labels, filter: chosen, totals, groups: [...groups.values()].sort((a, b) => b.minutes - a.minutes), months };
}

function results(ctx, dayRow, from, to) {
  const state = ctx.records.state;
  const error = rangeError(from, to);
  if (error) return [el('p', { class: 'range-error', id: 'rq-error' }, `✕ ${error}`)];

  const report = rangeReport(state, from, to, ctx.ui.state.rangeFilter ?? '');
  const { totals } = report;
  if (totals.shifts === 0) return [el('p', { class: 'soft' }, `Nenhum turno de ${formatDate(from)} a ${formatDate(to)}.`)];

  const hasMoney = totals.bruto > 0;
  const hasVale = !report.filter && totals.hasVale;
  const line = `${plural(totals.shifts, 'turno', 'turnos')} em ${plural(totals.workedDays, 'dia', 'dias')}`
    + (hasVale ? ` · ${plural(totals.valeDays, 'dia com vale', 'dias com vale')}` : '');

  const select = el('select', { id: 'rq-filter', onChange: (e) => ctx.ui.set({ rangeFilter: e.target.value }) },
    el('option', { value: '', selected: report.filter === '' }, 'Todas'),
    ...report.labels.map((label) => el('option', { value: label, selected: label === report.filter }, label)));

  return [
    el('div', { class: 'field' }, el('label', { for: 'rq-filter' }, 'Turma ou atividade'), select),
    el('div', { class: 'card strip' },
      el('p', { class: 'soft' }, `De ${formatDate(from)} a ${formatDate(to)}`),
      el('div', { class: 'big-numbers' },
        el('div', {}, el('strong', { class: 'big' }, formatHours(totals.hoursMinutes)), el('span', { class: 'soft' }, 'horas')),
        hasMoney
          ? el('div', {}, el('strong', { class: 'big' }, `≈ ${formatMoney(totals.bruto)}`), el('span', { class: 'soft' }, 'bruto aproximado'))
          : null),
      el('p', { class: 'strip-line' }, line),
      totals.planejamentoMinutes > 0
        ? el('p', { class: 'hint' }, `+ ${formatHours(totals.planejamentoMinutes)} de planejamento${hasMoney ? ' (entra no valor)' : ''}`)
        : null,
      hasMoney ? el('p', { class: 'hint' }, 'Valores aproximados, antes de INSS e IR. Confira no seu holerite.') : null,
      hasMoney && totals.missingRate ? el('p', { class: 'hint' }, `Há turnos sem valor da hora em ${totals.missingMonths.map((m) => `${monthName(m, 'long')} de ${m.slice(0, 4)}`).join(', ')}: o valor não conta essas horas.`) : null),
    report.groups.length > 1
      ? el('div', { class: 'card' },
        el('h3', {}, 'Por turma ou atividade'),
        el('dl', { class: 'summary' }, ...report.groups.flatMap((group) => [
          el('dt', {}, `${group.label} (${plural(group.shifts, 'turno', 'turnos')})`), el('dd', {}, formatHours(group.minutes)),
        ])))
      : null,
    el('ul', { class: 'day-list' }, ...report.months.flatMap(({ competence, days }) => [
      el('li', { class: 'week-total' },
        el('span', {}, `${monthName(competence, 'long')} de ${competence.slice(0, 4)}`),
        el('span', {}, formatHours(days.reduce((sum, day) => sum + day.paidMinutes, 0)))),
      ...days.map((day) => dayRow(day, ctx)),
    ])),
  ].filter(Boolean);
}

export function rangeView(ctx, dayRow) {
  const today = ctx.today();
  const week = weekOf(today);
  const from = ctx.ui.state.rangeFrom ?? week.from;
  const to = ctx.ui.state.rangeTo ?? week.to;

  const box = el('div', {});
  const current = { from, to };
  const fill = () => box.replaceChildren(...results(ctx, dayRow, current.from, current.to));
  fill();

  // Ao digitar a data, só o resultado é refeito: redesenhar a tela tiraria o cursor do campo.
  const dateField = (id, label, key, name) => el('div', { class: 'field' }, el('label', { for: id }, label), el('input', {
    id, type: 'date', value: current[key],
    onInput: (e) => {
      current[key] = e.target.value;
      ctx.ui.quiet({ [name]: e.target.value, listDay: null });
      fill();
    },
  }));

  return [
    el('div', { class: 'cols two' }, dateField('rq-from', 'De', 'from', 'rangeFrom'), dateField('rq-to', 'Até', 'to', 'rangeTo')),
    el('div', { class: 'row presets' }, ...rangePresets(today, ctx.records.state.month).map((preset) => el('button', {
      type: 'button', id: `rq-${preset.id}`,
      'aria-pressed': String(preset.from === from && preset.to === to),
      onClick: () => ctx.ui.set({ rangeFrom: preset.from, rangeTo: preset.to, listDay: null }),
    }, preset.label))),
    box,
  ];
}
