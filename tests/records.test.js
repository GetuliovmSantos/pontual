import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRecords } from '../src/records.js';
import { createStore } from '../src/state.js';
import { ReauthRequiredError } from '../src/auth.js';

function setup() {
  const saved = [];
  const fail = { save: null };
  const auth = { ensureFresh: async () => {}, signIn: async () => {} };
  const sheets = {
    load: async () => ({
      records: [...saved], activities: [{ name: 'Turma A', type: 'Sala', active: true }], problems: [],
    }),
    save: async (id, record) => {
      if (fail.save) throw fail.save;
      saved.push(record);
    },
    remove: async (id, recordId) => { saved.splice(saved.findIndex((r) => r.id === recordId), 1); },
  };
  let n = 0;
  const store = createStore({});
  const records = createRecords({
    auth, sheets, store, newId: () => `id${n += 1}`, today: () => '2026-10-01',
  });
  const fill = () => {
    records.change('start', '13:10');
    records.change('end', '18:30');
  };
  return { records, store, saved, fail, fill };
}

test('salva o registro, sugere o turno e limpa o formulário', async () => {
  const { records, store, saved, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  assert.equal(saved[0].shift, 'Tarde');
  assert.equal(store.get().message, 'Salvo na planilha.');
  assert.equal(records.getDraft().start, '');
});

test('falha ao salvar não diz que salvou, mantém o digitado e permite reconectar', async () => {
  const { records, store, saved, fail, fill } = setup();
  await records.open('x');
  fill();
  fail.save = new ReauthRequiredError('x');
  await records.save();
  assert.equal(store.get().message, '');
  assert.equal(store.get().failure.reauth, true);
  assert.equal(records.getDraft().start, '13:10');
  fail.save = null;
  await records.retry();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].id, 'id1');
  assert.equal(store.get().failure, null);
});

test('erro de validação não grava', async () => {
  const { records, store, saved } = setup();
  await records.open('x');
  await records.save();
  assert.equal(saved.length, 0);
  assert.ok(store.get().errors.length > 0);
});

test('excluir o registro em edição limpa o formulário', async () => {
  const { records, store, saved, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  records.edit(saved[0].id);
  await records.remove(saved[0].id);
  assert.equal(store.get().editingId, null);
  assert.equal(store.get().records.length, 0);
});

test('quando a tela é avisada de que há dados, o rascunho já existe', async () => {
  const { records, store } = setup();
  const drafts = [];
  store.subscribe((state) => { if (state.loaded) drafts.push(records.getDraft()); });
  await records.open('x');
  assert.ok(drafts.length > 0 && drafts.every(Boolean));
});

test('repetir último turno copia horários, turno e atividade', async () => {
  const { records, saved, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  records.repeatLast();
  const draft = records.getDraft();
  assert.deepEqual([draft.start, draft.end, draft.shift, draft.activity], ['13:10', '18:30', 'Tarde', 'Turma A']);
  assert.notEqual(draft.id, saved[0].id);
});

test('sem lançamentos, repetir não faz nada', async () => {
  const { records } = setup();
  await records.open('x');
  records.repeatLast();
  assert.equal(records.getDraft().start, '');
});

test('mês exibido: começa no mês de hoje e só aceita aaaa-mm válido', async () => {
  const { records, store } = setup();
  await records.open('x');
  assert.equal(store.get().month, '2026-10');
  records.setMonth('2026-11');
  records.setMonth('2026-13');
  records.setMonth('lixo');
  assert.equal(store.get().month, '2026-11');
});

test('repetir usa o último turno até o dia exibido, não de dias futuros', async () => {
  const { records, saved } = setup();
  await records.open('x');
  saved.push({ id: 'f', date: '2026-10-09', shift: 'Manhã', activity: 'Turma A', type: 'Sala', start: 400, end: 500, note: '' });
  await records.load();
  records.repeatLast();
  assert.equal(records.getDraft().start, '');
});
