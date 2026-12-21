import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthRows } from '../src/ui/months.js';

const Y2000 = 36526; // 01/01/2000, em número de série da planilha
const DEZ10 = 46366; // 10/12/2026
const shift = (id, date, start, end) => ({ id, date, shift: 'Tarde', activity: 'A', type: 'Sala', start, end, note: '' });
const state = (records, params = []) => ({ records, params, conversion: [] });

test('uma linha por mês, do primeiro turno até hoje, o mais novo primeiro, com mês vazio no meio', () => {
  const rows = monthRows(state([shift('1', '2026-10-05', 780, 1020), shift('2', '2026-12-02', 780, 840)]), '2026-12');
  assert.deepEqual(rows.map((r) => r.competence), ['2026-12', '2026-11', '2026-10']);
  assert.deepEqual(rows.map((r) => r.minutes), [60, 0, 240]);
  assert.equal(rows[1].shifts, 0);
});

test('sem turnos não há linhas; turno em mês futuro também aparece', () => {
  assert.deepEqual(monthRows(state([]), '2026-12'), []);
  const rows = monthRows(state([shift('1', '2027-01-10', 780, 840)]), '2026-12');
  assert.deepEqual(rows.map((r) => r.competence), ['2027-01']);
});

test('sem valor da hora: horas contam, dinheiro não, e a linha avisa', () => {
  const [row] = monthRows(state([shift('1', '2026-12-02', 780, 840)]), '2026-12');
  assert.equal(row.minutes, 60);
  assert.equal(row.bruto, 0);
  assert.equal(row.unrated, true);
});

test('o valor da hora vale na data de cada turno (dois valores no mesmo mês)', () => {
  const params = [[Y2000, 'valorHora', 50], [DEZ10, 'valorHora', 60]];
  const [row] = monthRows(state([shift('1', '2026-12-02', 780, 840), shift('2', '2026-12-12', 780, 840)], params), '2026-12');
  assert.equal(row.minutes, 120);
  assert.equal(row.bruto, 110); // 1 h a 50 + 1 h a 60
  assert.equal(row.unrated, false);
});
