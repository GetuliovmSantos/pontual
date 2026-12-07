import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRecords } from '../src/records.js';
import { createStore } from '../src/state.js';
import { defaultTimes, parseShiftTimes, shiftTimes, validateRecord } from '../src/validate.js';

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

test('cada pessoa pode ter os seus horários; o que faltar ou estiver errado fica no padrão', () => {
  const table = shiftTimes({ horarioManha: '07:10-12:30', horarioNoite: '21:00-18:00', horarioTarde: 'x' });
  assert.deepEqual(table, { 'Manhã': ['07:10', '12:30'], Tarde: ['13:00', '17:00'], Noite: ['18:45', '21:45'] });
  assert.deepEqual(defaultTimes('Manhã', empty, table), { start: '07:10', end: '12:30' });
  assert.deepEqual(defaultTimes('Tarde', { start: '07:10', end: '12:30' }, table), { start: '13:00', end: '17:00' });
});

test('salvar horários: par vazio volta ao padrão; par incompleto ou invertido é recusado', () => {
  assert.deepEqual(parseShiftTimes({ 'Manhã': ['7:10', '12:30'], Tarde: ['', ''] }).patch,
    { horarioManha: '07:10-12:30', horarioTarde: '', horarioNoite: '' });
  assert.match(parseShiftTimes({ Tarde: ['13:00', ''] }).error, /Tarde: informe/);
  assert.match(parseShiftTimes({ Noite: ['21:00', '18:00'] }).error, /Noite: a saída/);
});
