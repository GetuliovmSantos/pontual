// Conferências do mês (a aba "Verificações" da planilha).
import { withPaidMinutes } from '../calc.js';
import { monthChecks } from '../validate.js';
import { notice, noticeList } from './notice.js';

export function monthRecords(state) {
  return withPaidMinutes(state.records.filter((r) => r.date.startsWith(state.month)), state.params, state.conversion);
}

export function checkItems(state) {
  return monthChecks({ records: monthRecords(state), problems: state.problems, activities: state.activities });
}

export function checksView(items) {
  if (items.length === 0) return [notice('success', 'Nenhuma conferência pendente neste mês.')];
  return noticeList(items);
}
