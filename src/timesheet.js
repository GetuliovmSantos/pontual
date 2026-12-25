// Folha de frequência do mês (funções puras, sem rede e sem DOM).
// Datas são "aaaa-mm-dd"; horários e durações são minutos. Os horários da folha podem diferir dos lançados:
// quem escolhe o modo "orientado" fecha cada entrada e saída com as horas pagas, como a gestão pediu.
import { addDays, withPaidMinutes } from './calc.js';
import { formatTime, parseTime } from './validate.js';

export const MODES = Object.freeze([
  ['real', 'Horários reais'],
  ['orientado', 'Como fui orientado'],
]);

export const MODE_HELP = Object.freeze({
  real: 'A folha repete os horários lançados; num mês com três turnos no mesmo dia, aparece uma terceira entrada e saída. '
    + 'Para mudar um horário, edite o turno em Hoje.',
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

// A chave de um ajuste do dia é a data, com os turnos lançados naquele momento ("2026-12-03@07:10-12:30+13:00-17:00"): se os
// turnos mudarem depois, o ajuste fica "desatualizado" em vez de valer para outra coisa. Chaves só com a data (antigas) valem sempre.
const isDateKey = (key) => /^\d{4}-\d{2}-\d{2}(@.*)?$/.test(key);
const datePart = (key) => key.split('@')[0];

// Chave do ajuste de um dia: a data com os turnos do momento (dia sem turno: só a data).
export const dayKey = ({ date, key }) => (key ? `${date}@${key}` : date);

// "07:10-12:30+18:00-21:00" -> "07:10 a 12:30 e 18:00 a 21:00".
export const patternText = (key) => key.split('+').map((part) => part.replace('-', ' a ')).join(' e ');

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

// Horários reais: um par por turno, como foi lançado (há no máximo um turno por Manhã, Tarde e Noite).
// Como fui orientado: o modelo da gestão tem dois pares, então com três turnos os primeiros são juntados e cada par
// dura as horas pagas, sem começar antes do fim do anterior (período sobreposto invalida a folha).
function suggestSlots(shifts, mode) {
  if (mode !== 'orientado') return shifts.map((shift) => ({ start: shift.start, end: shift.end }));
  const groups = shifts.length <= 2 ? shifts.map((shift) => [shift]) : [shifts.slice(0, -1), [shifts.at(-1)]];
  let previousEnd = 0;
  return groups.map((group) => {
    const start = Math.max(group[0].start, previousEnd);
    // Nunca passa de 23:59: a folha mostra menos horas, e o aviso de soma diz a diferença.
    previousEnd = Math.min(1439, Math.round(start + group.reduce((total, shift) => total + shift.paid, 0)));
    return { start, end: previousEnd };
  });
}

const valid = (slot) => slot.start !== null && slot.end !== null && slot.end > slot.start;
const sum = (slots) => slots.filter(valid).reduce((total, slot) => total + slot.end - slot.start, 0);
const pad = (n) => String(n).padStart(2, '0');

const WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// O dia como no modelo de folha: "terça-feira, dezembro 01, 2026".
export const longDay = ({ date, weekday }) => `${WEEKDAYS[weekday]}, ${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(8)}, ${date.slice(0, 4)}`;

export const hoursDecimal = (minutes) => (minutes / 60).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// "rows": linhas da aba Folha ([chave, entrada 1, saída 1, entrada 2, saída 2]), usadas só em "Como fui orientado".
// Vale o ajuste do dia; sem ele, o modelo dos mesmos horários; sem os dois, a sugestão. Em "Horários reais" não há ajuste.
// Maior período da folha: acima disso o PDF e o Excel ficam longos demais para conferir.
export const MAX_SHEET_DAYS = 62;

const monthEnd = (month) => {
  const [year, number] = month.split('-').map(Number);
  return `${month}-${pad(new Date(Date.UTC(year, number, 0)).getUTCDate())}`;
};

// Período da folha: "from" a "to" (aaaa-mm-dd) ou, sem eles, o mês inteiro de "month" (aaaa-mm).
export function resolvePeriod({ month, from, to }) {
  const start = from ?? `${month}-01`;
  const end = to ?? monthEnd(month);
  return { from: start, to: end, wholeMonth: start.endsWith('-01') && end === monthEnd(start.slice(0, 7)) };
}

// O período é "from" a "to" (datas aaaa-mm-dd); sem eles, o mês inteiro de "month" (aaaa-mm).
export function buildTimesheet({ records, params, conversion, month, from, to, report, rows = [], today = '0000-00-00' }) {
  const config = reportConfig(report);
  const period = resolvePeriod({ month, from, to });
  const { from: start, to: end } = period;
  const paid = withPaidMinutes(records.filter((r) => r.date >= start && r.date <= end), params, conversion);
  const stored = new Map(rows.filter((row) => String(row[0] ?? '') !== '').map((row) => [String(row[0]), row]));

  const dates = [];
  for (let date = start; date <= end; date = addDays(date, 1)) dates.push(date);

  const days = dates.map((date) => {
    const shifts = paid.filter((r) => r.date === date).sort((a, b) => a.start - b.start);
    const key = shifts.length ? patternKey(shifts) : null;
    const adjustable = config.modo === 'orientado';
    const exact = adjustable && key ? stored.get(dayKey({ date, key })) ?? null : null;
    const legacy = adjustable ? stored.get(date) ?? null : null;
    const staleKey = adjustable && !exact && !legacy ? [...stored.keys()].find((k) => k.startsWith(`${date}@`)) ?? null : null;
    const own = exact ?? legacy;
    const model = adjustable && key ? stored.get(key) ?? null : null;
    // Ajuste que não vale mais: o dia ficou sem turno, ou os turnos mudaram depois dele. Não entra na folha.
    const leftover = (own !== null || staleKey !== null) && shifts.length === 0;
    const outdated = staleKey !== null && shifts.length > 0;
    const row = leftover || outdated ? null : own ?? model;
    const source = leftover ? 'sobra' : outdated ? 'desatualizado' : own ? 'dia' : model ? 'modelo' : shifts.length ? 'sugerido' : null;
    const slots = row ? slotsFromRow(row) : suggestSlots(shifts, config.modo);

    const warnings = [];
    if (leftover) warnings.push('há um ajuste guardado, mas o dia não tem turno lançado: ele não entra na folha');
    if (outdated) {
      warnings.push(`os turnos mudaram depois do ajuste (antes ${patternText(staleKey.slice(date.length + 1))}, agora ${patternText(key)}): o ajuste não entra na folha`);
    }
    const worked = shifts.reduce((total, shift) => total + shift.end - shift.start, 0);
    const paidTotal = shifts.reduce((total, shift) => total + shift.paid, 0);
    const minutes = sum(slots);
    if (slots.some((slot) => !valid(slot))) warnings.push('há um horário ilegível ou com a saída antes da entrada');
    if (slots.some((slot, i) => i > 0 && valid(slot) && valid(slots[i - 1]) && slot.start < slots[i - 1].end)) warnings.push('os períodos se sobrepõem');
    if (adjustable && shifts.length > 2 && !row) warnings.push('mais de dois turnos: a folha tem só duas entradas e saídas, e os primeiros foram juntados');
    const expected = config.modo === 'orientado' ? paidTotal : worked;
    if (shifts.length > 0 && slots.every(valid) && minutes !== Math.round(expected)) {
      warnings.push(`a folha soma ${hoursDecimal(minutes)} h e ${config.modo === 'orientado' ? 'as horas pagas são' : 'os turnos somam'} ${hoursDecimal(expected)} h`);
    }
    const extraMinutes = minutes >= config.extraAPartirDe * 60 ? Math.max(0, minutes - config.jornada * 60) : 0;

    return {
      date, weekday: new Date(`${date}T00:00:00Z`).getUTCDay(), shifts: shifts.length, key, source, slots,
      minutes, paidMinutes: paidTotal, extraMinutes, future: shifts.length > 0 && date > today, warnings,
    };
  });

  return {
    config,
    period,
    days,
    // Quantas entradas e saídas a folha do mês precisa: duas (o modelo), ou três se algum dia tiver três turnos reais.
    pairs: Math.max(2, ...days.map((day) => day.slots.length)),
    totalMinutes: days.reduce((total, day) => total + day.minutes, 0),
    extraMinutes: days.reduce((total, day) => total + day.extraMinutes, 0),
    futureDays: days.filter((day) => day.future).length,
    warnings: days.flatMap((day) => day.warnings.map((text) => ({ date: day.date, text }))),
  };
}

// A regra da hora extra, para a pessoa ler na tela.
export const extraRuleText = (config) => `Hora extra: nos dias com ${String(config.extraAPartirDe).replace('.', ',')} h ou mais na folha, `
  + `conta o que passa de ${String(config.jornada).replace('.', ',')} h.`;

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

// patch: { chave: valor }. Valor vazio apaga a linha da chave. Chave repetida muda em todas: a leitura usa a última.
export function setReportKeys(rows, patch) {
  let next = rows.filter((row) => String(row[0] ?? '') !== '').map((row) => [String(row[0]), row[1] ?? '']);
  for (const [key, value] of Object.entries(patch)) {
    const text = String(value ?? '').trim();
    const existing = next.filter((row) => row[0] === key);
    if (text === '') next = next.filter((row) => row[0] !== key);
    else if (existing.length > 0) existing.forEach((row) => { row[1] = text; });
    else next.push([key, text]);
  }
  return next;
}

export function setTimesheetRow(rows, key, slots) {
  // Um dia tem um ajuste só: ao gravar, saem as chaves antigas da mesma data (só a data, ou com outros turnos).
  const same = (k) => (isDateKey(key) && isDateKey(k) ? datePart(k) === datePart(key) : k === key);
  const next = rows.filter((row) => String(row[0] ?? '') !== '' && !same(String(row[0])));
  next.push([key, ...slotsToCells(slots)]);
  // Datas primeiro, depois os modelos: a planilha fica legível para quem abrir.
  return next.sort((a, b) => (isDateKey(String(a[0])) === isDateKey(String(b[0])) ? String(a[0]).localeCompare(String(b[0])) : isDateKey(String(a[0])) ? -1 : 1));
}

// Para uma data, apaga o ajuste do dia seja qual for a chave (só a data, ou com os turnos).
export const removeTimesheetRow = (rows, key) => rows.filter((row) => String(row[0] ?? '') !== ''
  && (isDateKey(key) && isDateKey(String(row[0])) ? datePart(String(row[0])) !== datePart(key) : String(row[0]) !== key));
