// Resumo do mês exibido. Só aparecem as linhas das regras que a pessoa ligou em Ajustes > Parâmetros.
import { monthTotals, paramsAt } from '../calc.js';
import { formatDate } from '../validate.js';
import { formatHours, formatMoney } from './format.js';
import { el } from './dom.js';
import { hrefFor } from './route.js';

const row = (label, value) => [el('dt', {}, label), el('dd', {}, value)];
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const moneyPrompt = () => el('p', {}, 'Quer ver quanto vai receber? Informe o valor da sua hora em ',
  el('a', { href: hrefFor('ajustes', 'parametros') }, 'Ajustes > Parâmetros'), '.');

// prompt: mostra a frase "Quer ver quanto vai receber?" (a faixa do topo já traz essa frase, então os detalhes não).
export function summaryView(state, { prompt = true } = {}) {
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
        ...row('Base', formatMoney(totals.base)),
        ...(params.dsrFator > 0 ? row('DSR', formatMoney(totals.dsr)) : []),
        ...row('Bruto aproximado', formatMoney(totals.bruto)),
      ] : []),
      ...(hasVale ? (params.valeValorDia > 0
        ? row('Vale', `${totals.valeDays} dias, ${formatMoney(totals.vale)}`)
        : row('Dias com vale', String(totals.valeDays))) : []),
      ...(hasMoney ? row('Pagamento previsto', formatDate(totals.paymentDate)) : [])),
    hasVale ? el('p', { class: 'hint' }, `Vale nos dias com pelo menos ${formatHours(params.valeMinimoMinutos)} contadas.`) : null,
    prompt && wantsMoney && !hasMoney ? moneyPrompt() : null,
    hasMoney
      ? el('p', { class: 'hint' }, `Base: horas × valor da hora.${params.dsrFator > 0 ? ' DSR: descanso semanal remunerado.' : ''} Bruto: antes dos descontos.`)
      : null,
    hasMoney
      ? el('p', { class: 'hint' }, 'Valores aproximados, antes de INSS e IR. Confira no seu holerite. O pagamento é estimado para o dia 30 do mês seguinte (antecipa se cair em fim de semana) e não considera feriados.')
      : null)];
}

// Faixa compacta do topo do mês: o essencial em poucos números e o resto em "Ver detalhes".
// stats: resultado de monthStats; open e onToggle guardam se os detalhes estão abertos.
export function summaryStrip(state, { stats, open = false, onToggle = () => {} }) {
  const totals = monthTotals(state.records, state.params, state.conversion, state.month);
  if (totals.shifts === 0) return [el('div', { class: 'card' }, el('p', {}, 'Nenhum turno neste mês.'))];

  const params = paramsAt(state.params, `${state.month}-01`);
  const hasVale = params.valeMinimoMinutos > 0;
  const hasMoney = params.valorHora > 0;
  const wantsMoney = params.planejamentoPercentual > 0 || hasVale || params.dsrFator > 0;
  // O número grande é só o das horas dos turnos: o planejamento vai à parte, para ninguém confundir com o que trabalhou.
  const hours = totals.salaMinutes + totals.extraMinutes;
  const facts = [plural(stats.shifts, 'turno', 'turnos'), `em ${plural(stats.workedDays, 'dia', 'dias')}`];
  const line = `${facts.join(' ')}${hasVale ? ` · ${plural(stats.valeDays, 'dia com vale', 'dias com vale')}` : ''}`;

  return [el('div', { class: 'card strip' },
    el('div', { class: 'big-numbers' },
      el('div', {}, el('strong', { class: 'big' }, formatHours(hours)), el('span', { class: 'soft' }, 'horas')),
      hasMoney
        ? el('div', {}, el('strong', { class: 'big' }, `≈ ${formatMoney(totals.bruto)}`), el('span', { class: 'soft' }, 'bruto aproximado'))
        : null),
    el('p', { class: 'strip-line' }, line),
    totals.planejamentoMinutes > 0
      ? el('p', { class: 'hint' }, `+ ${formatHours(totals.planejamentoMinutes)} de planejamento${hasMoney ? ' (entra no valor)' : ''}`)
      : null,
    wantsMoney && !hasMoney ? moneyPrompt() : null,
    el('details', { open, onToggle: (event) => onToggle(event.target.open) },
      el('summary', { id: 'strip-summary' }, 'Ver detalhes'),
      ...summaryView(state, { prompt: false })))];
}
