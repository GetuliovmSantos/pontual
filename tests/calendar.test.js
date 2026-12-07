import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthCalendar, monthDays, monthStats } from '../src/calc.js';
import { formatHoursShort } from '../src/ui/format.js';

const Y2000 = 36526;
const params = [[Y2000, 'valeMinimoMinutos', 360]];
const rec = (date, start, end, shift = 'Manhã') => ({ date, shift, type: 'Extra', start, end });
const calendarOf = (competence, records = []) => monthCalendar(monthDays(records, params, [], competence));

test('dezembro de 2026 começa numa terça e tem 5 semanas de 7 células, de domingo a sábado', () => {
  const weeks = calendarOf('2026-12');
  assert.equal(weeks.length, 5);
  assert.ok(weeks.every((week) => week.cells.length === 7));
  assert.deepEqual(weeks[0].cells.map((c) => c?.date.slice(8) ?? null), [null, null, '01', '02', '03', '04', '05']);
  assert.deepEqual(weeks[4].cells.map((c) => c?.date.slice(8) ?? null), ['27', '28', '29', '30', '31', null, null]);
});

test('fevereiro de 2026 começa num domingo e tem exatamente 4 semanas', () => {
  const weeks = calendarOf('2026-02');
  assert.equal(weeks.length, 4);
  assert.equal(weeks[0].cells[0].date, '2026-02-01');
  assert.equal(weeks[3].cells[6].date, '2026-02-28');
});

test('total da semana soma só os dias do mês, mesmo na semana que vira o mês', () => {
  const records = [rec('2026-12-01', 480, 720), rec('2026-12-02', 480, 600), rec('2026-11-29', 480, 720)];
  const weeks = calendarOf('2026-12', records);
  assert.deepEqual([weeks[0].paidMinutes, weeks[0].shifts], [360, 2]); // o dia 29/11 é de outro mês
  assert.equal(weeks[1].paidMinutes, 0);
});

test('virada de ano: janeiro de 2027 começa numa sexta', () => {
  const weeks = calendarOf('2027-01');
  assert.deepEqual(weeks[0].cells.map((c) => c?.date.slice(8) ?? null), [null, null, null, null, null, '01', '02']);
  assert.equal(weeks.at(-1).cells.filter(Boolean).at(-1).date, '2027-01-31');
});

test('estatísticas: dias com turno, turnos e dias com vale', () => {
  const records = [
    rec('2026-12-01', 480, 840), rec('2026-12-01', 900, 960, 'Tarde'), // 7 h no dia: vale
    rec('2026-12-02', 480, 600), // 2 h: sem vale
  ];
  assert.deepEqual(monthStats(monthDays(records, params, [], '2026-12')), { workedDays: 2, shifts: 3, valeDays: 1 });
  assert.deepEqual(monthStats(monthDays([], params, [], '2026-12')), { workedDays: 0, shifts: 0, valeDays: 0 });
});

test('formato curto das horas para as células', () => {
  assert.deepEqual([500, 360, 45, 61, 0, 359.6].map(formatHoursShort), ['8h20', '6h', '45min', '1h01', '', '6h']);
});
