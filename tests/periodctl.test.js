import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ReauthRequiredError } from '../src/auth.js';
import { createPeriods } from '../src/periodctl.js';
import { createStore } from '../src/state.js';

const activities = [{ name: 'Turma X', type: 'Sala', active: true }];
const form = (over = {}) => ({
  activity: 'Turma X', from: '2027-01-04', to: '2027-01-08', weekdays: [1, 2, 3, 4, 5],
  slots: [{ shift: 'Manhã', start: '07:10', end: '12:30' }], ...over,
});

function setup() {
  const launched = [];
  const sheet = { records: [] };
  const fail = { next: null };
  let reloads = 0;
  const sheets = {
    load: async () => ({ records: [...sheet.records], activities }),
    saveMany: async (id, records) => {
      if (fail.next) { const error = fail.next; fail.next = null; throw error; }
      const known = new Set(sheet.records.map((r) => r.id));
      const fresh = records.filter((r) => !known.has(r.id));
      sheet.records.push(...fresh);
      return fresh.length;
    },
    removeMany: async (id, ids) => {
      const before = sheet.records.length;
      sheet.records = sheet.records.filter((r) => !ids.includes(r.id));
      return before - sheet.records.length;
    },
  };
  const store = createStore({});
  let n = 0;
  const periods = createPeriods({
    auth: { ensureFresh: async () => {}, signIn: async () => {} },
    sheets, store, data: () => ({ records: sheet.records, activities }),
    reload: async () => { reloads += 1; }, sheetId: () => 'x', newId: () => `ID-${(n += 1)}-abcdef`,
    onLaunched: () => launched.push(1),
  });
  return { periods, store, sheet, fail, reloads: () => reloads, launched };
}

test('a prévia não grava nada e mostra o que seria criado', () => {
  const { periods, store, sheet } = setup();
  periods.preview(form());
  assert.equal(store.get().preview.plan.records.length, 5);
  assert.equal(sheet.records.length, 0);
});

test('formulário com erro mostra os erros e nenhuma prévia', () => {
  const { periods, store } = setup();
  periods.preview(form({ weekdays: [] }));
  assert.equal(store.get().preview, null);
  assert.match(store.get().errors[0], /dia da semana/);
});

test('desmarcar um dia refaz a prévia sem mudar os ids dos outros', () => {
  const { periods, store } = setup();
  periods.preview(form());
  const before = store.get().preview.plan.records.map((r) => r.id);
  periods.toggleDay('2027-01-05', false);
  const after = store.get().preview.plan.records.map((r) => r.id);
  assert.equal(after.length, 4);
  assert.deepEqual(after, before.filter((id) => id !== before[1]));
});

test('confirmar grava tudo, recarrega e limpa a prévia', async () => {
  const { periods, store, sheet, reloads } = setup();
  periods.preview(form());
  await periods.confirm();
  assert.equal(sheet.records.length, 5);
  assert.equal(reloads(), 1);
  assert.equal(store.get().preview, null);
  assert.equal(store.get().message, '5 turnos lançados.');
});

test('se a planilha mudou depois da prévia, mostra a prévia nova e não grava', async () => {
  const { periods, store, sheet } = setup();
  periods.preview(form());
  sheet.records.push({ id: 'outro', date: '2027-01-05', shift: 'Manhã', activity: 'Turma X', type: 'Sala', start: 430, end: 750 });
  await periods.confirm();
  assert.equal(sheet.records.length, 1);
  assert.match(store.get().message, /mudou desde a prévia/);
  assert.equal(store.get().preview.plan.records.length, 4);
  await periods.confirm();
  assert.equal(sheet.records.length, 5);
});

test('falha de rede mantém a prévia e repetir não duplica', async () => {
  const { periods, store, sheet, fail } = setup();
  periods.preview(form());
  fail.next = new ReauthRequiredError('popup');
  await periods.confirm();
  assert.equal(store.get().failure.reauth, true);
  assert.ok(store.get().preview);
  assert.equal(sheet.records.length, 0);
  await periods.retry();
  assert.equal(sheet.records.length, 5);
  await periods.confirm();
  assert.equal(sheet.records.length, 5);
});

test('excluir o período apaga só os turnos do lote', async () => {
  const { periods, store, sheet } = setup();
  periods.preview(form());
  await periods.confirm();
  sheet.records.push({ id: 'manual', date: '2027-01-04', shift: 'Tarde', activity: 'Turma X', type: 'Sala', start: 780, end: 900 });
  const [batch] = (await import('../src/period.js')).periodBatches(sheet.records);
  periods.askRemove(batch.id);
  assert.equal(store.get().confirmingBatch, batch.id);
  await periods.removeBatch(batch.id);
  assert.deepEqual(sheet.records.map((r) => r.id), ['manual']);
  assert.match(store.get().message, /5 turnos apagados/);
});

test('depois de lançar, avisa a tela para limpar o formulário; erro, falha ou prévia mudada não limpam', async () => {
  const { periods, sheet, fail, launched } = setup();
  periods.preview(form({ weekdays: [] })); // formulário com erro
  await periods.confirm();
  assert.equal(launched.length, 0);
  periods.preview(form());
  fail.next = new ReauthRequiredError('popup');
  await periods.confirm(); // falha de rede
  assert.equal(launched.length, 0);
  sheet.records.push({ id: 'outro', date: '2027-01-05', shift: 'Manhã', activity: 'Turma X', type: 'Sala', start: 430, end: 750 });
  await periods.retry(); // a planilha mudou: pede nova confirmação
  assert.equal(launched.length, 0);
  await periods.confirm();
  assert.equal(launched.length, 1);
});

test('mensagem usa o que a prévia mostrou, no singular e no plural', async () => {
  const one = setup();
  one.periods.preview(form({ to: '2027-01-04' }));
  await one.periods.confirm();
  assert.equal(one.store.get().message, '1 turno lançado.');
  const again = setup();
  again.periods.preview(form());
  await again.periods.confirm();
  assert.equal(again.store.get().message, '5 turnos lançados.');
});

test('mensagem ao excluir período trata zero e um turno', async () => {
  const { periods, store, sheet } = setup();
  await periods.removeBatch('inexistente');
  assert.equal(store.get().message, 'Esse período já não estava na planilha.');
  periods.preview(form({ to: '2027-01-04' }));
  await periods.confirm();
  const [batch] = (await import('../src/period.js')).periodBatches(sheet.records);
  await periods.removeBatch(batch.id);
  assert.equal(store.get().message, 'Período excluído: 1 turno apagado.');
});
