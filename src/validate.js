// Validação de entradas (funções puras, sem rede e sem DOM).
// Datas são textos "aaaa-mm-dd" e horários são minutos desde a meia-noite.

export const SHIFTS = Object.freeze(['Manhã', 'Tarde', 'Noite']);
export const MAX_NOTE_LENGTH = 500;
// Horário padrão de cada turno, preenchido quando a pessoa toca no turno. Cada pessoa pode trocar o seu em
// Ajustes > Parâmetros; a escolha fica na aba Relatórios da planilha, com estas chaves.
export const SHIFT_TIME_KEYS = Object.freeze({ 'Manhã': 'horarioManha', Tarde: 'horarioTarde', Noite: 'horarioNoite' });
export const SHIFT_TIMES = Object.freeze({
  'Manhã': ['08:00', '12:00'],
  Tarde: ['13:00', '17:00'],
  Noite: ['18:45', '21:45'],
});

// O horário padrão só entra se os campos estão vazios ou ainda com o padrão de algum turno: o que a pessoa
// digitou não é apagado. Devolve { start, end } ou null (não mexer).
export function defaultTimes(shift, { start, end }, table = SHIFT_TIMES) {
  const untouched = (!start && !end) || Object.values(table).some(([a, b]) => a === start && b === end);
  if (!untouched || !table[shift]) return null;
  return { start: table[shift][0], end: table[shift][1] };
}

// Os horários da pessoa, a partir da aba Relatórios ({ horarioManha: "07:10-12:30" }); o que faltar ou estiver
// ilegível fica no padrão.
export function shiftTimes(report = {}) {
  return Object.fromEntries(Object.entries(SHIFT_TIME_KEYS).map(([shift, key]) => {
    const [start, end] = String(report[key] ?? '').split('-').map((part) => parseTime(part.trim()));
    return [shift, start != null && end != null && end > start ? [formatTime(start), formatTime(end)] : [...SHIFT_TIMES[shift]]];
  }));
}

// input: { "Manhã": ["07:10", "12:30"], ... }. Par vazio volta ao padrão. Devolve { patch } ou { error }.
export function parseShiftTimes(input) {
  const patch = {};
  for (const [shift, key] of Object.entries(SHIFT_TIME_KEYS)) {
    const [from = '', to = ''] = (input[shift] ?? []).map((text) => String(text ?? '').trim());
    if (!from && !to) {
      patch[key] = '';
      continue;
    }
    const start = parseTime(from);
    const end = parseTime(to);
    if (start === null || end === null) return { error: `${shift}: informe a entrada e a saída.` };
    if (end <= start) return { error: `${shift}: a saída precisa ser depois da entrada.` };
    patch[key] = `${formatTime(start)}-${formatTime(end)}`;
  }
  return { patch };
}
// A partir disto (um turno ou o dia todo) o app pede confirmação antes de salvar: provável erro de digitação.
export const LONG_SHIFT_MINUTES = 12 * 60;
// Intervalo de até 15 min entre dois turnos do mesmo dia: pode ser engano, então o app só pergunta.
// (30 min já é um jantar comum entre tarde e noite, e perguntaria toda vez.)
export const SHORT_GAP_MINUTES = 15;
// Data a mais que isto de hoje (ou em outro ano) também pede confirmação.
export const FAR_DATE_DAYS = 45;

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
  return year >= 2000 && year <= 2099 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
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

const DAY_MS = 86400000;

// Coisas que parecem erro, mas a pessoa pode ter feito de propósito: o app pergunta antes de salvar, não bloqueia.
// input: { id, date, shift, start: "HH:MM", end: "HH:MM" }; records: o que já está na planilha; today: "aaaa-mm-dd".
export function confirmChecks(input, records, today) {
  const items = [];
  const start = parseTime(input.start);
  const end = parseTime(input.end);
  if (isValidDate(input.date) && isValidDate(today)) {
    const apart = Math.abs(Date.parse(`${input.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS;
    if (input.date.slice(0, 4) !== today.slice(0, 4) || apart > FAR_DATE_DAYS) {
      items.push(`A data ${formatDate(input.date)} está longe de hoje (${formatDate(today)}).`);
    }
  }
  if (start === null || end === null) return items;
  const guess = suggestShift(start);
  if (SHIFTS.includes(input.shift) && guess !== input.shift) {
    items.push(`${formatTime(start)} parece turno ${guess}, mas o turno marcado é ${input.shift}. O turno pode mudar o pagamento.`);
  }
  if (end - start >= LONG_SHIFT_MINUTES) {
    items.push(`Este turno tem ${formatDuration(end - start)}.`);
  } else {
    const others = records.filter((r) => r.date === input.date && r.id !== input.id).reduce((sum, r) => sum + (r.end - r.start), 0);
    if (others + end - start >= LONG_SHIFT_MINUTES) items.push(`Com este turno, o dia passa a ter ${formatDuration(others + end - start)}.`);
  }
  // Sobreposição é erro em validateRecord; aqui só entram os turnos que não se cruzam.
  records.filter((r) => r.date === input.date && r.id !== input.id).forEach((r) => {
    const gap = r.end <= start ? start - r.end : r.start >= end ? r.start - end : null;
    if (gap === null || gap > SHORT_GAP_MINUTES) return;
    const other = `${formatTime(r.start)} a ${formatTime(r.end)}`;
    items.push(gap === 0 ? `Este turno emenda no de ${other}, sem intervalo.` : `Só ${gap} min de intervalo entre este turno e o de ${other}.`);
  });
  return items;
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
    errors.push('A saída precisa ser depois da entrada. Cada turno começa e termina no mesmo dia.');
  }
  if (note.length > MAX_NOTE_LENGTH) errors.push(`A observação passa de ${MAX_NOTE_LENGTH} caracteres.`);

  if (errors.length === 0) {
    const sameDay = records.filter((r) => r.date === input.date && r.id !== input.id);
    if (sameDay.some((r) => r.shift === input.shift)) {
      errors.push(`Já existe um registro no turno ${input.shift} em ${formatDate(input.date)}.`);
    }
    const clash = sameDay.find((r) => start < r.end && end > r.start);
    if (clash) {
      errors.push(`O horário se sobrepõe ao registro de ${formatTime(clash.start)} a ${formatTime(clash.end)} (${clash.shift}). `
        + `Comece às ${formatTime(clash.end)} ou depois, ou termine até ${formatTime(clash.start)}.`);
    }
    if (end - start >= LONG_SHIFT_MINUTES) warnings.push(`Este turno tem ${formatDuration(end - start)}. Confira os horários.`);
  }

  const record = errors.length ? null : {
    id: input.id, date: input.date, shift: input.shift, activity: input.activity, type, start, end, note,
  };
  return { errors, warnings, record };
}

// Conferências de registros já lidos da planilha (inclusive os editados à mão).
// Cada registro pode trazer "paid" (minutos pagos); sem ele vale a duração.
// Devolve itens { level: "erro" | "aviso", text }, erros primeiro.
export function monthChecks({ records, problems = [], configProblems = [], activities = [] }) {
  const items = [];
  const names = new Set(activities.map((a) => a.name));
  const when = (r) => `${formatDate(r.date)}, ${formatTime(r.start)} a ${formatTime(r.end)}`;

  if (problems.length > 0) {
    items.push({ level: 'erro', text: `Linhas da aba Lançamentos que o app não consegue ler: ${problems.join(', ')}.` });
  }

  for (const problem of configProblems) items.push({ level: 'erro', text: `${problem}. A linha é ignorada.` });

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
