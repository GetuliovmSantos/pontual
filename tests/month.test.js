import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthDays, shiftCompetence } from '../src/calc.js';

const Y2000 = 36526;
const params = [[Y2000, 'valeMinimoMinutos', 360], [Y2000, 'noiteMinutosHoraAula', 45], [Y2000, 'noiteArredonda', 1]];
const conversion = [[Y2000, 320, 360]];
const rec = (date, shift, start, end, type = 'Sala') => ({ date, shift, type, start, end });

const records = [
  rec('2026-12-02', 'Manhã', 430, 750),
  rec('2026-12-02', 'Noite', 1080, 1260),
  rec('2026-12-03', 'Manhã', 480, 720, 'Extra'),
  rec('2026-11-30', 'Manhã', 480, 720, 'Extra'),
];
const days = monthDays(records, params, conversion, '2026-12');

test('lista todos os dias do mês, só com registros da competência', () => {
  assert.equal(days.length, 31);
  assert.equal(days[0].date, '2026-12-01');
  assert.equal(days.reduce((total, d) => total + d.shifts.length, 0), 3);
});

test('agrupa por turno e soma minutos pagos do dia', () => {
  const day = days[1];
  assert.deepEqual([day.byShift['Manhã'].length, day.byShift['Tarde'].length, day.byShift['Noite'].length], [1, 0, 1]);
  assert.equal(day.paidMinutes, 360 + 240);
});

test('marca vale, fim de semana e dia da semana', () => {
  assert.equal(days[1].vale, true);
  assert.equal(days[2].vale, false);
  assert.deepEqual([days[1].weekday, days[4].weekend, days[5].weekend, days[6].weekend], [3, true, true, false]);
});

test('meses de 28 e 29 dias', () => {
  assert.equal(monthDays([], params, conversion, '2027-02').length, 28);
  assert.equal(monthDays([], params, conversion, '2028-02').length, 29);
});

test('mês anterior e seguinte atravessam o ano', () => {
  assert.equal(shiftCompetence('2026-01', -1), '2025-12');
  assert.equal(shiftCompetence('2026-12', 1), '2027-01');
});
