// Resumo do mês exibido. Só aparecem as linhas das regras que a pessoa ligou em Ajustes > Parâmetros.
import { monthTotals, paramsAt } from '../calc.js';
import { formatDate } from '../validate.js';
import { formatHours, formatMoney } from './format.js';
import { el } from './dom.js';
import { hrefFor } from './route.js';

const row = (label, value) => [el('dt', {}, label), el('dd', {}, value)];

export function summaryView(state) {
  const totals = monthTotals(state.records, state.params, state.conversion, state.month);
  if (totals.shifts === 0) return [el('div', { class: 'card' }, el('p', {}, 'Nenhum turno neste mês.'))];

  const params = paramsAt(state.params, `${state.month}-01`);
  const hasPlanning = params.planejamentoPercentual > 0;
  const hasVale = params.valeMinimoMinutos > 0;
  const hasMoney = params.valorHora > 0;
  // Separar aula e outras atividades só faz sentido para quem tem as regras de docente.
  const splitTypes = totals.salaMinutes > 0 || hasPlanning;
  const wantsMoney = hasPlanning || hasVale || params.dsrFator > 0;

  return [el('div', { class: 'card' },
    el('dl', { class: 'summary' },
      ...row('Turnos', String(totals.shifts)),
      ...(splitTypes ? [
        ...row('Horas de aula em sala', formatHours(totals.salaMinutes)),
        ...row('Horas de outras atividades', formatHours(totals.extraMinutes)),
      ] : []),
      ...(hasPlanning ? row('Planejamento', formatHours(totals.planejamentoMinutes)) : []),
      ...row('Total de horas', formatHours(totals.totalMinutes)),
      ...(hasMoney ? [
        ...row('Base (horas × valor da hora)', formatMoney(totals.base)),
        ...(params.dsrFator > 0 ? row('DSR (descanso semanal remunerado)', formatMoney(totals.dsr)) : []),
        ...row('Total bruto (antes dos descontos)', formatMoney(totals.bruto)),
      ] : []),
      ...(hasVale ? (params.valeValorDia > 0
        ? row('Vale', `${totals.valeDays} dias, ${formatMoney(totals.vale)}`)
        : row('Dias com vale', String(totals.valeDays))) : []),
      ...(hasMoney ? row('Pagamento estimado', formatDate(totals.paymentDate)) : [])),
    hasVale ? el('p', { class: 'hint' }, `Vale nos dias com pelo menos ${formatHours(params.valeMinimoMinutos)} contadas.`) : null,
    wantsMoney && !hasMoney
      ? el('p', {}, 'Quer ver quanto vai receber? Informe o valor da sua hora em ',
        el('a', { href: hrefFor('ajustes', 'parametros') }, 'Ajustes > Parâmetros'), '.')
      : null,
    hasMoney
      ? el('p', { class: 'hint' }, 'Valores antes de INSS e IR. O pagamento é estimado para o dia 30 do mês seguinte (antecipa se cair em fim de semana) e não considera feriados.')
      : null)];
}
