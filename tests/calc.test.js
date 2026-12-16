import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays, conversionAt, dayTotals, monthTotals, paidMinutes, paidReason, paramsAt, paymentDate, valeDays, weekOf, weekTotals,
  weekdayOf, withPaidMinutes,
} from '../src/calc.js';

// Datas das vigências em número de série da planilha.
const Y2000 = 36526; // 01/01/2000
const Y2027 = 46388; // 01/01/2027

// Perfil de docente com valores fictícios.
const paramRows = [
  [Y2000, 'valorHora', 25],
  [Y2000, 'planejamentoPercentual', 0.1],
  [Y2000, 'dsrFator', 1 / 6],
  [Y2000, 'valeValorDia', 28],
  [Y2000, 'valeMinimoMinutos', 360],
  [Y2000, 'noiteMinutosHoraAula', 45],
  [Y2000, 'noiteArredonda', 1],
];
const conversionRows = [[145, 150], [150, 180], [170, 180], [220, 240], [285, 300], [320, 360]]
  .map(([real, paid]) => [Y2000, real, paid]);

const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const shift = (date, name, start, end, type) => ({
  date, shift: name, type, start: minutes(start), end: minutes(end),
});
const day = (month, n) => `${month}-${String(n).padStart(2, '0')}`;
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);

// Meses com a mesma forma da planilha de referência: mesmas horas e mesmos dias de vale.
function october() {
  const records = [];
  for (const n of range(1, 10)) records.push(shift(day('2026-10', n), 'Manhã', '07:10', '12:30', 'Sala'));
  for (const n of range(11, 14)) {
    records.push(shift(day('2026-10', n), 'Manhã', '08:00', '12:00', 'Extra'));
    records.push(shift(day('2026-10', n), 'Tarde', '13:00', '17:00', 'Extra'));
  }
  for (const n of range(15, 24)) records.push(shift(day('2026-10', n), 'Manhã', '08:00', '12:00', 'Extra'));
  records.push(shift(day('2026-10', 25), 'Manhã', '08:00', '10:00', 'Extra'));
  return records;
}

function november() {
  const records = [];
  for (const n of range(1, 12)) records.push(shift(day('2026-11', n), 'Tarde', '13:10', '18:30', 'Sala'));
  for (const n of range(13, 14)) {
    records.push(shift(day('2026-11', n), 'Manhã', '08:00', '12:00', 'Extra'));
    records.push(shift(day('2026-11', n), 'Tarde', '13:00', '17:00', 'Extra'));
  }
  for (const n of range(15, 22)) records.push(shift(day('2026-11', n), 'Manhã', '08:00', '12:00', 'Extra'));
  return records;
}

function december() {
  const records = [];
  for (const n of range(1, 4)) {
    records.push(shift(day('2026-12', n), 'Manhã', '08:00', '11:40', 'Sala'));
    records.push(shift(day('2026-12', n), 'Noite', '18:00', '21:00', 'Sala'));
  }
  records.push(shift('2026-12-01', 'Tarde', '13:00', '16:40', 'Sala'));
  return records;
}

const all = [...october(), ...november(), ...december()];
const totals = (competence) => monthTotals(all, paramRows, conversionRows, competence);

test('outubro: horas, vale e valores', () => {
  const t = totals('2026-10');
  assert.deepEqual([t.salaMinutes / 60, t.extraMinutes / 60, t.planejamentoMinutes / 60, t.totalMinutes / 60],
    [60, 74, 6, 140]);
  assert.deepEqual([t.valeDays, t.vale, t.paymentDate], [14, 392, '2026-11-30']);
  close(t.base, 3500);
  close(t.dsr, 3500 / 6);
  close(t.bruto, 3500 + 3500 / 6);
});

test('novembro: horas, vale e valores', () => {
  const t = totals('2026-11');
  close(t.salaMinutes / 60, 72);
  close(t.extraMinutes / 60, 48);
  close(t.planejamentoMinutes / 60, 7.2);
  close(t.totalMinutes / 60, 127.2);
  assert.deepEqual([t.valeDays, t.paymentDate], [14, '2026-12-30']);
  close(t.base, 3180);
  close(t.bruto, 3710);
});

test('dezembro: aula noturna e conversão somadas', () => {
  const t = totals('2026-12');
  close(t.salaMinutes / 60, 36);
  close(t.totalMinutes / 60, 39.6);
  assert.deepEqual([t.valeDays, t.paymentDate], [4, '2027-01-29']);
  close(t.bruto, 1155);
});

test('mês sem lançamentos zera tudo', () => {
  const t = totals('2027-01');
  assert.deepEqual([t.shifts, t.totalMinutes, t.bruto, t.valeDays], [0, 0, 0, 0]);
  assert.equal(t.paymentDate, '2027-02-26');
});

test('tabela de conversão de aula', () => {
  const params = paramsAt(paramRows, '2026-10-01');
  const conversion = conversionAt(conversionRows, '2026-10-01');
  const paid = (duration) => paidMinutes({ type: 'Sala', shift: 'Manhã', start: 0, end: duration }, params, conversion);
  assert.deepEqual([145, 150, 170, 220, 285, 320].map(paid), [150, 180, 180, 240, 300, 360]);
  assert.equal(paid(319), 319); // fora da tabela paga o tempo real
});

test('Extra não passa pela conversão', () => {
  const params = paramsAt(paramRows, '2026-10-01');
  const record = { type: 'Extra', shift: 'Manhã', start: 0, end: 320 };
  assert.equal(paidMinutes(record, params, conversionAt(conversionRows, '2026-10-01')), 320);
});

test('hora-aula noturna: 45 min valem 1h, com ou sem arredondamento', () => {
  const night = (duration) => ({ type: 'Sala', shift: 'Noite', start: 0, end: duration });
  const none = new Map();
  const rounding = paramsAt(paramRows, '2026-10-01');
  assert.deepEqual([180, 120, 45].map((d) => paidMinutes(night(d), rounding, none)), [240, 180, 60]);
  const exact = { ...rounding, noiteArredonda: 0 };
  close(paidMinutes(night(120), exact, none), 160);
  const generic = { ...rounding, noiteMinutosHoraAula: 0 };
  assert.equal(paidMinutes(night(180), generic, none), 180);
});

test('vale a partir de 6h pagas no dia', () => {
  const paid = withPaidMinutes([
    shift('2026-10-01', 'Manhã', '08:00', '14:00', 'Extra'),
    shift('2026-10-02', 'Manhã', '08:00', '13:59', 'Extra'),
    shift('2026-10-03', 'Manhã', '08:00', '11:00', 'Extra'),
    shift('2026-10-03', 'Tarde', '13:00', '16:00', 'Extra'),
  ], paramRows, conversionRows);
  assert.deepEqual(valeDays(paid, paramRows), ['2026-10-01', '2026-10-03']);
});

test('valor-hora segue a vigência de cada turno, mesmo no meio do mês', () => {
  const rows = [[Y2000, 'valorHora', 30], [Y2027 + 15, 'valorHora', 33]]; // novo valor em 16/01/2027
  const records = [shift('2027-01-10', 'Manhã', '08:00', '18:00', 'Extra'), shift('2027-01-20', 'Manhã', '08:00', '18:00', 'Extra')];
  const month = monthTotals(records, rows, conversionRows, '2027-01');
  assert.equal(month.bruto, 630);
  assert.equal(month.unratedShifts, 0);
  assert.equal(paramsAt(rows, '1999-12-31').valorHora, 0);
});

test('turno anterior ao primeiro valor da hora fica fora do dinheiro e é contado', () => {
  const rows = [[Y2027 + 14, 'valorHora', 30]];
  const records = [shift('2027-01-05', 'Manhã', '08:00', '12:00', 'Extra'), shift('2027-01-20', 'Manhã', '08:00', '12:00', 'Extra')];
  const month = monthTotals(records, rows, conversionRows, '2027-01');
  assert.equal(month.bruto, 120);
  assert.equal(month.unratedShifts, 1);
  assert.equal(month.totalMinutes, 480);
});

test('conversão usa a tabela da vigência mais recente', () => {
  const rows = [...conversionRows, [Y2027, 100, 120]];
  assert.deepEqual([...conversionAt(rows, '2026-12-31').keys()].includes(100), false);
  assert.deepEqual([...conversionAt(rows, '2027-01-01')], [[100, 120]]);
});

test('dia do pagamento antecipa fim de semana e respeita meses curtos', () => {
  const dates = ['2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-12'].map(paymentDate);
  assert.deepEqual(dates, ['2026-11-30', '2026-12-30', '2027-01-29', '2027-02-26', '2027-03-30', '2028-01-28']);
});

test('totais do dia', () => {
  const t = dayTotals(all, paramRows, conversionRows, '2026-12-01');
  assert.deepEqual(t, { shifts: 3, paidMinutes: 720, vale: true });
});

test('vale desligado (mínimo 0, ou sem parâmetro): nenhum dia dá vale', () => {
  const records = [shift('2026-10-01', 'Manhã', '08:00', '18:00', 'Extra')];
  const off = [[Y2000, 'valeMinimoMinutos', 0]];
  assert.deepEqual(valeDays(withPaidMinutes(records, off, []), off), []);
  assert.deepEqual(valeDays(withPaidMinutes(records, [], []), []), []);
  assert.equal(monthTotals(records, off, [], '2026-10').valeDays, 0);
  assert.equal(dayTotals(records, off, [], '2026-10-01').vale, false);
});

test('motivo de as horas contadas serem diferentes das trabalhadas', () => {
  const params = paramsAt(paramRows, '2026-10-01');
  const conv = conversionAt(conversionRows, '2026-10-01');
  const reason = (record) => paidReason(record, params, conv);
  assert.equal(reason({ type: 'Sala', shift: 'Manhã', start: 430, end: 750 }), 'conversao'); // 5h20 -> 6h
  assert.equal(reason({ type: 'Sala', shift: 'Noite', start: 1080, end: 1260 }), 'noite'); // 3h -> 4h
  assert.equal(reason({ type: 'Sala', shift: 'Manhã', start: 480, end: 720 }), null); // fora da tabela
  assert.equal(reason({ type: 'Extra', shift: 'Manhã', start: 430, end: 750 }), null);
  assert.equal(withPaidMinutes([{ date: '2026-10-01', type: 'Sala', shift: 'Manhã', start: 430, end: 750 }], paramRows, conversionRows)[0].reason, 'conversao');
});

test('a semana vai de domingo a sábado', () => {
  assert.deepEqual(weekOf('2026-12-06'), { from: '2026-12-06', to: '2026-12-12' }); // domingo
  assert.deepEqual(weekOf('2026-12-12'), { from: '2026-12-06', to: '2026-12-12' }); // sábado
  assert.deepEqual(weekOf('2027-01-01'), { from: '2026-12-27', to: '2027-01-02' }); // vira o ano
  assert.equal(weekdayOf('2026-12-07'), 1);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('total da semana soma só os turnos daquela semana, com horas contadas e trabalhadas', () => {
  const records = [
    shift('2026-12-05', 'Manhã', '08:00', '12:00', 'Extra'), // sábado anterior: fora
    shift('2026-12-07', 'Manhã', '07:10', '12:30', 'Sala'), // 5h20 contam 6h
    shift('2026-12-09', 'Tarde', '13:00', '17:00', 'Extra'),
    shift('2026-12-13', 'Manhã', '08:00', '12:00', 'Extra'), // domingo seguinte: fora
  ];
  const total = weekTotals(records, paramRows, conversionRows, '2026-12-10');
  assert.deepEqual([total.from, total.to, total.shifts], ['2026-12-06', '2026-12-12', 2]);
  assert.deepEqual([total.paidMinutes, total.workedMinutes], [360 + 240, 320 + 240]);
});
