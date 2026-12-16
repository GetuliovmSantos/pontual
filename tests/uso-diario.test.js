import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRecords } from '../src/records.js';
import { createStore } from '../src/state.js';

function setup(records = []) {
  const clock = { day: '2026-10-31' };
  const auth = { ensureFresh: async () => {}, signIn: async () => {} };
  const sheets = { load: async () => ({ records, activities: [{ name: 'Aula', type: 'Sala', active: true }], problems: [] }) };
  const store = createStore({});
  const controller = createRecords({ auth, sheets, store, newId: () => 'id', today: () => clock.day });
  return { controller, store, clock };
}

test('virada do dia: formulário sem nada digitado passa para o novo dia e o novo mês', async () => {
  const { controller, store, clock } = setup();
  await controller.open('x');
  assert.equal(controller.refreshDay(), null);
  clock.day = '2026-11-01';
  assert.equal(controller.refreshDay(), '2026-10-31');
  assert.equal(store.get().date, '2026-11-01');
  assert.equal(store.get().month, '2026-11');
  assert.equal(controller.getDraft().date, '2026-11-01');
  assert.equal(controller.refreshDay(), null);
});

test('virada do dia: o que já foi digitado mantém a data e gera aviso', async () => {
  const { controller, store, clock } = setup();
  await controller.open('x');
  controller.change('start', '07:10');
  clock.day = '2026-11-01';
  controller.refreshDay();
  assert.equal(store.get().date, '2026-10-31');
  assert.equal(controller.getDraft().date, '2026-10-31');
  assert.match(store.get().warnings[0], /31\/10\/2026/);
});

test('virada do dia: não mexe em quem escolheu outra data ou outro mês', async () => {
  const { controller, store, clock } = setup();
  await controller.open('x');
  controller.setDate('2026-10-05');
  controller.setMonth('2026-09');
  clock.day = '2026-11-01';
  controller.refreshDay();
  assert.equal(store.get().date, '2026-10-05');
  assert.equal(store.get().month, '2026-09');
});

test('virada do dia: sem planilha aberta não faz nada', async () => {
  const { controller, clock } = setup();
  clock.day = '2026-11-01';
  assert.equal(controller.refreshDay(), null);
  await controller.open('x');
  controller.close();
  clock.day = '2026-11-02';
  assert.equal(controller.refreshDay(), null);
});

