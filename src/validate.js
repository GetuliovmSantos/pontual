// Validação de entradas (funções puras, sem rede e sem DOM).
// Datas são textos "aaaa-mm-dd" e horários são minutos desde a meia-noite.

export const SHIFTS = Object.freeze(['Manhã', 'Tarde', 'Noite']);
export const MAX_NOTE_LENGTH = 500;
// Horário padrão de cada turno, preenchido quando a pessoa toca no turno.
export const SHIFT_TIMES = Object.freeze({
  'Manhã': ['08:00', '12:00'],
  Tarde: ['13:00', '17:00'],
  Noite: ['18:45', '21:45'],
});

// O horário padrão só entra se os campos estão vazios ou ainda com o padrão de algum turno: o que a pessoa
// digitou não é apagado. Devolve { start, end } ou null (não mexer).
export function defaultTimes(shift, { start, end }) {
  const untouched = (!start && !end) || Object.values(SHIFT_TIMES).some(([a, b]) => a === start && b === end);
  if (!untouched || !SHIFT_TIMES[shift]) return null;
  return { start: SHIFT_TIMES[shift][0], end: SHIFT_TIMES[shift][1] };
}
// Acima disto o turno provavelmente tem erro de digitação (turnos normais não geram aviso).
export const LONG_SHIFT_MINUTES = 12 * 60;

export function formatDuration(minutes) {
  const rounded = Math.round(minutes);
  const [hours, rest] = [Math.floor(rounded / 60), rounded % 60];
  if (rest === 0) return `${hours} h`;
  return hours === 0 ? `${rest} min` : `${hours} h ${rest} min`;
}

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
    if (end - start > LONG_SHIFT_MINUTES) warnings.push(`Este turno tem ${formatDuration(end - start)}. Confira os horários.`);
  }

  const record = errors.length ? null : {
    id: input.id, date: input.date, shift: input.shift, activity: input.activity, type, start, end, note,
  };
  return { errors, warnings, record };
}

// Conferências de registros já lidos da planilha (inclusive os editados à mão).
// Cada registro pode trazer "paid" (minutos pagos); sem ele vale a duração.
// Devolve itens { level: "erro" | "aviso", text }, erros primeiro.
export function monthChecks({ records, problems = [], activities = [] }) {
  const items = [];
  const names = new Set(activities.map((a) => a.name));
  const when = (r) => `${formatDate(r.date)}, ${formatTime(r.start)} a ${formatTime(r.end)}`;

  if (problems.length > 0) {
    items.push({ level: 'erro', text: `Linhas da aba Lançamentos que o app não consegue ler: ${problems.join(', ')}.` });
  }

  const byDay = new Map();
  for (const record of records) byDay.set(record.date, [...(byDay.get(record.date) ?? []), record]);
  for (const [date, day] of byDay) {
    const sorted = [...day].sort((a, b) => a.start - b.start);
    for (const name of SHIFTS) {
      if (sorted.filter((r) => r.shift === name).length > 1) {
        items.push({ level: 'erro', text: `${formatDate(date)}: mais de um registro no turno ${name}.` });
      }
    }
    sorted.slice(0, -1).forEach((record, index) => {
      const next = sorted[index + 1];
      if (next.start < record.end) {
        items.push({ level: 'erro', text: `${formatDate(date)}: horários sobrepostos (${formatTime(record.start)} a ${formatTime(record.end)} e ${formatTime(next.start)} a ${formatTime(next.end)}).` });
      }
    });
  }

  for (const record of records) {
    if (!SHIFTS.includes(record.shift)) items.push({ level: 'erro', text: `${when(record)}: turno inválido.` });
    if (record.end <= record.start) items.push({ level: 'erro', text: `${when(record)}: saída não é depois da entrada.` });
    if (!['Sala', 'Extra'].includes(record.type)) {
      items.push({ level: 'aviso', text: `${when(record)}: tipo "${record.type || 'vazio'}" não é Sala nem Extra.` });
    }
    if (record.activity && !names.has(record.activity)) {
      items.push({ level: 'aviso', text: `${when(record)}: a atividade "${record.activity}" não está no catálogo.` });
    }
    if (record.end - record.start > LONG_SHIFT_MINUTES) {
      items.push({ level: 'aviso', text: `${when(record)}: turno de ${formatDuration(record.end - record.start)}. Confira os horários.` });
    }
  }

  return items.sort((a, b) => (a.level === b.level ? 0 : a.level === 'erro' ? -1 : 1));
}
