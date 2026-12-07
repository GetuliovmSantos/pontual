import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRecords } from '../src/records.js';
import { createStore } from '../src/state.js';
import { defaultTimes, validateRecord } from '../src/validate.js';

const empty = { start: '', end: '' };

test('cada turno tem o seu horário padrão', () => {
  assert.deepEqual(defaultTimes('Manhã', empty), { start: '08:00', end: '12:00' });
  assert.deepEqual(defaultTimes('Tarde', empty), { start: '13:00', end: '17:00' });
  assert.deepEqual(defaultTimes('Noite', empty), { start: '18:45', end: '21:45' });
});

test('trocar de turno troca o horário padrão, mas não apaga o que foi digitado', () => {
  assert.deepEqual(defaultTimes('Noite', { start: '08:00', end: '12:00' }), { start: '18:45', end: '21:45' });
  assert.equal(defaultTimes('Tarde', { start: '07:10', end: '12:30' }), null);
  assert.equal(defaultTimes('Tarde', { start: '07:10', end: '' }), null);
  assert.equal(defaultTimes('Outro', empty), null);
});

test('tocar no turno preenche o formulário, e o registro padrão é válido', async () => {
  const sheets = { load: async () => ({ records: [], activities: [{ name: 'Aula', type: 'Sala', active: true }], problems: [] }) };
  const records = createRecords({ auth: { ensureFresh: async () => {} }, sheets, store: createStore({}), newId: () => 'id', today: () => '2026-12-07' });
  await records.open('x');
  const draft = records.pickShift('Manhã'); // já era o turno marcado
  assert.deepEqual([draft.shift, draft.start, draft.end], ['Manhã', '08:00', '12:00']);
  records.pickShift('Noite');
  assert.deepEqual([records.getDraft().start, records.getDraft().end], ['18:45', '21:45']);
  records.change('start', '19:00'); // digitado: fica
  records.pickShift('Tarde');
  assert.deepEqual([records.getDraft().shift, records.getDraft().start, records.getDraft().end], ['Tarde', '19:00', '21:45']);
  records.change('start', '13:00');
  records.change('end', '17:00');
  const check = validateRecord(records.getDraft(), { records: [], activities: [{ name: 'Aula', type: 'Sala', active: true }] });
  assert.deepEqual(check.errors, []);
});
