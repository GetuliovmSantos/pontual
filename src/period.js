// Lançar uma atividade por período (funções puras, sem rede e sem DOM).
// Datas são "aaaa-mm-dd"; horários são minutos desde a meia-noite.
import { addDays, valeDays, weekdayOf, withPaidMinutes } from './calc.js';
import { SHIFTS, formatDate, formatTime, isValidDate, parseTime, validateRecord } from './validate.js';

export { addDays, weekdayOf };

export const MAX_DAYS = 366;
export const MAX_RECORDS = 500;
export const BATCH_PREFIX = 'per-';
export const WEEKDAY_LABELS = Object.freeze(['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']);

const pad = (n) => String(n).padStart(2, '0');

// Todos os dias de "from" a "to", inclusive.
export function eachDay(from, to) {
  const days = [];
  for (let date = from; date <= to; date = addDays(date, 1)) days.push(date);
  return days;
}

// Domingo de Páscoa (algoritmo gregoriano anônimo).
function easter(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${pad(month)}-${pad(day)}`;
}

// Feriados nacionais do ano. Não inclui pontos facultativos (Carnaval, Corpus Christi) nem
// feriados estaduais e municipais.
export function nationalHolidays(year) {
  const fixed = [
    ['01-01', 'Confraternização Universal'], ['04-21', 'Tiradentes'], ['05-01', 'Dia do Trabalho'],
    ['09-07', 'Independência'], ['10-12', 'Nossa Senhora Aparecida'], ['11-02', 'Finados'],
    ['11-15', 'Proclamação da República'], ['12-25', 'Natal'],
  ];
  const holidays = new Map(fixed.map(([monthDay, name]) => [`${year}-${monthDay}`, name]));
  holidays.set(addDays(easter(year), -2), 'Sexta-feira Santa');
  // Nacional só a partir de 2024 (Lei 14.759/2023).
  if (year >= 2024) holidays.set(`${year}-11-20`, 'Consciência Negra');
  return holidays;
}

function checkSlots(slots) {
  const errors = [];
  const parsed = [];
  if (slots.length === 0) errors.push('Adicione pelo menos um horário.');
  slots.forEach((slot, index) => {
    const label = `Horário ${index + 1}`;
    const [start, end] = [parseTime(slot.start), parseTime(slot.end)];
    if (!SHIFTS.includes(slot.shift)) errors.push(`${label}: escolha o turno.`);
    else if (start === null || end === null) errors.push(`${label}: informe entrada e saída no formato HH:MM.`);
    else if (end <= start) errors.push(`${label}: a saída precisa ser depois da entrada.`);
    else parsed.push({ shift: slot.shift, start: slot.start, end: slot.end, startMinutes: start, endMinutes: end });
  });
  if (new Set(parsed.map((s) => s.shift)).size !== parsed.length) errors.push('Há dois horários no mesmo turno.');
  const sorted = [...parsed].sort((a, b) => a.startMinutes - b.startMinutes);
  if (sorted.some((slot, i) => i > 0 && slot.startMinutes < sorted[i - 1].endMinutes)) {
    errors.push('Há horários que se sobrepõem.');
  }
  return errors;
}

// Planeja os turnos de um período e devolve a prévia, dia a dia.
//   form: { activity, from, to, weekdays: [0-6], slots: [{ shift, start, end }] }
//   overrides: { "aaaa-mm-dd": true | false } escolhas do usuário na prévia
// Os IDs seguem a ordem dos dias e dos horários, então não mudam quando o usuário marca ou desmarca dias.
export function planPeriod({ form, overrides = {}, records, activities, batchId }) {
  const errors = [];
  const catalog = activities.find((a) => a.active && a.name === form.activity);
  if (!catalog) errors.push('Escolha uma atividade ativa.');
  if (!isValidDate(form.from) || !isValidDate(form.to)) errors.push('Informe as datas inicial e final.');
  else if (form.from > form.to) errors.push('A data final precisa ser igual ou depois da inicial.');
  else if (eachDay(form.from, form.to).length > MAX_DAYS) errors.push(`O período passa de ${MAX_DAYS} dias.`);
  if (form.weekdays.length === 0) errors.push('Escolha pelo menos um dia da semana.');
  errors.push(...checkSlots(form.slots));
  if (errors.length > 0) return { errors, days: [], records: [], warnings: [], conflicts: 0 };

  const years = new Set(eachDay(form.from, form.to).map((d) => Number(d.slice(0, 4))));
  const holidays = new Map([...years].flatMap((year) => [...nationalHolidays(year)]));
  // Só aula em sala tem turma; o resto leva a referência do período.
  const isClass = activities.find((a) => a.name === form.activity)?.type === 'Sala';
  const label = isClass ? String(form.label ?? '').trim() : '';
  const note = label || `Período ${formatDate(form.from)} a ${formatDate(form.to)}`;
  const current = [...records];
  const created = [];
  const warnings = new Set();
  let conflicts = 0;
  let counter = 0;

  const days = eachDay(form.from, form.to).filter((d) => form.weekdays.includes(weekdayOf(d))).map((date) => {
    const holiday = holidays.get(date) ?? null;
    const selected = Object.hasOwn(overrides, date) ? Boolean(overrides[date]) : !holiday;
    const items = form.slots.map((slot) => {
      counter += 1;
      const id = `${BATCH_PREFIX}${batchId}-${String(counter).padStart(3, '0')}`;
      if (!selected) return { slot, status: 'ignorado', reason: 'dia desmarcado', record: null };
      const result = validateRecord(
        { id, date, shift: slot.shift, activity: form.activity, start: slot.start, end: slot.end, note },
        { records: current, activities },
      );
      if (result.errors.length > 0) {
        conflicts += 1;
        return { slot, status: 'conflito', reason: result.errors[0], record: null };
      }
      result.warnings.forEach((w) => warnings.add(w));
      current.push(result.record);
      created.push(result.record);
      return { slot, status: 'novo', reason: '', record: result.record };
    });
    return { date, weekday: weekdayOf(date), holiday, selected, items };
  });

  if (created.length > MAX_RECORDS) {
    return { errors: [`O período criaria ${created.length} turnos; o máximo por vez é ${MAX_RECORDS}.`], days: [], records: [], warnings: [], conflicts: 0 };
  }
  return { errors: [], days, records: created, warnings: [...warnings], conflicts };
}

// Horas pagas e dias de vale que os turnos novos acrescentam ao que já existe.
export function periodTotals(newRecords, paramRows, conversionRows, existing) {
  const paidNew = withPaidMinutes(newRecords, paramRows, conversionRows);
  const valeBefore = valeDays(withPaidMinutes(existing, paramRows, conversionRows), paramRows).length;
  const valeAfter = valeDays(withPaidMinutes([...existing, ...newRecords], paramRows, conversionRows), paramRows).length;
  return {
    shifts: newRecords.length,
    paidMinutes: paidNew.reduce((total, r) => total + r.paid, 0),
    valeDays: valeAfter - valeBefore,
  };
}

// Períodos já lançados, reconhecidos pelo prefixo do ID: do mais recente para o mais antigo.
export function periodBatches(records) {
  const batches = new Map();
  for (const record of records) {
    const match = /^per-([a-z0-9]+)-\d+$/.exec(record.id);
    if (!match) continue;
    const batch = batches.get(match[1])
      ?? { id: match[1], activity: record.activity, note: record.note ?? '', from: record.date, to: record.date, ids: [], slots: new Map() };
    batch.slots.set(`${record.start}-${record.end}`, record);
    batch.from = record.date < batch.from ? record.date : batch.from;
    batch.to = record.date > batch.to ? record.date : batch.to;
    batch.ids.push(record.id);
    batches.set(match[1], batch);
  }
  return [...batches.values()].map((b) => ({
    ...b,
    count: b.ids.length,
    // Horários distintos do período, para reconhecer qual é antes de excluir.
    slots: [...b.slots.values()].sort((x, y) => x.start - y.start).map((r) => `${formatTime(r.start)} a ${formatTime(r.end)}`),
  })).sort((a, b) => (a.from < b.from ? 1 : -1));
}

export const describeSlot = (slot) => `${slot.shift} ${formatTime(parseTime(slot.start))} a ${formatTime(parseTime(slot.end))}`;
