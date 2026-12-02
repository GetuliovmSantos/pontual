import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PARAMS } from '../src/calc.js';
import { PRESETS, presetRows } from '../src/presets.js';
import { PARAM_FIELDS } from '../src/settings.js';
import { SHEETS } from '../src/schema.js';
import { monthTotals } from '../src/calc.js';
import { recordToRow } from '../src/sheets.js';

test('parâmetros do cálculo, dos Ajustes e dos modelos são o mesmo conjunto', () => {
  const keys = (object) => Object.keys(object).sort();
  const fromFields = PARAM_FIELDS.map((f) => f.key).sort();
  assert.deepEqual(keys(DEFAULT_PARAMS), fromFields);
  for (const preset of Object.values(PRESETS)) assert.deepEqual(keys(preset.params), fromFields);
});

test('o modelo simples não tem vale, planejamento, DSR nem valor em dinheiro', () => {
  const p = PRESETS.generic.params;
  assert.deepEqual([p.valeMinimoMinutos, p.planejamentoPercentual, p.dsrFator, p.valorHora, p.valeValorDia], [0, 0, 0, 0, 0]);
  assert.equal(PRESETS.generic.conversion.length, 0);
});

test('o modelo de docente liga as regras e usa a conversão de aula', () => {
  const rows = presetRows('senai');
  const record = { date: '2026-12-02', shift: 'Manhã', type: 'Sala', start: 430, end: 750 };
  const totals = monthTotals([record], rows.params, rows.conversion, '2026-12');
  assert.equal(totals.salaMinutes, 360); // 5h20 contam como 6h
  assert.equal(totals.valeDays, 1);
});

test('nenhum texto dos modelos usa a palavra "perfil" nem a marca SENAI', () => {
  for (const preset of Object.values(PRESETS)) assert.doesNotMatch(`${preset.label} ${preset.description}`, /perfil|SENAI/i);
});

test('colunas do schema dos lançamentos batem com a linha gravada', () => {
  const records = SHEETS.find((s) => s.key === 'records');
  const row = recordToRow({ id: 'a', date: '2026-12-01', shift: 'Manhã', activity: 'x', type: 'Sala', start: 0, end: 60, note: '', updatedAt: '' });
  assert.equal(records.headers.length, row.length);
  assert.equal(records.headers.length, 9);
});
