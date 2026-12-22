// Mês > Meses: horas e valor aproximado de cada mês, lado a lado. Só lê o que já foi carregado.
import { competenceOf, monthTotals, shiftCompetence } from '../calc.js';
import { el } from './dom.js';
import { formatHours, formatMoney, monthLabel } from './format.js';
import { loadingOrFailure } from './notice.js';

// Uma linha por mês, do primeiro mês com turno até o mês de hoje (ou o último turno, se for depois). O mais novo primeiro.
export function monthRows({ records, params, conversion }, current) {
  const months = records.map((r) => competenceOf(r.date)).sort();
  if (months.length === 0) return [];
  const last = months.at(-1) > current ? months.at(-1) : current;
  const rows = [];
  for (let competence = months[0]; competence <= last; competence = shiftCompetence(competence, 1)) {
    const totals = monthTotals(records, params, conversion, competence);
    rows.push({
      competence,
      shifts: totals.shifts,
      minutes: totals.salaMinutes + totals.extraMinutes,
      bruto: totals.bruto,
      unrated: totals.unratedShifts > 0,
    });
  }
  return rows.reverse();
}

export function monthsView(ctx) {
  const state = ctx.records.state;
  if (!state.loaded) return [loadingOrFailure(ctx)];
  const rows = monthRows(state, ctx.today().slice(0, 7));
  if (rows.length === 0) return [el('div', { class: 'card' }, el('p', {}, 'Nenhum turno ainda.'))];

  const most = Math.max(...rows.map((row) => row.minutes), 1);
  const open = (competence) => {
    ctx.records.controller.setMonth(competence);
    ctx.navigate('mes', 'calendario');
  };
  return [
    el('p', { class: 'hint' }, 'Horas dos turnos (sem planejamento) e valor bruto aproximado, antes dos descontos. Toque no mês para abri-lo.'),
    el('table', { class: 'months' },
      el('caption', { class: 'sr-only' }, 'Horas e valor aproximado por mês'),
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Mês'), el('th', { scope: 'col' }, 'Horas'), el('th', { scope: 'col' }, 'Bruto aprox.'))),
      el('tbody', {}, ...rows.map((row) => el('tr', {},
        el('th', { scope: 'row' }, el('button', { type: 'button', class: 'day-link', onClick: () => open(row.competence) }, monthLabel(row.competence))),
        el('td', {},
          el('span', {}, row.shifts === 0 ? '—' : formatHours(row.minutes)),
          el('meter', { min: 0, max: most, value: row.minutes, 'aria-label': `${monthLabel(row.competence)}: ${formatHours(row.minutes)}` })),
        el('td', {}, row.bruto > 0 ? `≈ ${formatMoney(row.bruto)}` : '—', row.unrated ? el('span', { class: 'hint' }, ' (há turno sem valor da hora)') : null))))),
  ];
}
