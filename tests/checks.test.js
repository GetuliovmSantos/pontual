import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthChecks } from '../src/validate.js';

const activities = [{ name: 'Turma A', type: 'Sala', active: true }];
const rec = (over) => ({
  id: 'x', date: '2026-10-01', shift: 'Manhã', activity: 'Turma A', type: 'Sala', start: 480, end: 720, ...over,
});

test('registros corretos não geram conferências', () => {
  const records = [rec({}), rec({ shift: 'Tarde', start: 780, end: 1020 })];
  assert.deepEqual(monthChecks({ records, activities }), []);
});

test('detecta turno repetido e sobreposição vindos de edição manual', () => {
  const items = monthChecks({ records: [rec({}), rec({ id: 'y', start: 600, end: 800 })], activities });
  assert.ok(items.some((i) => /mais de um registro no turno Manhã/.test(i.text)));
  assert.ok(items.some((i) => /sobrepostos/.test(i.text)));
});

test('linhas ilegíveis, saída antes da entrada e tipo inválido', () => {
  const items = monthChecks({ records: [rec({ end: 400, type: '?' })], problems: [4, 9], activities });
  assert.match(items[0].text, /4, 9/);
  assert.ok(items.some((i) => /saída não é depois/.test(i.text)));
  assert.ok(items.some((i) => i.level === 'aviso' && /não é Sala nem Extra/.test(i.text)));
});

test('atividade fora do catálogo e turno longo viram avisos', () => {
  const items = monthChecks({ records: [rec({ activity: 'Outra', end: 900, paid: 421 })], activities });
  assert.deepEqual(items.map((i) => i.level), ['aviso', 'aviso']);
});

test('usa os minutos pagos, não a duração real, no limite de 6h', () => {
  const sala = rec({ start: 430, end: 750, paid: 360 }); // 5h20 pagas como 6h
  assert.deepEqual(monthChecks({ records: [sala], activities }), []);
});

test('erros aparecem antes dos avisos', () => {
  const items = monthChecks({ records: [rec({ activity: 'Outra' })], problems: [3], activities });
  assert.deepEqual(items.map((i) => i.level), ['erro', 'aviso']);
});
