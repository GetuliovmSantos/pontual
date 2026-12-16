// Como um turno aparece nas listas: a unidade curricular em destaque e o curso embaixo. Sem turma, a atividade.
import { el } from './dom.js';
import { classLabels, classOf, formatHours } from './format.js';

export const shiftHeading = (record) => `${record.shift}, ${record.when} · ${formatHours(record.paid)}`;

export function shiftBody(record, classes, kind = null) {
  const cls = classOf(record, classes);
  if (!cls) return [el('div', {}, [record.activity, kind].filter(Boolean).join(' · ')), record.note ? el('div', { class: 'soft' }, record.note) : null];
  const { unit, course } = classLabels(cls, classes);
  return [el('div', { class: 'record-title' }, unit), el('div', { class: 'soft' }, course)];
}
