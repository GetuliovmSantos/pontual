// Formatos brasileiros para exibição.
import { formatDuration } from '../validate.js';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

// "8 h 20 min", não "8,33 h".
export const formatHours = (minutes) => formatDuration(minutes);
export const formatMoney = (value) => money.format(value);

// Nomes que a pessoa lê para os tipos guardados na planilha ("Sala" e "Extra").
export const TYPE_LABELS = Object.freeze({ Sala: 'Aula em sala', Extra: 'Outra atividade' });
export const typeLabel = (type) => TYPE_LABELS[type] ?? (type || 'sem tipo');

// "Novembro de 2026".
export const monthLabel = (competence) => {
  const [year, month] = competence.split('-').map(Number);
  const label = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, 1)));
  return label.charAt(0).toUpperCase() + label.slice(1);
};

// Duas durações quando diferem ("5 h 20 min, conta como 6 h"); uma só quando são iguais.
export function paidText(record) {
  const worked = record.end - record.start;
  if (Math.round(record.paid) === worked) return formatHours(record.paid);
  return `${formatHours(worked)}, conta como ${formatHours(record.paid)}`;
}

// Como chamar um turno em pouco espaço: a turma ou local, se houver; senão a atividade.
// A observação automática dos períodos ("Período 04/01 a 15/01") não é nome de turma.
export const shiftLabel = (record) => (record.note && !/^Período \d/.test(record.note) ? record.note : record.activity);

// Nomes dos turnos de um dia, sem repetir. A barra separa porque o próprio nome pode ter vírgula.
export const dayLabels = (shifts) => [...new Set(shifts.map(shiftLabel))].join(' | ');

// Formato curto para espaços apertados (células do calendário): "8h20", "6h", "45min".
export function formatHoursShort(minutes) {
  const rounded = Math.round(minutes);
  const [hours, rest] = [Math.floor(rounded / 60), rounded % 60];
  if (rounded <= 0) return '';
  if (hours === 0) return `${rest}min`;
  return rest === 0 ? `${hours}h` : `${hours}h${String(rest).padStart(2, '0')}`;
}
