// Regras de cálculo (funções puras, sem rede e sem DOM).
// Datas são textos "aaaa-mm-dd"; durações e horários são minutos; competência é "aaaa-mm".
// Dinheiro e horas não são arredondados no meio do caminho: só a tela arredonda.

import { SHIFTS } from './validate.js';

export const DEFAULT_PARAMS = Object.freeze({
  valorHora: 0,
  planejamentoPercentual: 0,
  dsrFator: 0,
  valeValorDia: 0,
  valeMinimoMinutos: 0, // 0 = sem vale
  noiteMinutosHoraAula: 0,
  noiteArredonda: 0,
});

const SERIAL_EPOCH = Date.UTC(1899, 11, 30);
const DAY_MS = 86400000;
const serialToDate = (serial) => new Date(SERIAL_EPOCH + Math.floor(serial) * DAY_MS).toISOString().slice(0, 10);

// Linhas da aba Parâmetros: [vigência (número de série), nome, valor]. Vale o valor da vigência
// mais recente que não seja posterior à data.
export function paramsAt(paramRows, date) {
  const result = { ...DEFAULT_PARAMS };
  const latest = {};
  for (const [since, key, value] of paramRows) {
    const from = serialToDate(since);
    if (from <= date && key in result && (!(key in latest) || from >= latest[key])) {
      latest[key] = from;
      result[key] = Number(value);
    }
  }
  return result;
}

// Linhas da aba Conversão de aula: [vigência, minutos reais, minutos pagos]. A tabela vigente é o
// conjunto de linhas da vigência mais recente que não seja posterior à data.
export function conversionAt(conversionRows, date) {
  const valid = conversionRows.filter(([since]) => serialToDate(since) <= date);
  const newest = Math.max(...valid.map(([since]) => since));
  return new Map(valid.filter(([since]) => since === newest).map(([, real, paid]) => [real, paid]));
}

export const durationMinutes = (record) => record.end - record.start;

// Minutos pagos de um turno. "Extra" paga o tempo real; "Sala" usa a hora-aula noturna ou a
// tabela de conversão e, fora dela, paga o tempo real.
export function paidMinutes(record, params, conversion) {
  const duration = durationMinutes(record);
  if (record.type !== 'Sala') return duration;
  if (record.shift === 'Noite' && params.noiteMinutosHoraAula > 0) {
    const hours = duration / params.noiteMinutosHoraAula;
    return (params.noiteArredonda ? Math.round(hours) : hours) * 60;
  }
  return conversion.get(duration) ?? duration;
}

// Por que as horas contadas diferem das trabalhadas: "noite" (hora-aula noturna), "conversao" (tabela de
// conversão de aula) ou null (contam como foram trabalhadas).
export function paidReason(record, params, conversion) {
  if (record.type !== 'Sala') return null;
  const duration = durationMinutes(record);
  if (record.shift === 'Noite' && params.noiteMinutosHoraAula > 0) {
    return paidMinutes(record, params, conversion) === duration ? null : 'noite';
  }
  return conversion.has(duration) && conversion.get(duration) !== duration ? 'conversao' : null;
}

// Cada turno é calculado com os parâmetros vigentes na data dele.
export function withPaidMinutes(records, paramRows, conversionRows) {
  return records.map((record) => {
    const params = paramsAt(paramRows, record.date);
    const conversion = conversionAt(conversionRows, record.date);
    return { ...record, paid: paidMinutes(record, params, conversion), reason: paidReason(record, params, conversion) };
  });
}

// Dias com direito a vale: soma de minutos pagos no dia a partir do mínimo configurado.
export function valeDays(paidRecords, paramRows) {
  const perDay = new Map();
  for (const record of paidRecords) perDay.set(record.date, (perDay.get(record.date) ?? 0) + record.paid);
  return [...perDay].filter(([date, minutes]) => {
    const { valeMinimoMinutos } = paramsAt(paramRows, date);
    return valeMinimoMinutos > 0 && minutes >= valeMinimoMinutos;
  }).map(([date]) => date).sort();
}

const lastDayOfMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

// Dia 30 do mês seguinte (ou o último dia, se o mês for menor), recuado para sexta se cair no fim
// de semana. Feriados não são considerados.
export function paymentDate(competence) {
  const [year, month] = competence.split('-').map(Number);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const day = Math.min(30, lastDayOfMonth(nextYear, nextMonth));
  const date = new Date(Date.UTC(nextYear, nextMonth - 1, day));
  const weekday = date.getUTCDay();
  if (weekday === 6) date.setUTCDate(date.getUTCDate() - 1);
  if (weekday === 0) date.setUTCDate(date.getUTCDate() - 2);
  return date.toISOString().slice(0, 10);
}

export const competenceOf = (date) => date.slice(0, 7);

export function addDays(date, days) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export const weekdayOf = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();

// A semana vai de segunda a domingo.
export function weekOf(date) {
  const from = addDays(date, -((weekdayOf(date) + 6) % 7));
  return { from, to: addDays(from, 6) };
}

// Horas contadas e trabalhadas da semana que contém "date".
export function weekTotals(records, paramRows, conversionRows, date) {
  const { from, to } = weekOf(date);
  const paid = withPaidMinutes(records.filter((r) => r.date >= from && r.date <= to), paramRows, conversionRows);
  return {
    from,
    to,
    shifts: paid.length,
    paidMinutes: paid.reduce((total, r) => total + r.paid, 0),
    workedMinutes: paid.reduce((total, r) => total + (r.end - r.start), 0),
  };
}

// Totais de uma competência. O valor-hora é o vigente no primeiro dia do mês.
export function monthTotals(records, paramRows, conversionRows, competence) {
  const paid = withPaidMinutes(records.filter((r) => competenceOf(r.date) === competence), paramRows, conversionRows);
  const params = paramsAt(paramRows, `${competence}-01`);
  const sumOf = (list) => list.reduce((total, r) => total + r.paid, 0);

  // O que não é "Sala" conta como outra atividade (inclusive tipo vazio ou digitado errado, que as Conferências avisam).
  const salaMinutes = sumOf(paid.filter((r) => r.type === 'Sala'));
  const extraMinutes = sumOf(paid.filter((r) => r.type !== 'Sala'));
  const planejamentoMinutes = salaMinutes * params.planejamentoPercentual;
  const totalMinutes = salaMinutes + extraMinutes + planejamentoMinutes;
  const base = (totalMinutes / 60) * params.valorHora;
  const dsr = base * params.dsrFator;
  const days = valeDays(paid, paramRows);

  return {
    competence,
    shifts: paid.length,
    salaMinutes,
    extraMinutes,
    planejamentoMinutes,
    totalMinutes,
    valorHora: params.valorHora,
    base,
    dsr,
    bruto: base + dsr,
    valeDays: days.length,
    vale: days.length * params.valeValorDia,
    paymentDate: paymentDate(competence),
  };
}

// Totais entre duas datas, inclusive. Cada mês do intervalo é calculado como no resumo mensal (planejamento, valor da
// hora do dia 1º e DSR), só com os turnos do intervalo, e as partes são somadas.
export function rangeTotals(records, paramRows, conversionRows, from, to) {
  const inRange = records.filter((r) => r.date >= from && r.date <= to);
  const months = [...new Set(inRange.map((r) => competenceOf(r.date)))].sort()
    .map((competence) => monthTotals(inRange, paramRows, conversionRows, competence));
  const sum = (key) => months.reduce((total, month) => total + month[key], 0);

  return {
    shifts: sum('shifts'),
    workedDays: new Set(inRange.map((r) => r.date)).size,
    hoursMinutes: sum('salaMinutes') + sum('extraMinutes'),
    planejamentoMinutes: sum('planejamentoMinutes'),
    bruto: sum('bruto'),
    valeDays: sum('valeDays'),
    // Algum mês com turnos está sem valor da hora: o bruto não conta as horas dele.
    missingRate: months.some((month) => !(month.valorHora > 0)),
  };
}

// Totais de um dia, para conferência rápida na tela.
export function dayTotals(records, paramRows, conversionRows, date) {
  const paid = withPaidMinutes(records.filter((r) => r.date === date), paramRows, conversionRows);
  return {
    shifts: paid.length,
    paidMinutes: paid.reduce((total, r) => total + r.paid, 0),
    vale: valeDays(paid, paramRows).length === 1,
  };
}

// Todos os dias da competência, com os turnos agrupados por período, como na "Grade do mês".
export function monthDays(records, paramRows, conversionRows, competence) {
  const [year, month] = competence.split('-').map(Number);
  const paid = withPaidMinutes(records.filter((r) => competenceOf(r.date) === competence), paramRows, conversionRows);
  const withVale = new Set(valeDays(paid, paramRows));
  const lastDay = lastDayOfMonth(year, month);

  return Array.from({ length: lastDay }, (_, index) => {
    const date = `${competence}-${String(index + 1).padStart(2, '0')}`;
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    const shifts = paid.filter((r) => r.date === date).sort((a, b) => a.start - b.start);
    return {
      date,
      weekday,
      weekend: weekday === 0 || weekday === 6,
      shifts,
      byShift: Object.fromEntries(SHIFTS.map((name) => [name, shifts.filter((r) => r.shift === name)])),
      paidMinutes: shifts.reduce((total, r) => total + r.paid, 0),
      vale: withVale.has(date),
    };
  });
}

// Mês anterior ou seguinte de uma competência ("aaaa-mm"), com delta de -1 ou +1.
export function shiftCompetence(competence, delta) {
  const [year, month] = competence.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

// Calendário do mês em semanas de segunda a domingo. Cada semana tem 7 células (null fora do mês) e o total dela
// só com os dias do mês.
export function monthCalendar(days) {
  const lead = (days[0].weekday + 6) % 7;
  const cells = [...Array(lead).fill(null), ...days];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, index) => {
    const week = cells.slice(index * 7, index * 7 + 7);
    const real = week.filter(Boolean);
    return {
      cells: week,
      paidMinutes: real.reduce((total, day) => total + day.paidMinutes, 0),
      shifts: real.reduce((total, day) => total + day.shifts.length, 0),
    };
  });
}

// Quantos dias do mês têm turno, quantos turnos e quantos dias dão vale.
export function monthStats(days) {
  return {
    workedDays: days.filter((day) => day.shifts.length > 0).length,
    shifts: days.reduce((total, day) => total + day.shifts.length, 0),
    valeDays: days.filter((day) => day.vale).length,
  };
}
