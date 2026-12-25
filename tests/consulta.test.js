import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthTotals, rangeTotals } from '../src/calc.js';
import { rangeError, rangePresets, rangeReport } from '../src/ui/range.js';

const Y = 36526;
const DEC = 46357; // 01/12/2026
const params = [[Y, 'valorHora', 20], [DEC, 'valorHora', 30], [Y, 'planejamentoPercentual', 0.1], [Y, 'dsrFator', 0.2],
  [Y, 'valeMinimoMinutos', 360]];
const rec = (date, start, end, note = '', type = 'Sala') => ({ date, shift: 'Manhã', type, activity: 'Aula', start, end, note });
const records = [
  rec('2026-11-30', 480, 840, 'Turma A'), // 6 h
  rec('2026-12-01', 480, 720, 'Turma A'), // 4 h
  rec('2026-12-01', 780, 900, 'Turma B', 'Extra'), // 2 h
  rec('2026-12-20', 480, 600, 'Turma B', 'Extra'), // 2 h
];
const data = { records, params, conversion: [] };

test('um mês inteiro dá o mesmo que o resumo mensal', () => {
  const month = monthTotals(records, params, [], '2026-12');
  const range = rangeTotals(records, params, [], '2026-12-01', '2026-12-31');
  assert.equal(range.bruto, month.bruto);
  assert.equal(range.valeDays, month.valeDays);
  assert.equal(range.hoursMinutes, month.salaMinutes + month.extraMinutes);
  assert.equal(range.planejamentoMinutes, month.planejamentoMinutes);
  assert.equal(range.missingRate, false);
});

test('entre dois meses, cada um usa o valor da hora do próprio mês; as datas das pontas entram', () => {
  const range = rangeTotals(records, params, [], '2026-11-30', '2026-12-01');
  const november = (6 * 1.1) * 20 * 1.2;
  const december = (4 * 1.1 + 2) * 30 * 1.2;
  assert.ok(Math.abs(range.bruto - (november + december)) < 1e-9);
  assert.equal(range.shifts, 3);
  assert.equal(range.workedDays, 2);
  assert.equal(range.hoursMinutes, 720);
  assert.equal(range.valeDays, 2);
});

test('mês sem valor da hora é avisado', () => {
  const late = [[DEC, 'valorHora', 30]];
  assert.equal(rangeTotals(records, late, [], '2026-11-01', '2026-12-31').missingRate, true);
});

test('período sem turnos', () => {
  const range = rangeTotals(records, params, [], '2027-01-01', '2027-01-31');
  assert.deepEqual([range.shifts, range.workedDays, range.bruto, range.missingRate], [0, 0, 0, false]);
});

test('filtro por turma: totais, quebra e dias só dela, sem marca de vale', () => {
  const all = rangeReport(data, '2026-11-30', '2026-12-31');
  assert.deepEqual(all.labels, ['Turma A', 'Turma B']);
  assert.deepEqual(all.groups.map((g) => [g.label, g.shifts, g.minutes]), [['Turma A', 2, 600], ['Turma B', 2, 240]]);
  assert.deepEqual(all.months.map((m) => [m.competence, m.days.length]), [['2026-11', 1], ['2026-12', 2]]);
  const b = rangeReport(data, '2026-11-30', '2026-12-31', 'Turma B');
  assert.equal(b.totals.hoursMinutes, 240);
  assert.deepEqual(b.months.map((m) => m.competence), ['2026-12']);
  assert.ok(b.months[0].days.every((day) => !day.vale));
  assert.equal(rangeReport(data, '2026-11-30', '2026-12-31', 'Sumiu').filter, '');
});

test('datas inválidas, invertidas ou longas demais', () => {
  assert.match(rangeError('', '2026-12-01'), /duas datas/);
  assert.match(rangeError('2026-12-02', '2026-12-01'), /anterior/);
  assert.match(rangeError('2026-01-01', '2027-01-02'), /no máximo 366/);
  assert.equal(rangeError('2026-12-01', '2026-12-01'), null);
  assert.equal(rangeError('2026-01-01', '2027-01-01'), null);
});

test('atalhos: semana e mês de hoje, quinzenas do mês visto', () => {
  const presets = rangePresets('2026-12-04', '2027-02');
  assert.deepEqual(presets.map((p) => [p.from, p.to]), [
    ['2026-11-29', '2026-12-05'], ['2026-12-01', '2026-12-31'], ['2027-02-01', '2027-02-15'], ['2027-02-16', '2027-02-28'],
  ]);
  assert.match(presets[2].label, /1ª quinzena de fev/);
});

test('consulta: a mesma turma escrita com maiúsculas diferentes é um grupo só e o filtro traz as duas', () => {
  const mixed = { records: [rec('2026-12-01', 480, 720, 'Redes'), rec('2026-12-02', 480, 600, 'redes ')], params, conversion: [] };
  const report = rangeReport(mixed, '2026-12-01', '2026-12-31', 'Redes');
  assert.deepEqual(report.labels, ['Redes']);
  assert.deepEqual(report.groups, [{ label: 'Redes', shifts: 2, minutes: 360 }]);
  assert.equal(report.totals.shifts, 2);
});
