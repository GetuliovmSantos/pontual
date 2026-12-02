// Resumo do mês selecionado.
import { monthTotals, competenceOf, paramsAt } from '../calc.js';
import { formatDate } from '../validate.js';
import { formatHours, formatMoney } from './format.js';
import { el } from './dom.js';

const row = (label, value) => [el('dt', {}, label), el('dd', {}, value)];

export function summaryView(state) {
  const competence = competenceOf(state.date);
  const totals = monthTotals(state.records, state.params, state.conversion, competence);
  const [year, month] = competence.split('-');
  const title = `Resumo de ${month}/${year}`;
  if (totals.shifts === 0) return [el('h2', {}, title), el('p', {}, 'Nenhum turno neste mês.')];

  const params = paramsAt(state.params, `${competence}-01`);
  return [
    el('h2', {}, title),
    el('dl', { class: 'summary' },
      ...row('Turnos', String(totals.shifts)),
      ...row('Horas de sala', formatHours(totals.salaMinutes)),
      ...row('Horas extras (atividades extras)', formatHours(totals.extraMinutes)),
      ...(params.planejamentoPercentual > 0 ? row('Planejamento', formatHours(totals.planejamentoMinutes)) : []),
      ...row('Total de horas', formatHours(totals.totalMinutes)),
      ...(params.valorHora > 0 ? [
        ...row('Base', formatMoney(totals.base)),
        ...(params.dsrFator > 0 ? row('DSR', formatMoney(totals.dsr)) : []),
        ...row('Bruto', formatMoney(totals.bruto)),
      ] : []),
      ...(params.valeValorDia > 0
        ? row('Vale', `${totals.valeDays} dias, ${formatMoney(totals.vale)}`)
        : row('Dias com vale', String(totals.valeDays))),
      ...row('Pagamento previsto', formatDate(totals.paymentDate))),
    params.valorHora > 0 ? null : el('p', {}, 'Informe o valor-hora na aba Parâmetros da planilha para ver valores em reais.'),
    el('p', { class: 'hint' }, 'Estimativa antes de INSS e IR. Feriados não são considerados na data de pagamento.'),
  ];
}
