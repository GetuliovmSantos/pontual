// Folha de frequência do mês (funções puras, sem rede e sem DOM).
// Datas são "aaaa-mm-dd"; horários e durações são minutos. Os horários da folha podem diferir dos lançados:
// quem escolhe o modo "orientado" fecha cada entrada e saída com as horas pagas, como a gestão pediu.
import { withPaidMinutes } from './calc.js';
import { formatTime, parseTime } from './validate.js';

export const MODES = Object.freeze([
  ['real', 'Horários reais'],
  ['orientado', 'Como fui orientado'],
]);

export const MODE_HELP = Object.freeze({
  real: 'A folha repete os horários lançados.',
  orientado: 'A folha calcula as horas pela entrada e pela saída. Como a hora-aula pode ser paga com duração diferente do relógio '
    + '(07:10 a 12:30 são 5 h 20 min, pagas como 6 h), cada turno aparece com a duração das horas pagas, e não com o horário real. '
    + 'Use esta forma quando a sua gestão pediu assim.',
});

const number = (value, fallback) => {
  const parsed = Number(String(value ?? '').replace(',', '.'));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

// Dados da aba Relatórios (chave -> valor) com os padrões: jornada de 8 h e hora extra a partir de 9 h no dia.
export function reportConfig(report = {}) {
  const text = (key) => String(report[key] ?? '').trim();
  return {
    empresa: text('empresa'),
    cnpj: text('cnpj'),
    nome: text('nome'),
    matricula: text('matricula'),
    orientacao: text('orientacao'),
    modo: report.modo === 'orientado' ? 'orientado' : 'real',
    jornada: number(report.jornadaHoras, 8),
    extraAPartirDe: number(report.extraAPartirDeHoras, 9),
  };
}

// Os horários lançados no dia, como chave de "modelo": serve para os dias que repetem o mesmo conjunto de turnos.
export const patternKey = (shifts) => shifts.map((s) => `${formatTime(s.start)}-${formatTime(s.end)}`).join('+');

const isDateKey = (key) => /^\d{4}-\d{2}-\d{2}$/.test(key);

// Célula de horário: texto "HH:MM" (como o app grava) ou fração do dia (digitada à mão na planilha).
function toMinutes(cell) {
  if (typeof cell === 'number') return cell >= 0 && cell < 1 ? Math.round(cell * 1440) : null;
  return parseTime(String(cell ?? '').trim());
}

// Linha da aba Folha -> até dois pares { start, end }; um horário ilegível fica null e vira aviso.
function slotsFromRow(row) {
  return [[row[1], row[2]], [row[3], row[4]]]
    .filter(([start, end]) => String(start ?? '') !== '' || String(end ?? '') !== '')
    .map(([start, end]) => ({ start: toMinutes(start), end: toMinutes(end) }));
}

export const slotsToCells = (slots) => [0, 1].flatMap((i) => (slots[i] ? [formatTime(slots[i].start), formatTime(slots[i].end)] : ['', '']));

// A folha tem duas entradas e saídas: com mais de dois turnos, os primeiros são juntos e o último fica à parte.
function groupShifts(shifts) {
  return shifts.length <= 2 ? shifts.map((shift) => [shift]) : [shifts.slice(0, -1), [shifts.at(-1)]];
}

function suggestSlots(shifts, mode) {
  return groupShifts(shifts).map((group) => {
    const minutes = group.reduce((sum, shift) => sum + (mode === 'orientado' ? shift.paid : shift.end - shift.start), 0);
    return { start: group[0].start, end: group[0].start + minutes };
  });
}

const valid = (slot) => slot.start !== null && slot.end !== null && slot.end > slot.start;
const sum = (slots) => slots.filter(valid).reduce((total, slot) => total + slot.end - slot.start, 0);
const pad = (n) => String(n).padStart(2, '0');

export const hoursDecimal = (minutes) => (minutes / 60).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// "rows": linhas da aba Folha ([chave, entrada 1, saída 1, entrada 2, saída 2]). Vale o ajuste do dia; sem ele, o modelo
// dos mesmos horários; sem os dois, a sugestão do modo escolhido.
export function buildTimesheet({ records, params, conversion, month, report, rows = [], today = '0000-00-00' }) {
  const config = reportConfig(report);
  const [year, monthNumber] = month.split('-').map(Number);
  const paid = withPaidMinutes(records.filter((r) => r.date.startsWith(month)), params, conversion);
  const stored = new Map(rows.filter((row) => String(row[0] ?? '') !== '').map((row) => [String(row[0]), row]));

  const days = Array.from({ length: new Date(Date.UTC(year, monthNumber, 0)).getUTCDate() }, (unused, index) => {
    const date = `${month}-${pad(index + 1)}`;
    const shifts = paid.filter((r) => r.date === date).sort((a, b) => a.start - b.start);
    const key = shifts.length ? patternKey(shifts) : null;
    const own = stored.get(date) ?? null;
    const model = key ? stored.get(key) ?? null : null;
    const row = own ?? model;
    const source = own ? 'dia' : model ? 'modelo' : shifts.length ? 'sugerido' : null;
    const slots = row ? slotsFromRow(row) : suggestSlots(shifts, config.modo);

    const warnings = [];
    const worked = shifts.reduce((total, shift) => total + shift.end - shift.start, 0);
    const paidTotal = shifts.reduce((total, shift) => total + shift.paid, 0);
    const minutes = sum(slots);
    if (slots.some((slot) => !valid(slot))) warnings.push('há um horário ilegível ou com a saída antes da entrada');
    if (slots.length === 2 && valid(slots[0]) && valid(slots[1]) && slots[1].start < slots[0].end) warnings.push('os dois períodos se sobrepõem');
    if (slots.some((slot) => slot.end > 1440)) warnings.push('passa da meia-noite');
    if (shifts.length > 2 && !row) warnings.push('mais de dois turnos: a folha tem só duas entradas e saídas, e os primeiros foram juntos');
    const expected = config.modo === 'orientado' ? paidTotal : worked;
    if (shifts.length > 0 && slots.every(valid) && minutes !== expected) {
      warnings.push(`a folha soma ${hoursDecimal(minutes)} h e ${config.modo === 'orientado' ? 'as horas pagas são' : 'os turnos somam'} ${hoursDecimal(expected)} h`);
    }
    const extraMinutes = minutes >= config.extraAPartirDe * 60 ? minutes - config.jornada * 60 : 0;

    return {
      date, weekday: new Date(`${date}T00:00:00Z`).getUTCDay(), shifts: shifts.length, key, source, slots,
      minutes, paidMinutes: paidTotal, extraMinutes, future: shifts.length > 0 && date > today, warnings,
    };
  });

  return {
    config,
    days,
    totalMinutes: days.reduce((total, day) => total + day.minutes, 0),
    extraMinutes: days.reduce((total, day) => total + day.extraMinutes, 0),
    futureDays: days.filter((day) => day.future).length,
    warnings: days.flatMap((day) => day.warnings.map((text) => ({ date: day.date, text }))),
  };
}

// Entradas digitadas ({ start1, end1, start2, end2 }) -> { slots } ou { error }.
export function parseSlotInputs(input) {
  const pairs = [[input.start1, input.end1], [input.start2, input.end2]].map(([a, b]) => [String(a ?? '').trim(), String(b ?? '').trim()]);
  if (pairs[0][0] === '' && pairs[0][1] === '') return { error: 'Informe a entrada e a saída do primeiro período.' };
  const slots = [];
  for (const [index, [start, end]] of pairs.entries()) {
    if (start === '' && end === '') continue;
    const name = index === 0 ? 'primeiro' : 'segundo';
    if (start === '' || end === '') return { error: `Informe a entrada e a saída do ${name} período.` };
    const slot = { start: parseTime(start), end: parseTime(end) };
    if (slot.start === null || slot.end === null) return { error: `Use o formato HH:MM no ${name} período.` };
    if (slot.end <= slot.start) return { error: `No ${name} período, a saída precisa ser depois da entrada.` };
    slots.push(slot);
  }
  if (slots.length === 2 && slots[1].start < slots[0].end) return { error: 'O segundo período precisa começar depois do fim do primeiro.' };
  return { slots };
}

// ---------- Linhas das abas Relatórios e Folha (usadas por updateConfig) ----------

// patch: { chave: valor }. Valor vazio apaga a linha da chave.
export function setReportKeys(rows, patch) {
  const next = rows.filter((row) => String(row[0] ?? '') !== '').map((row) => [String(row[0]), row[1] ?? '']);
  for (const [key, value] of Object.entries(patch)) {
    const text = String(value ?? '').trim();
    const index = next.findIndex((row) => row[0] === key);
    if (text === '') {
      if (index >= 0) next.splice(index, 1);
    } else if (index >= 0) next[index][1] = text;
    else next.push([key, text]);
  }
  return next;
}

export function setTimesheetRow(rows, key, slots) {
  const next = rows.filter((row) => String(row[0] ?? '') !== '' && String(row[0]) !== key);
  next.push([key, ...slotsToCells(slots)]);
  // Datas primeiro, depois os modelos: a planilha fica legível para quem abrir.
  return next.sort((a, b) => (isDateKey(String(a[0])) === isDateKey(String(b[0])) ? String(a[0]).localeCompare(String(b[0])) : isDateKey(String(a[0])) ? -1 : 1));
}

export const removeTimesheetRow = (rows, key) => rows.filter((row) => String(row[0] ?? '') !== '' && String(row[0]) !== key);
