// Formatos brasileiros para exibição.
import { formatDuration } from '../validate.js';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

// "8 h 20 min", não "8,33 h".
export const formatHours = (minutes) => formatDuration(minutes);
export const formatMoney = (value) => money.format(value);

// Nomes que a pessoa lê para os tipos guardados na planilha ("Sala" e "Extra").
export const TYPE_LABELS = Object.freeze({ Sala: 'Aula em sala', Extra: 'Outra atividade' });
export const typeLabel = (type) => TYPE_LABELS[type] ?? (type || 'sem tipo');

const REASON_TEXT = Object.freeze({
  conversao: 'tabela de conversão de aula',
  noite: 'hora-aula noturna',
});

// Duas durações quando diferem ("5 h 20 min trabalhadas, contam como 6 h"); uma só quando são iguais.
export function paidText(record) {
  const worked = record.end - record.start;
  if (Math.round(record.paid) === worked) return formatHours(record.paid);
  const why = REASON_TEXT[record.reason];
  return `${formatHours(worked)} trabalhadas, contam como ${formatHours(record.paid)}${why ? ` (${why})` : ''}`;
}

// Formato curto para espaços apertados (células do calendário): "8h20", "6h", "45min".
export function formatHoursShort(minutes) {
  const rounded = Math.round(minutes);
  const [hours, rest] = [Math.floor(rounded / 60), rounded % 60];
  if (rounded <= 0) return '';
  if (hours === 0) return `${rest}min`;
  return rest === 0 ? `${hours}h` : `${hours}h${String(rest).padStart(2, '0')}`;
}
