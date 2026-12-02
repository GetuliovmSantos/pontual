// Validação de entradas (funções puras, sem rede e sem DOM).
// Datas são textos "aaaa-mm-dd" e horários são minutos desde a meia-noite.

export const SHIFTS = Object.freeze(['Manhã', 'Tarde', 'Noite']);
export const MAX_NOTE_LENGTH = 500;
const LONG_SHIFT_MINUTES = 6 * 60;

export function isValidDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text ?? '')) return false;
  const [year, month, day] = text.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return year >= 2000 && year <= 2100 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function formatDate(text) {
  return text.split('-').reverse().join('/');
}

export function parseTime(text) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text ?? '');
  if (!match) return null;
  const [hours, minutes] = [Number(match[1]), Number(match[2])];
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}

export function formatTime(minutes) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

export function suggestShift(startMinutes) {
  if (startMinutes < 12 * 60) return SHIFTS[0];
  return startMinutes < 18 * 60 ? SHIFTS[1] : SHIFTS[2];
}

// input: { id, date, shift, activity, start: "HH:MM", end: "HH:MM", note }
export function validateRecord(input, { records, activities }) {
  const errors = [];
  const warnings = [];
  const start = parseTime(input.start);
  const end = parseTime(input.end);
  const note = (input.note ?? '').trim();

  const previous = records.find((r) => r.id === input.id);
  // O tipo gravado só muda se a atividade do registro mudar.
  const type = previous && previous.activity === input.activity
    ? previous.type
    : activities.find((a) => a.active && a.name === input.activity)?.type;

  if (!isValidDate(input.date)) errors.push('Informe uma data válida.');
  if (!SHIFTS.includes(input.shift)) errors.push('Escolha o turno.');
  if (!type) errors.push('Escolha uma atividade ativa do catálogo.');
  if (start === null) errors.push('Informe a entrada no formato HH:MM.');
  if (end === null) errors.push('Informe a saída no formato HH:MM.');
  if (start !== null && end !== null && end <= start) {
    errors.push('A saída precisa ser depois da entrada, no mesmo dia.');
  }
  if (note.length > MAX_NOTE_LENGTH) errors.push(`A observação passa de ${MAX_NOTE_LENGTH} caracteres.`);

  if (errors.length === 0) {
    const sameDay = records.filter((r) => r.date === input.date && r.id !== input.id);
    if (sameDay.some((r) => r.shift === input.shift)) {
      errors.push(`Já existe um registro no turno ${input.shift} em ${formatDate(input.date)}.`);
    }
    const clash = sameDay.find((r) => start < r.end && end > r.start);
    if (clash) {
      errors.push(`O horário se sobrepõe ao registro de ${formatTime(clash.start)} a ${formatTime(clash.end)}.`);
    }
    if (end - start > LONG_SHIFT_MINUTES) warnings.push('Turno com mais de 6h: confira os horários.');
  }

  const record = errors.length ? null : {
    id: input.id, date: input.date, shift: input.shift, activity: input.activity, type, start, end, note,
  };
  return { errors, warnings, record };
}
