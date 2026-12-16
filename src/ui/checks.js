// Conferências do mês (a aba "Verificações" da planilha).
import { withPaidMinutes } from '../calc.js';
import { monthChecks } from '../validate.js';
import { el } from './dom.js';
import { notice, noticeList } from './notice.js';

export function monthRecords(state) {
  return withPaidMinutes(state.records.filter((r) => r.date.startsWith(state.month)), state.params, state.conversion);
}

export function checkItems(state) {
  return monthChecks({ records: monthRecords(state), problems: state.problems, configProblems: state.configProblems, activities: state.activities });
}

const WHAT = el('p', { class: 'soft' }, 'Aqui o app confere se há turnos repetidos, que se cruzam, muito longos (acima de 12 h) ou linhas que ele não consegue ler.');

export function checksView(items) {
  if (items.length === 0) return [WHAT, notice('success', 'Nenhuma conferência pendente neste mês.')];
  return [WHAT, ...noticeList(items)];
}
